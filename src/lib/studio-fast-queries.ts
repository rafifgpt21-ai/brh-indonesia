import "server-only";

import type { Client as LibsqlClient, InStatement, Row } from "@libsql/client";
import type {
  Article,
  ArticleRevisionItem,
  CategoryItem,
  ContactOption,
  EditorAccount,
  EditorPermissions,
  EditorialNote,
  ExpertColumnistItem,
} from "./news-types";
import { hasAnyTokenScope, hasExpertClearance, hasTokenScope } from "./permissions";
import { getLibsqlClient } from "./prisma";
import {
  serializeAccount,
  serializeArticle,
  serializeCategory,
  serializeExpertColumnist,
  serializeNote,
  serializeRevision,
} from "./serializers";
import { parseTokenScopes } from "./token-scopes";

/* ==========================================================================
   Low-level SQLite / libSQL row conversion helpers
   ========================================================================== */

export function parseDbDate(val: unknown): Date | null {
  if (val == null || val === "") return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val;
  if (typeof val === "number" || typeof val === "bigint") {
    const d = new Date(Number(val));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const s = String(val).trim();
  if (!s) return null;
  // SQLite CURRENT_TIMESTAMP produces "YYYY-MM-DD HH:MM:SS" in UTC
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/.test(s)
    ? `${s.replace(" ", "T")}Z`
    : s;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function parseDbDateRequired(val: unknown): Date {
  return parseDbDate(val) ?? new Date(0);
}

export function formatDbTimestamp(date: Date): string {
  // Matches @prisma/adapter-libsql iso8601 format so SQLite lexical comparisons align with Prisma
  return date.toISOString().replace("Z", "+00:00");
}

function toBool(val: unknown, fallback = false): boolean {
  if (val == null) return fallback;
  if (typeof val === "boolean") return val;
  if (typeof val === "number" || typeof val === "bigint") return Number(val) !== 0;
  const s = String(val).toLowerCase();
  return s === "1" || s === "true";
}

function toNum(val: unknown, fallback = 0): number {
  if (val == null || val === "") return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function toOptNum(val: unknown): number | null {
  if (val == null || val === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function toStr(val: unknown, fallback = ""): string {
  if (val == null) return fallback;
  return String(val);
}

function toOptStr(val: unknown): string | null {
  if (val == null) return null;
  return String(val);
}

/* ==========================================================================
   Auth credential types & row mappers (reused across auth.ts + API batches)
   ========================================================================== */

export type RequestAuthCredential =
  | { type: "cookie"; tokenHash: string }
  | { type: "bearer"; tokenHash: string; headerAgent: string | null }
  | null;

export interface FastAuthenticatedSession {
  sessionId: string;
  authType: "session" | "api_token";
  account: EditorAccount;
  tokenId?: string;
  tokenName?: string;
  tokenPrefix?: string;
  tokenPreset?: string | null;
  tokenScopes?: string[];
  agentName?: string;
}

export const SESSION_ACCOUNT_SELECT_COLS = `
  a."id" AS "acc_id",
  a."name" AS "acc_name",
  a."username" AS "acc_username",
  a."email" AS "acc_email",
  a."phone" AS "acc_phone",
  a."avatarUrl" AS "acc_avatarUrl",
  a."bio" AS "acc_bio",
  a."role" AS "acc_role",
  a."desk" AS "acc_desk",
  a."jobTitle" AS "acc_jobTitle",
  a."active" AS "acc_active",
  a."mustChangePassword" AS "acc_mustChangePassword",
  a."permissionsJson" AS "acc_permissionsJson",
  a."allowedCategoriesJson" AS "acc_allowedCategoriesJson",
  a."showInMasthead" AS "acc_showInMasthead",
  a."mastheadOrder" AS "acc_mastheadOrder",
  a."ukwLevel" AS "acc_ukwLevel",
  a."ukwNumber" AS "acc_ukwNumber",
  a."totpEnabled" AS "acc_totpEnabled",
  a."lastLoginAt" AS "acc_lastLoginAt",
  a."createdAt" AS "acc_createdAt"
`;

export function buildAuthStatements(credential: NonNullable<RequestAuthCredential>): InStatement[] {
  if (credential.type === "cookie") {
    return [
      {
        sql: `SELECT
          s."id" AS "sess_id",
          s."expiresAt" AS "sess_expiresAt",
          s."lastUsedAt" AS "sess_lastUsedAt",
          ${SESSION_ACCOUNT_SELECT_COLS}
        FROM "EditorSession" s
        INNER JOIN "EditorAccount" a ON a."id" = s."accountId"
        WHERE s."tokenHash" = ?
        LIMIT 1`,
        args: [credential.tokenHash],
      },
      {
        sql: `SELECT c."expertId" AS "expertId"
        FROM "ExpertEditorClearance" c
        INNER JOIN "EditorSession" s ON s."accountId" = c."editorId"
        WHERE s."tokenHash" = ?`,
        args: [credential.tokenHash],
      },
    ];
  }

  return [
    {
      sql: `SELECT
        t."id" AS "tok_id",
        t."name" AS "tok_name",
        t."prefix" AS "tok_prefix",
        t."preset" AS "tok_preset",
        t."scopesJson" AS "tok_scopesJson",
        t."agentName" AS "tok_agentName",
        t."expiresAt" AS "tok_expiresAt",
        t."lastUsedAt" AS "tok_lastUsedAt",
        t."revokedAt" AS "tok_revokedAt",
        ${SESSION_ACCOUNT_SELECT_COLS}
      FROM "ApiToken" t
      INNER JOIN "EditorAccount" a ON a."id" = t."accountId"
      WHERE t."tokenHash" = ?
      LIMIT 1`,
      args: [credential.tokenHash],
    },
    {
      sql: `SELECT c."expertId" AS "expertId"
      FROM "ExpertEditorClearance" c
      INNER JOIN "ApiToken" t ON t."accountId" = c."editorId"
      WHERE t."tokenHash" = ?`,
      args: [credential.tokenHash],
    },
  ];
}

export function resolveAuthFromBatchRows(
  credential: NonNullable<RequestAuthCredential>,
  primaryRow: Row | undefined,
  clearanceRows: Row[],
  libsql: LibsqlClient,
): FastAuthenticatedSession | null {
  if (!primaryRow) return null;
  const now = new Date();
  const active = toBool(primaryRow.acc_active, false);
  const expertClearances = clearanceRows.map((r) => ({ expertId: toStr(r.expertId) }));

  const rawAccount = {
    id: toStr(primaryRow.acc_id),
    name: toStr(primaryRow.acc_name),
    username: toStr(primaryRow.acc_username),
    email: toStr(primaryRow.acc_email),
    phone: toOptStr(primaryRow.acc_phone),
    avatarUrl: toOptStr(primaryRow.acc_avatarUrl),
    bio: toOptStr(primaryRow.acc_bio),
    role: toStr(primaryRow.acc_role),
    desk: toStr(primaryRow.acc_desk, "Nasional"),
    jobTitle: toStr(primaryRow.acc_jobTitle, "Reporter"),
    active,
    mustChangePassword: toBool(primaryRow.acc_mustChangePassword, false),
    permissionsJson: toOptStr(primaryRow.acc_permissionsJson),
    allowedCategoriesJson: toOptStr(primaryRow.acc_allowedCategoriesJson),
    showInMasthead: toBool(primaryRow.acc_showInMasthead, true),
    mastheadOrder: toNum(primaryRow.acc_mastheadOrder, 100),
    ukwLevel: toOptStr(primaryRow.acc_ukwLevel),
    ukwNumber: toOptStr(primaryRow.acc_ukwNumber),
    totpEnabled: toBool(primaryRow.acc_totpEnabled, false),
    lastLoginAt: parseDbDate(primaryRow.acc_lastLoginAt),
    createdAt: parseDbDateRequired(primaryRow.acc_createdAt),
    expertClearances,
  };

  if (credential.type === "cookie") {
    const sessId = toStr(primaryRow.sess_id);
    const expiresAt = parseDbDate(primaryRow.sess_expiresAt);
    if (!expiresAt || expiresAt <= now || !active) {
      void libsql
        .execute({ sql: `DELETE FROM "EditorSession" WHERE "id" = ?`, args: [sessId] })
        .catch(() => {});
      return null;
    }

    const lastUsedAt = parseDbDate(primaryRow.sess_lastUsedAt);
    if (!lastUsedAt || now.getTime() - lastUsedAt.getTime() > 30 * 60 * 1000) {
      void libsql
        .execute({
          sql: `UPDATE "EditorSession" SET "lastUsedAt" = ? WHERE "id" = ?`,
          args: [formatDbTimestamp(now), sessId],
        })
        .catch(() => {});
    }

    return {
      sessionId: sessId,
      authType: "session",
      account: serializeAccount(rawAccount),
    };
  }

  const tokId = toStr(primaryRow.tok_id);
  const revokedAt = parseDbDate(primaryRow.tok_revokedAt);
  const expiresAt = parseDbDate(primaryRow.tok_expiresAt);
  if (revokedAt || (expiresAt && expiresAt <= now) || !active) {
    return null;
  }

  const lastUsedAt = parseDbDate(primaryRow.tok_lastUsedAt);
  if (!lastUsedAt || now.getTime() - lastUsedAt.getTime() > 5 * 60 * 1000) {
    void libsql
      .execute({
        sql: `UPDATE "ApiToken" SET "lastUsedAt" = ? WHERE "id" = ?`,
        args: [formatDbTimestamp(now), tokId],
      })
      .catch(() => {});
  }

  const scopes = parseTokenScopes(toStr(primaryRow.tok_scopesJson, "[]"));
  const account = serializeAccount(rawAccount);
  account.tokenScopes = scopes;
  const tokName = toStr(primaryRow.tok_name);
  const tokAgent = toOptStr(primaryRow.tok_agentName);

  return {
    sessionId: `token:${tokId}`,
    authType: "api_token",
    account,
    tokenId: tokId,
    tokenName: tokName,
    tokenPrefix: toStr(primaryRow.tok_prefix),
    tokenPreset: toOptStr(primaryRow.tok_preset),
    tokenScopes: scopes,
    agentName: credential.headerAgent || tokAgent || tokName,
  };
}

/* ==========================================================================
   Article SQL projection & row mappers
   ========================================================================== */

const ARTICLE_BASE_COLS = `
  a."id", a."slug", a."title", a."summary",
  a."category", a."categoryId", a."format", a."status",
  a."isLead", a."isBreaking",
  a."coverImage", a."coverCaption", a."coverCredit", a."coverFocalX", a."coverFocalY",
  a."tagsJson", a."location", a."readMinutes", a."views",
  a."authorId", a."expertId", a."reviewedById",
  a."publishedAt", a."scheduledAt", a."unpublishAt", a."deletedAt",
  a."isLiveBlog", a."liveBlogStatus", a."keyTakeawaysJson",
  a."audioUrl", a."audioDurationSec", a."aiDisclosure",
  a."seoTitle", a."seoDescription", a."ogImage", a."canonicalUrl", a."noIndex",
  a."headlineVariantB", a."isSponsored", a."sponsorName", a."sponsorUrl",
  a."accessLevel", a."lockedById", a."lockedAt",
  a."allowComments", a."retractionReason", a."createdAt", a."updatedAt",

  au."id" AS "author_id", au."name" AS "author_name", au."username" AS "author_username",
  au."desk" AS "author_desk", au."jobTitle" AS "author_jobTitle",
  au."avatarUrl" AS "author_avatarUrl", au."bio" AS "author_bio", au."ukwLevel" AS "author_ukwLevel",

  ex."id" AS "expert_id", ex."slug" AS "expert_slug", ex."name" AS "expert_name",
  ex."title" AS "expert_title", ex."organization" AS "expert_organization",
  ex."expertise" AS "expert_expertise", ex."avatarUrl" AS "expert_avatarUrl",
  ex."bio" AS "expert_bio", ex."clearanceMode" AS "expert_clearanceMode", ex."active" AS "expert_active",

  rv."id" AS "rev_id", rv."name" AS "rev_name", rv."username" AS "rev_username",
  rv."desk" AS "rev_desk", rv."jobTitle" AS "rev_jobTitle",
  rv."avatarUrl" AS "rev_avatarUrl", rv."bio" AS "rev_bio", rv."ukwLevel" AS "rev_ukwLevel",

  cat."slug" AS "cat_slug", cat."name" AS "cat_name",
  lk."name" AS "lockedBy_name"
`;

const ARTICLE_JOINS = `
  FROM "Article" a
  LEFT JOIN "EditorAccount" au ON au."id" = a."authorId"
  LEFT JOIN "ExpertColumnist" ex ON ex."id" = a."expertId"
  LEFT JOIN "EditorAccount" rv ON rv."id" = a."reviewedById"
  LEFT JOIN "Category" cat ON cat."id" = a."categoryId"
  LEFT JOIN "EditorAccount" lk ON lk."id" = a."lockedById"
`;

interface MappedCorrection {
  id: string;
  articleId: string;
  type: string;
  summary: string;
  linkedArticleId: string | null;
  createdAt: Date;
  linkedArticle: { slug: string; title: string } | null;
  createdBy: { name: string } | null;
}

interface MappedCoAuthor {
  id: string;
  accountId: string;
  role: string;
  account: {
    id: string;
    name: string;
    username?: string;
    desk: string;
    jobTitle: string;
    avatarUrl: string | null;
    bio: string | null;
    ukwLevel?: string | null;
  } | null;
}

function mapCorrectionRow(row: Row): MappedCorrection {
  return {
    id: toStr(row.id),
    articleId: toStr(row.articleId),
    type: toStr(row.type, "CORRECTION"),
    summary: toStr(row.summary),
    linkedArticleId: toOptStr(row.linkedArticleId),
    createdAt: parseDbDateRequired(row.createdAt),
    linkedArticle: row.linked_slug
      ? { slug: toStr(row.linked_slug), title: toStr(row.linked_title) }
      : null,
    createdBy: row.createdBy_name ? { name: toStr(row.createdBy_name) } : null,
  };
}

function mapCoAuthorRow(row: Row): MappedCoAuthor {
  return {
    id: toStr(row.id),
    accountId: toStr(row.accountId),
    role: toStr(row.role, "CO_AUTHOR"),
    account: row.acc_id
      ? {
          id: toStr(row.acc_id),
          name: toStr(row.acc_name),
          username: toStr(row.acc_username),
          desk: toStr(row.acc_desk, "Nasional"),
          jobTitle: toStr(row.acc_jobTitle, "Reporter"),
          avatarUrl: toOptStr(row.acc_avatarUrl),
          bio: toOptStr(row.acc_bio),
          ukwLevel: toOptStr(row.acc_ukwLevel),
        }
      : null,
  };
}

function mapNoteRow(row: Row): EditorialNote {
  return serializeNote({
    id: toStr(row.id),
    articleId: toStr(row.articleId),
    authorId: toStr(row.authorId),
    message: toStr(row.message),
    createdAt: parseDbDateRequired(row.createdAt),
    author: row.au_id
      ? {
          id: toStr(row.au_id),
          name: toStr(row.au_name),
          username: toStr(row.au_username),
          desk: toStr(row.au_desk, "Nasional"),
          jobTitle: toStr(row.au_jobTitle, "Reporter"),
          avatarUrl: toOptStr(row.au_avatarUrl),
          bio: toOptStr(row.au_bio),
          ukwLevel: toOptStr(row.au_ukwLevel),
        }
      : null,
  });
}

function mapRevisionRow(row: Row, includeBlocks: boolean): ArticleRevisionItem {
  return serializeRevision({
    id: toStr(row.id),
    articleId: toStr(row.articleId),
    versionNumber: toNum(row.versionNumber, 1),
    title: toStr(row.title),
    summary: toStr(row.summary),
    blocksJson: includeBlocks ? toStr(row.blocksJson, "[]") : null,
    category: toStr(row.category),
    status: toStr(row.status),
    changeNote: toOptStr(row.changeNote),
    editor: row.editor_name ? { name: toStr(row.editor_name) } : null,
    createdAt: parseDbDateRequired(row.createdAt),
  });
}

function mapArticleRow(
  row: Row,
  options: {
    includeBody: boolean;
    coAuthors?: MappedCoAuthor[];
    corrections?: MappedCorrection[];
  },
): Article {
  return serializeArticle({
    id: toStr(row.id),
    slug: toStr(row.slug),
    title: toStr(row.title),
    summary: toStr(row.summary),
    ...(options.includeBody
      ? {
          content: toStr(row.content, ""),
          blocksJson: toStr(row.blocksJson, "[]"),
        }
      : {}),
    category: toStr(row.category, "Nasional"),
    categoryId: toOptStr(row.categoryId),
    categoryRef:
      row.cat_slug && row.cat_name
        ? { slug: toStr(row.cat_slug), name: toStr(row.cat_name) }
        : null,
    format: toStr(row.format, "STANDARD"),
    status: toStr(row.status, "DRAFT"),
    isLead: toBool(row.isLead, false),
    isBreaking: toBool(row.isBreaking, false),
    coverImage: toOptStr(row.coverImage),
    coverCaption: toOptStr(row.coverCaption),
    coverCredit: toOptStr(row.coverCredit),
    coverFocalX: toNum(row.coverFocalX, 50),
    coverFocalY: toNum(row.coverFocalY, 50),
    tagsJson: toStr(row.tagsJson, "[]"),
    location: toStr(row.location, "Jakarta"),
    readMinutes: toNum(row.readMinutes, 3),
    views: toNum(row.views, 0),
    authorId: toStr(row.authorId),
    expertId: toOptStr(row.expertId),
    reviewedById: toOptStr(row.reviewedById),
    publishedAt: parseDbDate(row.publishedAt),
    scheduledAt: parseDbDate(row.scheduledAt),
    unpublishAt: parseDbDate(row.unpublishAt),
    deletedAt: parseDbDate(row.deletedAt),
    isLiveBlog: toBool(row.isLiveBlog, false),
    liveBlogStatus: toStr(row.liveBlogStatus, "LIVE"),
    keyTakeawaysJson: toStr(row.keyTakeawaysJson, "[]"),
    audioUrl: toOptStr(row.audioUrl),
    audioDurationSec: toOptNum(row.audioDurationSec),
    aiDisclosure: toOptStr(row.aiDisclosure),
    seoTitle: toOptStr(row.seoTitle),
    seoDescription: toOptStr(row.seoDescription),
    ogImage: toOptStr(row.ogImage),
    canonicalUrl: toOptStr(row.canonicalUrl),
    noIndex: toBool(row.noIndex, false),
    headlineVariantB: toOptStr(row.headlineVariantB),
    isSponsored: toBool(row.isSponsored, false),
    sponsorName: toOptStr(row.sponsorName),
    sponsorUrl: toOptStr(row.sponsorUrl),
    accessLevel: toStr(row.accessLevel, "FREE"),
    lockedById: toOptStr(row.lockedById),
    lockedBy: row.lockedBy_name ? { name: toStr(row.lockedBy_name) } : null,
    lockedAt: parseDbDate(row.lockedAt),
    allowComments: toBool(row.allowComments, true),
    retractionReason: toOptStr(row.retractionReason),
    createdAt: parseDbDateRequired(row.createdAt),
    updatedAt: parseDbDateRequired(row.updatedAt),
    author: row.author_id
      ? {
          id: toStr(row.author_id),
          name: toStr(row.author_name),
          username: toStr(row.author_username),
          desk: toStr(row.author_desk, "Nasional"),
          jobTitle: toStr(row.author_jobTitle, "Reporter"),
          avatarUrl: toOptStr(row.author_avatarUrl),
          bio: toOptStr(row.author_bio),
          ukwLevel: toOptStr(row.author_ukwLevel),
        }
      : null,
    expert: row.expert_id
      ? {
          id: toStr(row.expert_id),
          slug: toStr(row.expert_slug),
          name: toStr(row.expert_name),
          title: toStr(row.expert_title),
          organization: toStr(row.expert_organization),
          expertise: toStr(row.expert_expertise),
          avatarUrl: toOptStr(row.expert_avatarUrl),
          bio: toStr(row.expert_bio),
          clearanceMode: toStr(row.expert_clearanceMode, "RESTRICTED"),
          active: toBool(row.expert_active, true),
        }
      : null,
    reviewedBy: row.rev_id
      ? {
          id: toStr(row.rev_id),
          name: toStr(row.rev_name),
          username: toStr(row.rev_username),
          desk: toStr(row.rev_desk, "Nasional"),
          jobTitle: toStr(row.rev_jobTitle, "Reporter"),
          avatarUrl: toOptStr(row.rev_avatarUrl),
          bio: toOptStr(row.rev_bio),
          ukwLevel: toOptStr(row.rev_ukwLevel),
        }
      : null,
    coAuthors: options.coAuthors,
    corrections: options.corrections,
  });
}

/* ==========================================================================
   1. Single-RTT GET /api/articles/[id] (auth + article + notes + optional lite revisions)
   ========================================================================== */

export interface FastArticleBundleResult {
  session: FastAuthenticatedSession | null;
  article: Article | null;
  notes: EditorialNote[];
  revisions?: ArticleRevisionItem[];
}

export async function loadArticleBundleFast(params: {
  idOrSlug: string;
  credential: RequestAuthCredential;
  includeRevisions?: boolean;
}): Promise<FastArticleBundleResult | null> {
  const libsql = getLibsqlClient();
  if (!libsql) return null;

  const { idOrSlug, credential, includeRevisions = false } = params;
  const hasCred = Boolean(credential);

  const statements: InStatement[] = [];
  let idxAuthPrimary = -1;
  let idxAuthClearance = -1;
  if (credential) {
    idxAuthPrimary = statements.length;
    idxAuthClearance = statements.length + 1;
    statements.push(...buildAuthStatements(credential));
  }

  const idxArticle = statements.length;
  statements.push({
    sql: `SELECT a."content", a."blocksJson", ${ARTICLE_BASE_COLS}
      ${ARTICLE_JOINS}
      WHERE a."id" = ? OR a."slug" = ?
      LIMIT 1`,
    args: [idOrSlug, idOrSlug],
  });

  const idxCoAuthors = statements.length;
  statements.push({
    sql: `SELECT
        ca."id", ca."accountId", ca."role",
        acc."id" AS "acc_id", acc."name" AS "acc_name", acc."username" AS "acc_username",
        acc."desk" AS "acc_desk", acc."jobTitle" AS "acc_jobTitle",
        acc."avatarUrl" AS "acc_avatarUrl", acc."bio" AS "acc_bio", acc."ukwLevel" AS "acc_ukwLevel"
      FROM "ArticleCoAuthor" ca
      LEFT JOIN "EditorAccount" acc ON acc."id" = ca."accountId"
      WHERE ca."articleId" = (SELECT "id" FROM "Article" WHERE "id" = ? OR "slug" = ? LIMIT 1)
      ORDER BY ca."sortOrder" ASC`,
    args: [idOrSlug, idOrSlug],
  });

  const idxCorrections = statements.length;
  statements.push({
    sql: `SELECT
        c."id", c."articleId", c."type", c."summary", c."linkedArticleId", c."createdAt",
        la."slug" AS "linked_slug", la."title" AS "linked_title",
        cb."name" AS "createdBy_name"
      FROM "ArticleCorrection" c
      LEFT JOIN "Article" la ON la."id" = c."linkedArticleId"
      LEFT JOIN "EditorAccount" cb ON cb."id" = c."createdById"
      WHERE c."articleId" = (SELECT "id" FROM "Article" WHERE "id" = ? OR "slug" = ? LIMIT 1)
      ORDER BY c."createdAt" DESC`,
    args: [idOrSlug, idOrSlug],
  });

  let idxNotes = -1;
  if (hasCred) {
    idxNotes = statements.length;
    statements.push({
      sql: `SELECT
          n."id", n."articleId", n."authorId", n."message", n."createdAt",
          au."id" AS "au_id", au."name" AS "au_name", au."username" AS "au_username",
          au."desk" AS "au_desk", au."jobTitle" AS "au_jobTitle",
          au."avatarUrl" AS "au_avatarUrl", au."bio" AS "au_bio", au."ukwLevel" AS "au_ukwLevel"
        FROM "EditorialNote" n
        LEFT JOIN "EditorAccount" au ON au."id" = n."authorId"
        WHERE n."articleId" = (SELECT "id" FROM "Article" WHERE "id" = ? OR "slug" = ? LIMIT 1)
        ORDER BY n."createdAt" DESC`,
      args: [idOrSlug, idOrSlug],
    });
  }

  let idxRevisions = -1;
  if (hasCred && includeRevisions) {
    idxRevisions = statements.length;
    statements.push({
      sql: `SELECT
          r."id", r."articleId", r."versionNumber", r."title", r."summary",
          r."category", r."status", r."changeNote", r."createdAt",
          e."name" AS "editor_name"
        FROM "ArticleRevision" r
        LEFT JOIN "EditorAccount" e ON e."id" = r."editorId"
        WHERE r."articleId" = (SELECT "id" FROM "Article" WHERE "id" = ? OR "slug" = ? LIMIT 1)
        ORDER BY r."versionNumber" DESC
        LIMIT 12`,
      args: [idOrSlug, idOrSlug],
    });
  }

  // Execute EVERY query in ONE single HTTP round-trip (completely Mutex-free!)
  const results = await libsql.batch(statements, "read");

  const session =
    credential && idxAuthPrimary >= 0
      ? resolveAuthFromBatchRows(
          credential,
          results[idxAuthPrimary]?.rows[0],
          results[idxAuthClearance]?.rows ?? [],
          libsql,
        )
      : null;

  const articleRow = results[idxArticle]?.rows[0];
  if (!articleRow) {
    return { session, article: null, notes: [] };
  }

  const coAuthors = (results[idxCoAuthors]?.rows ?? []).map(mapCoAuthorRow);
  const corrections = (results[idxCorrections]?.rows ?? []).map(mapCorrectionRow);
  const article = mapArticleRow(articleRow, {
    includeBody: true,
    coAuthors,
    corrections,
  });

  const canReadStudio = Boolean(session && hasTokenScope(session.account, "studio:read"));
  const notes =
    canReadStudio && idxNotes >= 0
      ? (results[idxNotes]?.rows ?? []).map(mapNoteRow)
      : [];

  const canReadRevisions = Boolean(
    session && hasAnyTokenScope(session.account, ["articles:revisions", "studio:read"]),
  );
  const revisions =
    includeRevisions && canReadRevisions && idxRevisions >= 0
      ? (results[idxRevisions]?.rows ?? []).map((r) => mapRevisionRow(r, false))
      : undefined;

  return { session, article, notes, revisions };
}

/* ==========================================================================
   2. Mutex-free fast lock/unlock handler for PATCH /api/articles/[id]
   ========================================================================== */

export async function handleArticleLockFast(params: {
  id: string;
  lockAction: "lock" | "unlock" | "force_lock";
  session: FastAuthenticatedSession;
  perms: EditorPermissions;
}): Promise<{ status: number; body: Record<string, unknown> } | null> {
  const libsql = getLibsqlClient();
  if (!libsql) return null;

  const { id, lockAction, session, perms } = params;
  const account = session.account;

  const res = await libsql.execute({
    sql: `SELECT
        a."id", a."lockedById", a."lockedAt", a."expertId",
        lk."name" AS "lockedBy_name",
        ex."id" AS "expert_id", ex."clearanceMode" AS "expert_clearanceMode"
      FROM "Article" a
      LEFT JOIN "EditorAccount" lk ON lk."id" = a."lockedById"
      LEFT JOIN "ExpertColumnist" ex ON ex."id" = a."expertId"
      WHERE a."id" = ?
      LIMIT 1`,
    args: [id],
  });

  const row = res.rows[0];
  if (!row) {
    return { status: 404, body: { ok: false, error: "Artikel tidak ditemukan." } };
  }

  const targetId = toStr(row.id);
  const lockedById = toOptStr(row.lockedById);
  const lockedAt = parseDbDate(row.lockedAt);
  const lockedByName = toOptStr(row.lockedBy_name);
  const expertId = toOptStr(row.expertId);

  const targetExpertInfo = row.expert_id
    ? {
        id: toStr(row.expert_id),
        clearanceMode:
          toStr(row.expert_clearanceMode) === "ALL_CLEARED"
            ? ("ALL_CLEARED" as const)
            : ("RESTRICTED" as const),
      }
    : expertId
      ? { id: expertId, clearanceMode: "RESTRICTED" as const }
      : null;

  if (
    targetExpertInfo &&
    lockAction !== "unlock" &&
    !hasExpertClearance(account, targetExpertInfo)
  ) {
    return {
      status: 403,
      body: {
        ok: false,
        error: "Akun Anda tidak memiliki clearance untuk mengelola artikel Kolom Pakar ini.",
      },
    };
  }

  const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000);
  const isActivelyLockedByOther =
    Boolean(lockedById) &&
    lockedById !== account.id &&
    Boolean(lockedAt && lockedAt > tenMinAgo);

  if (lockAction === "lock") {
    if (
      session.authType === "api_token" &&
      !hasAnyTokenScope(account, ["articles:write_draft", "articles:publish"])
    ) {
      return {
        status: 403,
        body: { ok: false, error: "Token tidak memiliki izin mengunci sunting naskah." },
      };
    }
    if (isActivelyLockedByOther) {
      return {
        status: 423,
        body: {
          ok: false,
          lockedBy: lockedByName ?? "Editor lain",
          error: `Naskah sedang disunting oleh ${lockedByName ?? "anggota tim lain"}.`,
        },
      };
    }
    await libsql.execute({
      sql: `UPDATE "Article" SET "lockedById" = ?, "lockedAt" = ? WHERE "id" = ?`,
      args: [account.id, formatDbTimestamp(new Date()), targetId],
    });
    return { status: 200, body: { ok: true, lockedById: account.id } };
  }

  if (lockAction === "force_lock") {
    if (!perms.canEditAnyArticle) {
      return {
        status: 403,
        body: { ok: false, error: "Hanya editor yang dapat mengambil alih kunci sunting." },
      };
    }
    await libsql.execute({
      sql: `UPDATE "Article" SET "lockedById" = ?, "lockedAt" = ? WHERE "id" = ?`,
      args: [account.id, formatDbTimestamp(new Date()), targetId],
    });
    return { status: 200, body: { ok: true, lockedById: account.id } };
  }

  // unlock
  if (lockedById === account.id) {
    await libsql.execute({
      sql: `UPDATE "Article" SET "lockedById" = NULL, "lockedAt" = NULL WHERE "id" = ?`,
      args: [targetId],
    });
  }
  return { status: 200, body: { ok: true } };
}

/* ==========================================================================
   3. Single-RTT GET /api/articles/[id]/revisions (optional lite mode omitting blocksJson)
   ========================================================================== */

export async function loadArticleRevisionsFast(params: {
  articleId: string;
  credential: RequestAuthCredential;
  includeBlocks: boolean;
  limit: number;
}): Promise<{
  session: FastAuthenticatedSession | null;
  revisions: ArticleRevisionItem[];
} | null> {
  const libsql = getLibsqlClient();
  if (!libsql) return null;

  const { articleId, credential, includeBlocks, limit } = params;
  if (!credential) {
    return { session: null, revisions: [] };
  }

  const statements: InStatement[] = [
    ...buildAuthStatements(credential),
    {
      sql: `SELECT
          r."id", r."articleId", r."versionNumber", r."title", r."summary",
          ${includeBlocks ? `r."blocksJson",` : ""}
          r."category", r."status", r."changeNote", r."createdAt",
          e."name" AS "editor_name"
        FROM "ArticleRevision" r
        LEFT JOIN "EditorAccount" e ON e."id" = r."editorId"
        WHERE r."articleId" = ?
        ORDER BY r."versionNumber" DESC
        LIMIT ?`,
      args: [articleId, limit],
    },
  ];

  const results = await libsql.batch(statements, "read");
  const session = resolveAuthFromBatchRows(
    credential,
    results[0]?.rows[0],
    results[1]?.rows ?? [],
    libsql,
  );
  if (!session) {
    return { session: null, revisions: [] };
  }

  const revisions = (results[2]?.rows ?? []).map((r) => mapRevisionRow(r, includeBlocks));
  return { session, revisions };
}

/* ==========================================================================
   4. Single-RTT SSR /redaksi workspace loader (replaces 30+ serialized Prisma queries)
   ========================================================================== */

export interface FastRedaksiWorkspace {
  articles: Article[];
  users: EditorAccount[];
  contacts: ContactOption[];
  categories: CategoryItem[];
  experts: ExpertColumnistItem[];
  directArticleId: string | null;
  directNotes: EditorialNote[];
  directRevisions: ArticleRevisionItem[];
}

export async function loadRedaksiWorkspaceFast(params: {
  directBodyArticleId: string | null;
  sessionAccount: EditorAccount;
  perms: EditorPermissions;
}): Promise<FastRedaksiWorkspace | null> {
  const libsql = getLibsqlClient();
  if (!libsql) return null;

  const { directBodyArticleId, sessionAccount, perms } = params;
  const nowIso = formatDbTimestamp(new Date());

  const statements: InStatement[] = [
    // 0: 250 lightweight article rows (omits content & blocksJson)
    {
      sql: `SELECT ${ARTICLE_BASE_COLS}
        ${ARTICLE_JOINS}
        ORDER BY a."updatedAt" DESC
        LIMIT 250`,
      args: [],
    },
    // 1: Corrections for top 250 articles
    {
      sql: `SELECT
          c."id", c."articleId", c."type", c."summary", c."linkedArticleId", c."createdAt",
          la."slug" AS "linked_slug", la."title" AS "linked_title",
          cb."name" AS "createdBy_name"
        FROM "ArticleCorrection" c
        LEFT JOIN "Article" la ON la."id" = c."linkedArticleId"
        LEFT JOIN "EditorAccount" cb ON cb."id" = c."createdById"
        WHERE c."articleId" IN (SELECT "id" FROM "Article" ORDER BY "updatedAt" DESC LIMIT 250)
        ORDER BY c."createdAt" DESC`,
      args: [],
    },
    // 2: All editor accounts + authored count + active session count
    {
      sql: `SELECT
          u."id", u."name", u."username", u."email", u."phone", u."avatarUrl", u."bio",
          u."role", u."desk", u."jobTitle", u."active", u."mustChangePassword",
          u."permissionsJson", u."allowedCategoriesJson", u."showInMasthead", u."mastheadOrder",
          u."ukwLevel", u."ukwNumber", u."totpEnabled", u."lastLoginAt", u."createdAt",
          (SELECT COUNT(*) FROM "Article" a WHERE a."authorId" = u."id") AS "_count_authoredArticles",
          (SELECT COUNT(*) FROM "EditorSession" s WHERE s."accountId" = u."id" AND s."expiresAt" > ?) AS "_count_sessions"
        FROM "EditorAccount" u
        ORDER BY u."createdAt" ASC`,
      args: [nowIso],
    },
    // 3: All expert clearances
    {
      sql: `SELECT "expertId", "editorId" FROM "ExpertEditorClearance"`,
      args: [],
    },
    // 4: All categories + leadEditor name + article count
    {
      sql: `SELECT
          c."id", c."slug", c."name", c."description", c."accentColor", c."coverImage",
          c."layoutMode", c."parentId", c."leadEditorId", c."showInNav", c."sortOrder",
          c."active", c."seoTitle", c."seoDescription",
          lead."name" AS "leadEditor_name",
          (SELECT COUNT(*) FROM "Article" a WHERE a."categoryId" = c."id") AS "_count_articles"
        FROM "Category" c
        LEFT JOIN "EditorAccount" lead ON lead."id" = c."leadEditorId"
        ORDER BY c."sortOrder" ASC, c."name" ASC`,
      args: [],
    },
    // 5: All expert columnists + non-deleted article count
    {
      sql: `SELECT
          e."id", e."slug", e."name", e."title", e."organization", e."expertise",
          e."avatarUrl", e."bio", e."clearanceMode", e."active", e."sortOrder",
          e."createdAt", e."updatedAt",
          (SELECT COUNT(*) FROM "Article" a WHERE a."expertId" = e."id" AND a."deletedAt" IS NULL) AS "_count_articles"
        FROM "ExpertColumnist" e
        ORDER BY e."active" DESC, e."sortOrder" ASC, e."name" ASC`,
      args: [],
    },
  ];

  // Conditional statements when deep-linking directly to ?edit=<id> or ?story=<id>
  let idxDirectArticle = -1;
  let idxDirectCoAuthors = -1;
  let idxDirectCorrections = -1;
  let idxDirectNotes = -1;
  let idxDirectRevisions = -1;

  if (directBodyArticleId) {
    idxDirectArticle = statements.length;
    statements.push({
      sql: `SELECT a."content", a."blocksJson", ${ARTICLE_BASE_COLS}
        ${ARTICLE_JOINS}
        WHERE a."id" = ?
        LIMIT 1`,
      args: [directBodyArticleId],
    });

    idxDirectCoAuthors = statements.length;
    statements.push({
      sql: `SELECT
          ca."id", ca."accountId", ca."role",
          acc."id" AS "acc_id", acc."name" AS "acc_name", acc."username" AS "acc_username",
          acc."desk" AS "acc_desk", acc."jobTitle" AS "acc_jobTitle",
          acc."avatarUrl" AS "acc_avatarUrl", acc."bio" AS "acc_bio", acc."ukwLevel" AS "acc_ukwLevel"
        FROM "ArticleCoAuthor" ca
        LEFT JOIN "EditorAccount" acc ON acc."id" = ca."accountId"
        WHERE ca."articleId" = ?
        ORDER BY ca."sortOrder" ASC`,
      args: [directBodyArticleId],
    });

    idxDirectCorrections = statements.length;
    statements.push({
      sql: `SELECT
          c."id", c."articleId", c."type", c."summary", c."linkedArticleId", c."createdAt",
          la."slug" AS "linked_slug", la."title" AS "linked_title",
          cb."name" AS "createdBy_name"
        FROM "ArticleCorrection" c
        LEFT JOIN "Article" la ON la."id" = c."linkedArticleId"
        LEFT JOIN "EditorAccount" cb ON cb."id" = c."createdById"
        WHERE c."articleId" = ?
        ORDER BY c."createdAt" DESC`,
      args: [directBodyArticleId],
    });

    idxDirectNotes = statements.length;
    statements.push({
      sql: `SELECT
          n."id", n."articleId", n."authorId", n."message", n."createdAt",
          au."id" AS "au_id", au."name" AS "au_name", au."username" AS "au_username",
          au."desk" AS "au_desk", au."jobTitle" AS "au_jobTitle",
          au."avatarUrl" AS "au_avatarUrl", au."bio" AS "au_bio", au."ukwLevel" AS "au_ukwLevel"
        FROM "EditorialNote" n
        LEFT JOIN "EditorAccount" au ON au."id" = n."authorId"
        WHERE n."articleId" = ?
        ORDER BY n."createdAt" DESC`,
      args: [directBodyArticleId],
    });

    idxDirectRevisions = statements.length;
    statements.push({
      sql: `SELECT
          r."id", r."articleId", r."versionNumber", r."title", r."summary",
          r."category", r."status", r."changeNote", r."createdAt",
          e."name" AS "editor_name"
        FROM "ArticleRevision" r
        LEFT JOIN "EditorAccount" e ON e."id" = r."editorId"
        WHERE r."articleId" = ?
        ORDER BY r."versionNumber" DESC
        LIMIT 12`,
      args: [directBodyArticleId],
    });
  }

  // Execute the ENTIRE /redaksi SSR workspace in ONE single HTTP round-trip!
  const results = await libsql.batch(statements, "read");

  // Group corrections by articleId
  const correctionsByArticle = new Map<string, MappedCorrection[]>();
  for (const row of results[1]?.rows ?? []) {
    const corr = mapCorrectionRow(row);
    const list = correctionsByArticle.get(corr.articleId);
    if (list) list.push(corr);
    else correctionsByArticle.set(corr.articleId, [corr]);
  }

  // Direct hydrated article (if deep-linked)
  let directSerialized: Article | null = null;
  let directNotes: EditorialNote[] = [];
  let directRevisions: ArticleRevisionItem[] = [];
  if (directBodyArticleId && idxDirectArticle >= 0) {
    const directRow = results[idxDirectArticle]?.rows[0];
    if (directRow) {
      const directCoAuthors = (results[idxDirectCoAuthors]?.rows ?? []).map(mapCoAuthorRow);
      const directCorrs = (results[idxDirectCorrections]?.rows ?? []).map(mapCorrectionRow);
      directSerialized = mapArticleRow(directRow, {
        includeBody: true,
        coAuthors: directCoAuthors,
        corrections: directCorrs,
      });
      directNotes = (results[idxDirectNotes]?.rows ?? []).map(mapNoteRow);
      directRevisions = (results[idxDirectRevisions]?.rows ?? []).map((r) =>
        mapRevisionRow(r, false),
      );
    }
  }

  const articles = (results[0]?.rows ?? []).map((row) => {
    const id = toStr(row.id);
    if (directSerialized && id === directSerialized.id) {
      return directSerialized;
    }
    return mapArticleRow(row, {
      includeBody: false,
      corrections: correctionsByArticle.get(id) ?? [],
    });
  });
  if (directSerialized && !articles.some((a) => a.id === directSerialized.id)) {
    articles.unshift(directSerialized);
  }

  // Index clearances by editorId and expertId
  const clearancesByEditor = new Map<string, Array<{ expertId: string }>>();
  const clearancesByExpert = new Map<string, string[]>();
  for (const row of results[3]?.rows ?? []) {
    const expertId = toStr(row.expertId);
    const editorId = toStr(row.editorId);
    const edList = clearancesByEditor.get(editorId);
    if (edList) edList.push({ expertId });
    else clearancesByEditor.set(editorId, [{ expertId }]);

    const exList = clearancesByExpert.get(expertId);
    if (exList) exList.push(editorId);
    else clearancesByExpert.set(expertId, [editorId]);
  }

  // Accounts & contacts
  const userBriefMap = new Map<
    string,
    { id: string; name: string; username: string; role: string; avatarUrl: string | null }
  >();
  const contacts: ContactOption[] = [];
  const users: EditorAccount[] = [];

  for (const row of results[2]?.rows ?? []) {
    const id = toStr(row.id);
    const active = toBool(row.active, true);
    const phone = toOptStr(row.phone);
    const name = toStr(row.name);
    const username = toStr(row.username);
    const role = toStr(row.role, "REPORTER");
    const avatarUrl = toOptStr(row.avatarUrl);
    const jobTitle = toStr(row.jobTitle, "Reporter");

    userBriefMap.set(id, { id, name, username, role, avatarUrl });

    if (active && phone?.trim()) {
      contacts.push({
        id,
        name,
        phone: phone.trim(),
        jobTitle,
      });
    }

    const serialized = serializeAccount({
      id,
      name,
      username,
      email: toStr(row.email),
      phone,
      avatarUrl,
      bio: toOptStr(row.bio),
      role,
      desk: toStr(row.desk, "Nasional"),
      jobTitle,
      active,
      mustChangePassword: toBool(row.mustChangePassword, false),
      permissionsJson: toOptStr(row.permissionsJson),
      allowedCategoriesJson: toOptStr(row.allowedCategoriesJson),
      showInMasthead: toBool(row.showInMasthead, true),
      mastheadOrder: toNum(row.mastheadOrder, 100),
      ukwLevel: toOptStr(row.ukwLevel),
      ukwNumber: toOptStr(row.ukwNumber),
      totpEnabled: toBool(row.totpEnabled, false),
      lastLoginAt: parseDbDate(row.lastLoginAt),
      createdAt: parseDbDateRequired(row.createdAt),
      expertClearances: clearancesByEditor.get(id) ?? [],
      _count: {
        authoredArticles: toNum(row._count_authoredArticles, 0),
        sessions: toNum(row._count_sessions, 0),
      },
    });

    if (!perms.canManageAccounts && id !== sessionAccount.id) {
      users.push({
        ...serialized,
        activeSessionCount: undefined,
        mustChangePassword: false,
      });
    } else {
      users.push(serialized);
    }
  }

  // Categories
  const categories = (results[4]?.rows ?? []).map((row) =>
    serializeCategory({
      id: toStr(row.id),
      slug: toStr(row.slug),
      name: toStr(row.name),
      description: toStr(row.description),
      accentColor: toStr(row.accentColor, "#bf091c"),
      coverImage: toOptStr(row.coverImage),
      layoutMode: toStr(row.layoutMode, "BROADSHEET"),
      parentId: toOptStr(row.parentId),
      leadEditorId: toOptStr(row.leadEditorId),
      showInNav: toBool(row.showInNav, true),
      sortOrder: toNum(row.sortOrder, 0),
      active: toBool(row.active, true),
      seoTitle: toOptStr(row.seoTitle),
      seoDescription: toOptStr(row.seoDescription),
      leadEditor: row.leadEditor_name ? { name: toStr(row.leadEditor_name) } : null,
      _count: { articles: toNum(row._count_articles, 0) },
    }),
  );

  // Experts
  const experts = (results[5]?.rows ?? []).map((row) => {
    const id = toStr(row.id);
    const editorIds = clearancesByExpert.get(id) ?? [];
    const serialized = serializeExpertColumnist({
      id,
      slug: toStr(row.slug),
      name: toStr(row.name),
      title: toStr(row.title),
      organization: toStr(row.organization),
      expertise: toStr(row.expertise),
      avatarUrl: toOptStr(row.avatarUrl),
      bio: toStr(row.bio),
      clearanceMode: toStr(row.clearanceMode, "RESTRICTED"),
      active: toBool(row.active, true),
      sortOrder: toNum(row.sortOrder, 100),
      createdAt: parseDbDateRequired(row.createdAt),
      updatedAt: parseDbDateRequired(row.updatedAt),
      clearances: editorIds.map((editorId) => ({
        editorId,
        editor: userBriefMap.get(editorId) ?? null,
      })),
      _count: { articles: toNum(row._count_articles, 0) },
    });

    if (!perms.canManageExperts) {
      const selfCleared = serialized.clearedEditorIds.includes(sessionAccount.id);
      return {
        ...serialized,
        clearedEditorIds: selfCleared ? [sessionAccount.id] : [],
        clearedEditors: undefined,
      };
    }
    return serialized;
  });

  return {
    articles,
    users,
    contacts,
    categories,
    experts,
    directArticleId: directSerialized?.id ?? null,
    directNotes,
    directRevisions,
  };
}
