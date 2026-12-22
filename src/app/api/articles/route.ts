import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  ALL_BLOCK_TYPES,
  blocksToPlainText,
  sanitizeRichHtml,
} from "@/lib/article-blocks";
import { recordAuditLog } from "@/lib/audit";
import { getClientMetadata, getCurrentSession } from "@/lib/auth";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import { estimateReadMinutes, slugify } from "@/lib/format";
import type {
  ArticleBlock,
  ArticleBlockType,
  ArticleFormat,
  ArticleStatus,
} from "@/lib/news-types";
import {
  canEditArticle,
  canUseCategory,
  getPermissions,
  hasAnyTokenScope,
  hasExpertClearance,
  hasTokenScope,
} from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import {
  ARTICLE_PUBLIC_INCLUDE,
  STUDIO_ARTICLE_LIST_SELECT,
  getPaginatedArticlesServer,
  syncArticleSearchIndex,
} from "@/lib/public-data";
import { serializeArticle } from "@/lib/serializers";
import { getIntegrationSettingsServer, getSiteSettingsServer } from "@/lib/site-config";
import { resolveSiteBaseUrl } from "@/lib/site-url";

const blockSchema = z.object({
  id: z.string().min(1),
  type: z.enum(ALL_BLOCK_TYPES as [ArticleBlockType, ...ArticleBlockType[]]),
  content: z.string().default(""),
  url: z.string().optional(),
  secondaryUrl: z.string().optional(),
  title: z.string().optional(),
  caption: z.string().optional(),
  secondaryCaption: z.string().optional(),
  credit: z.string().optional(),
  tone: z.enum(["neutral", "accent", "info"]).optional(),
  focalX: z.number().min(0).max(100).optional(),
  focalY: z.number().min(0).max(100).optional(),
  items: z
    .array(
      z.object({
        url: z.string(),
        caption: z.string().optional(),
        credit: z.string().optional(),
      }),
    )
    .optional(),
  timeline: z
    .array(
      z.object({
        date: z.string(),
        title: z.string(),
        description: z.string(),
      }),
    )
    .optional(),
  chartType: z.enum(["bar", "line", "table"]).optional(),
  chartUnit: z.string().optional(),
  chartData: z
    .array(z.object({ label: z.string(), value: z.number() }))
    .optional(),
  relatedSlugs: z.array(z.string()).optional(),
  relatedItems: z
    .array(
      z.object({
        slug: z.string().min(1),
        title: z.string().min(1),
        category: z.string().optional(),
        coverImage: z.string().optional(),
        publishedAt: z.string().nullable().optional(),
      }),
    )
    .optional(),
  pollId: z.string().optional(),
  platform: z.enum(["x", "instagram", "tiktok", "threads", "other"]).optional(),
});

const saveArticleSchema = z.object({
  id: z.string().optional(),
  slug: z.string().trim().max(180).optional(),
  title: z.string().trim().min(8, "Judul berita minimal 8 karakter.").max(220),
  summary: z.string().trim().min(12, "Ringkasan berita minimal 12 karakter.").max(500),
  blocks: z.array(blockSchema).default([]),
  content: z.string().optional().default(""),
  category: z.string().trim().min(2, "Rubrik wajib dipilih.").max(80),
  format: z
    .enum(["STANDARD", "BRIEF", "DEEP_DIVE", "OPINION", "ANALYSIS", "SPONSORED"])
    .default("STANDARD"),
  status: z
    .enum(["DRAFT", "IN_REVIEW", "SCHEDULED", "PUBLISHED", "ARCHIVED", "RETRACTED"])
    .default("DRAFT"),
  isLead: z.boolean().optional().default(false),
  isBreaking: z.boolean().optional().default(false),
  coverImage: z.string().optional().default(""),
  coverCaption: z.string().optional().default(""),
  coverCredit: z.string().optional().default(""),
  coverFocalX: z.number().int().min(0).max(100).optional().default(50),
  coverFocalY: z.number().int().min(0).max(100).optional().default(50),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).optional().default([]),
  location: z.string().trim().max(80).optional().default("Jakarta"),
  authorId: z.string().optional(),
  expertId: z.string().trim().optional().nullable(),
  coAuthors: z
    .array(
      z.object({
        accountId: z.string().min(1),
        role: z.enum(["CO_AUTHOR", "REPORTER", "PHOTOGRAPHER", "FACT_CHECKER"]),
      }),
    )
    .optional(),
  publishedAt: z.string().optional().nullable(),
  scheduledAt: z.string().optional().nullable(),
  unpublishAt: z.string().optional().nullable(),
  isLiveBlog: z.boolean().optional().default(false),
  liveBlogStatus: z.enum(["LIVE", "ENDED"]).optional().default("LIVE"),
  keyTakeaways: z.array(z.string().trim().min(1).max(240)).max(5).optional().default([]),
  audioUrl: z.string().trim().optional().nullable(),
  audioDurationSec: z.number().int().min(0).optional().nullable(),
  aiDisclosure: z.string().trim().max(240).optional().nullable(),
  seoTitle: z.string().trim().max(120).optional().nullable(),
  seoDescription: z.string().trim().max(260).optional().nullable(),
  ogImage: z.string().trim().optional().nullable(),
  canonicalUrl: z.string().trim().max(320).optional().nullable(),
  noIndex: z.boolean().optional().default(false),
  headlineVariantB: z.string().trim().max(220).optional().nullable(),
  isSponsored: z.boolean().optional().default(false),
  sponsorName: z.string().trim().max(120).optional().nullable(),
  sponsorUrl: z.string().trim().max(320).optional().nullable(),
  accessLevel: z.enum(["FREE", "REGISTERED", "SUPPORTER"]).optional().default("FREE"),
  allowComments: z.boolean().optional().default(true),
  retractionReason: z.string().trim().max(500).optional().nullable(),
  changeNote: z.string().trim().max(200).optional(),
  expectedUpdatedAt: z.string().trim().optional().nullable(),
});

function sanitizeBlocks(blocks: ArticleBlock[]): ArticleBlock[] {
  return blocks.map((block) => {
    const cleanRelatedSlugs = block.relatedSlugs
      ? Array.from(new Set(block.relatedSlugs.map((s) => s.trim()).filter(Boolean)))
      : undefined;
    const cleanRelatedItems = block.relatedItems
      ? block.relatedItems
          .map((item) => ({
            slug: item.slug.trim(),
            title: item.title.trim(),
            category: item.category?.trim() || undefined,
            coverImage: item.coverImage?.trim() || undefined,
            publishedAt: item.publishedAt ?? undefined,
          }))
          .filter((item) => item.slug.length > 0 && item.title.length > 0)
      : undefined;

    return {
      ...block,
      content:
        block.type === "text" || block.type === "callout"
          ? sanitizeRichHtml(block.content)
          : block.content.trim(),
      url: block.url?.trim() || undefined,
      secondaryUrl: block.secondaryUrl?.trim() || undefined,
      title: block.title?.trim() || undefined,
      caption: block.caption?.trim() || undefined,
      secondaryCaption: block.secondaryCaption?.trim() || undefined,
      credit: block.credit?.trim() || undefined,
      relatedSlugs: cleanRelatedSlugs,
      relatedItems:
        cleanRelatedItems && cleanRelatedItems.length > 0 ? cleanRelatedItems : undefined,
    };
  });
}

async function triggerOptionalPublishWebhooks(article: { title: string; slug: string; summary: string; category: string }) {
  try {
    const integrations = await getIntegrationSettingsServer(false);
    if (integrations.webhookPublishUrl) {
      void fetch(integrations.webhookPublishUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event: "article.published", article }),
      }).catch(() => {});
    }
    if (integrations.telegramBotToken && integrations.telegramChannelId) {
      const site = await getSiteSettingsServer();
      const siteUrl = resolveSiteBaseUrl(site.seo.siteUrl);
      const text = `📰 *${article.category}*\n\n${article.title}\n\n${article.summary}\n\n${siteUrl}/berita/${article.slug}`;
      void fetch(`https://api.telegram.org/bot${integrations.telegramBotToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: integrations.telegramChannelId,
          text,
          parse_mode: "Markdown",
        }),
      }).catch(() => {});
    }
  } catch {
    // Never block publishing
  }
}

export async function GET(request: NextRequest) {
  try {
    return await handleGetArticles(request);
  } catch (error) {
    console.error("GET /api/articles error:", error);
    return NextResponse.json(
      { ok: false, error: "Gagal memuat daftar artikel dari server." },
      { status: 500 },
    );
  }
}

async function handleGetArticles(request: NextRequest) {
  if (!hasDatabaseConfig()) {
    return NextResponse.json({ ok: true, articles: [], total: 0, page: 1, totalPages: 1 });
  }

  const sp = request.nextUrl.searchParams;
  const scope = sp.get("scope") ?? "public";
  const category = sp.get("category") ?? undefined;
  const status = sp.get("status") ?? undefined;
  const q = sp.get("q")?.trim() ?? undefined;
  const trash = sp.get("trash") === "1";

  const prisma = getPrisma();

  if (scope === "studio") {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
    }
    if (!hasTokenScope(session.account, "studio:read")) {
      return NextResponse.json(
        { ok: false, error: "Token tidak memiliki izin membaca daftar naskah studio (studio:read)." },
        { status: 403 },
      );
    }

    const includeAll = sp.get("includeAll") === "1";
    const rawPage = sp.get("page");
    const rawPageSize = sp.get("pageSize");
    const rawLimit = sp.get("limit");
    const isPaginated = rawPage !== null || rawPageSize !== null;
    const page = Math.max(1, Math.floor(Number(rawPage ?? "1") || 1));
    const requestedLimit = Number(rawPageSize ?? rawLimit ?? (isPaginated ? "20" : "250"));
    const maxTake = isPaginated ? 100 : 250;
    const take =
      Number.isFinite(requestedLimit) && requestedLimit > 0
        ? Math.min(maxTake, Math.floor(requestedLimit))
        : isPaginated
          ? 20
          : 250;
    const skip = isPaginated ? (page - 1) * take : 0;

    const where: Record<string, unknown> = includeAll
      ? {}
      : { deletedAt: trash ? { not: null } : null };
    if (
      status &&
      ["DRAFT", "IN_REVIEW", "SCHEDULED", "PUBLISHED", "ARCHIVED", "RETRACTED"].includes(status)
    ) {
      where.status = status;
    }
    if (category) {
      where.category = category;
    }
    const authorId = sp.get("authorId")?.trim();
    if (authorId) {
      where.authorId = authorId;
    }
    const expertId = sp.get("expertId")?.trim();
    if (expertId) {
      where.expertId = expertId;
    }
    if (q) {
      const tokens = q
        .split(/\s+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 6);
      if (tokens.length > 0) {
        where.AND = tokens.map((token) => ({
          OR: [
            { title: { contains: token } },
            { slug: { contains: token } },
            { summary: { contains: token } },
            { category: { contains: token } },
            { location: { contains: token } },
            { tagsJson: { contains: token } },
            { author: { name: { contains: token } } },
            { expert: { name: { contains: token } } },
          ],
        }));
      }
    }

    const sort = sp.get("sort")?.trim();
    const orderBy =
      sort === "updated_asc"
        ? { updatedAt: "asc" as const }
        : sort === "published_desc"
          ? [{ publishedAt: "desc" as const }, { updatedAt: "desc" as const }]
          : sort === "published_asc"
            ? [{ publishedAt: "asc" as const }, { updatedAt: "asc" as const }]
            : sort === "views_desc"
              ? { views: "desc" as const }
              : sort === "title_asc"
                ? { title: "asc" as const }
                : q
                  ? [{ publishedAt: "desc" as const }, { updatedAt: "desc" as const }]
                  : { updatedAt: "desc" as const };

    const [rows, total] = isPaginated
      ? await Promise.all([
          prisma.article.findMany({
            where,
            select: STUDIO_ARTICLE_LIST_SELECT,
            orderBy,
            skip,
            take,
          }),
          prisma.article.count({ where }),
        ])
      : [
          await prisma.article.findMany({
            where,
            select: STUDIO_ARTICLE_LIST_SELECT,
            orderBy,
            take,
          }),
          null,
        ];

    const articles = rows.map(serializeArticle);
    if (total !== null) {
      return NextResponse.json({
        ok: true,
        articles,
        total,
        page,
        pageSize: take,
        totalPages: Math.max(1, Math.ceil(total / take)),
      });
    }

    return NextResponse.json({ ok: true, articles });
  }

  // Public paginated & searchable scope
  const page = Number(sp.get("page") ?? "1") || 1;
  const pageSize = Number(sp.get("pageSize") ?? "12") || 12;
  const result = await getPaginatedArticlesServer({
    page,
    pageSize,
    category,
    categorySlug: sp.get("categorySlug") ?? undefined,
    tagSlug: sp.get("tagSlug") ?? undefined,
    format: sp.get("format") ?? undefined,
    authorUsername: sp.get("author") ?? undefined,
    expertSlug: sp.get("expert") ?? undefined,
    onlyExpertColumns: sp.get("kolom") === "1" ? true : undefined,
    dateFrom: sp.get("dateFrom") ?? undefined,
    dateTo: sp.get("dateTo") ?? undefined,
    q,
  });

  return NextResponse.json({ ok: true, ...result });
}

export async function POST(request: Request) {
  try {
    return await handlePostArticle(request);
  } catch (error) {
    console.error("POST /api/articles error:", error);
    return NextResponse.json(
      { ok: false, error: "Terjadi kesalahan di server saat menyimpan naskah. Silakan coba lagi." },
      { status: 500 },
    );
  }
}

async function handlePostArticle(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Sesi berakhir. Silakan masuk kembali." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data naskah tidak valid." }, { status: 400 });
  }

  const parsed = saveArticleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Data artikel tidak valid." },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const account = session.account;
  const perms = getPermissions(account);

  // Enforce granular token scopes for API token callers
  if (session.authType === "api_token") {
    if (!hasTokenScope(account, "articles:write_draft")) {
      return NextResponse.json(
        { ok: false, error: "Token tidak memiliki izin menulis atau mengubah naskah (articles:write_draft)." },
        { status: 403 },
      );
    }
    if (data.status === "IN_REVIEW" && !hasAnyTokenScope(account, ["articles:submit_review", "articles:publish"])) {
      return NextResponse.json(
        { ok: false, error: "Token tidak memiliki izin mengajukan naskah ke review (articles:submit_review)." },
        { status: 403 },
      );
    }
    if ((data.status === "PUBLISHED" || data.status === "SCHEDULED") && !hasTokenScope(account, "articles:publish")) {
      return NextResponse.json(
        { ok: false, error: "Token tidak memiliki izin menerbitkan/menjadwalkan naskah (articles:publish)." },
        { status: 403 },
      );
    }
    if ((data.status === "ARCHIVED" || data.status === "RETRACTED") && !hasTokenScope(account, "articles:archive")) {
      return NextResponse.json(
        { ok: false, error: "Token tidak memiliki izin mengarsipkan/mencabut naskah (articles:archive)." },
        { status: 403 },
      );
    }
  }

  const prisma = getPrisma();

  // Resolve dynamic category from DB
  const allCats = await prisma.category.findMany({ where: { active: true } });
  const catNames = allCats.map((c) => c.name);
  const matchedCat = allCats.find(
    (c) => c.name.toLowerCase() === data.category.toLowerCase() || c.slug === slugify(data.category),
  );
  const resolvedCategoryName = matchedCat?.name ?? data.category;

  if (!canUseCategory(account, resolvedCategoryName, catNames)) {
    return NextResponse.json(
      { ok: false, error: `Akun Anda tidak memiliki akses menulis pada rubrik ${resolvedCategoryName}.` },
      { status: 403 },
    );
  }

  const cleanBlocks = sanitizeBlocks(data.blocks);
  const derivedPlain = blocksToPlainText(cleanBlocks) || data.content.trim();

  if (data.status !== "DRAFT" && derivedPlain.length < 24 && cleanBlocks.length === 0 && !data.isLiveBlog) {
    return NextResponse.json(
      { ok: false, error: "Tambahkan minimal satu balok isi berita sebelum mengirim atau menerbitkan." },
      { status: 400 },
    );
  }

  const existing = data.id
    ? await prisma.article.findUnique({
        where: { id: data.id },
        include: {
          expert: {
            select: { id: true, slug: true, name: true, clearanceMode: true, active: true },
          },
        },
      })
    : null;

  if (data.id && !existing) {
    return NextResponse.json({ ok: false, error: "Artikel tidak ditemukan." }, { status: 404 });
  }

  // Optimistic concurrency guard for CLI / multi-editor safety
  if (existing && data.expectedUpdatedAt) {
    const expectedMs = new Date(data.expectedUpdatedAt).getTime();
    if (!Number.isNaN(expectedMs) && Math.abs(existing.updatedAt.getTime() - expectedMs) > 5) {
      return NextResponse.json(
        {
          ok: false,
          code: "CONFLICT",
          currentUpdatedAt: existing.updatedAt.toISOString(),
          error:
            "Naskah telah diubah oleh pihak lain sejak terakhir kali Anda mengambilnya. Tarik versi terbaru terlebih dahulu.",
        },
        { status: 409 },
      );
    }
  }

  if (
    existing &&
    !canEditArticle(account, {
      authorId: existing.authorId,
      status: existing.status as ArticleStatus,
      expertId: existing.expertId,
      expert: existing.expert
        ? {
            id: existing.expert.id,
            clearanceMode:
              existing.expert.clearanceMode === "ALL_CLEARED" ? "ALL_CLEARED" : "RESTRICTED",
          }
        : null,
    })
  ) {
    return NextResponse.json(
      {
        ok: false,
        error: existing.expertId
          ? "Akun Anda tidak memiliki clearance untuk menyunting artikel Kolom Pakar ini."
          : "Akun Anda tidak memiliki izin menyunting naskah ini.",
      },
      { status: 403 },
    );
  }

  let resolvedExpertId: string | null = existing?.expertId ?? null;
  let resolvedExpertSlug: string | null = existing?.expert?.slug ?? null;
  let resolvedExpertName: string | null = existing?.expert?.name ?? null;

  if (data.expertId !== undefined) {
    const requestedExpertId = data.expertId?.trim() || null;
    if (requestedExpertId) {
      const targetExpert = await prisma.expertColumnist.findUnique({
        where: { id: requestedExpertId },
        select: { id: true, slug: true, name: true, clearanceMode: true, active: true },
      });
      if (!targetExpert) {
        return NextResponse.json(
          { ok: false, error: "Profil pakar yang dipilih tidak ditemukan." },
          { status: 404 },
        );
      }
      if (!targetExpert.active && existing?.expertId !== targetExpert.id) {
        return NextResponse.json(
          { ok: false, error: `Profil pakar "${targetExpert.name}" sedang nonaktif.` },
          { status: 400 },
        );
      }
      if (!hasExpertClearance(account, targetExpert)) {
        return NextResponse.json(
          {
            ok: false,
            error: `Akun Anda tidak memiliki clearance untuk menulis artikel atas nama ${targetExpert.name}.`,
          },
          { status: 403 },
        );
      }
      resolvedExpertId = targetExpert.id;
      resolvedExpertSlug = targetExpert.slug;
      resolvedExpertName = targetExpert.name;
    } else {
      resolvedExpertId = null;
      resolvedExpertSlug = null;
      resolvedExpertName = null;
    }
  }

  let nextStatus: ArticleStatus = data.status;
  if ((nextStatus === "PUBLISHED" || nextStatus === "SCHEDULED") && !perms.canPublish) {
    nextStatus = "IN_REVIEW";
  }
  if ((nextStatus === "ARCHIVED" || nextStatus === "RETRACTED") && !perms.canArchive) {
    nextStatus = existing ? (existing.status as ArticleStatus) : "DRAFT";
  }

  const resolvedAuthorId = perms.canAssignAuthor
    ? data.authorId || existing?.authorId || account.id
    : existing?.authorId || account.id;

  const resolvedIsLead = perms.canSetPlacement
    ? data.isLead && nextStatus === "PUBLISHED"
    : existing?.isLead ?? false;

  const resolvedIsBreaking = perms.canSetPlacement
    ? data.isBreaking && nextStatus === "PUBLISHED"
    : existing?.isBreaking ?? false;

  const firstImageBlockUrl = cleanBlocks.find((b) => b.type === "image" && b.url)?.url;
  const resolvedCoverImage =
    data.coverImage.trim() ||
    firstImageBlockUrl ||
    (resolvedExpertId ? null : "/api/media/placeholders/jakarta-transit.jpg");

  const resolvedCoverCaption = data.coverCaption.trim() || data.title;
  const resolvedCoverCredit = data.coverCredit.trim() || "BRH Indonesia";

  let parsedPublishedAt: Date | null = existing?.publishedAt ?? null;
  if (data.publishedAt) {
    const candidate = new Date(data.publishedAt);
    if (!Number.isNaN(candidate.getTime())) parsedPublishedAt = candidate;
  }
  if (nextStatus === "PUBLISHED" && !parsedPublishedAt) {
    parsedPublishedAt = new Date();
  }

  let parsedScheduledAt: Date | null = null;
  if (data.scheduledAt) {
    const candidate = new Date(data.scheduledAt);
    if (!Number.isNaN(candidate.getTime())) parsedScheduledAt = candidate;
  }
  if (nextStatus === "SCHEDULED" && !parsedScheduledAt) {
    return NextResponse.json(
      { ok: false, error: "Pilih tanggal dan jam tayang untuk menjadwalkan berita." },
      { status: 400 },
    );
  }

  let parsedUnpublishAt: Date | null = null;
  if (data.unpublishAt) {
    const candidate = new Date(data.unpublishAt);
    if (!Number.isNaN(candidate.getTime())) parsedUnpublishAt = candidate;
  }

  const readMinutes = estimateReadMinutes(derivedPlain || data.summary);
  const cleanTags = Array.from(new Set(data.tags.map((t) => t.trim()).filter(Boolean))).slice(0, 8);

  // Slug handling + Automatic 301 Redirect if an existing published article's slug is changed!
  let slug = existing?.slug ?? (slugify(data.slug || data.title) || `berita-${Date.now()}`);
  if (existing && data.slug && slugify(data.slug) && slugify(data.slug) !== existing.slug) {
    const candidate = slugify(data.slug);
    const conflict = await prisma.article.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (conflict && conflict.id !== existing.id) {
      return NextResponse.json(
        {
          ok: false,
          error: `Alamat tautan "/berita/${candidate}" sudah dipakai berita lain. Gunakan alamat lain.`,
        },
        { status: 409 },
      );
    }
    slug = candidate;
    if (existing.status === "PUBLISHED") {
      await prisma.urlRedirect
        .upsert({
          where: { fromPath: `/berita/${existing.slug}` },
          create: {
            fromPath: `/berita/${existing.slug}`,
            toPath: `/berita/${slug}`,
            statusCode: 301,
            isAutoGenerated: true,
            note: `Otomatis saat alamat berita "${existing.title.slice(0, 60)}" diubah`,
          },
          update: { toPath: `/berita/${slug}` },
        })
        .catch(() => {});
    }
  } else if (!existing) {
    const baseSlug = slug;
    let suffix = 2;
    while (await prisma.article.findUnique({ where: { slug }, select: { id: true } })) {
      slug = `${baseSlug}-${suffix++}`;
    }
  }

  if (resolvedIsLead) {
    await prisma.article.updateMany({
      where: existing ? { id: { not: existing.id }, isLead: true } : { isLead: true },
      data: { isLead: false },
    });
  }
  if (resolvedIsBreaking) {
    await prisma.article.updateMany({
      where: existing ? { id: { not: existing.id }, isBreaking: true } : { isBreaking: true },
      data: { isBreaking: false },
    });
  }

  const savePayload = {
    slug,
    title: data.title,
    summary: data.summary,
    content: derivedPlain,
    blocksJson: JSON.stringify(cleanBlocks),
    category: resolvedCategoryName,
    categoryId: matchedCat?.id ?? null,
    format: (data.isSponsored ? "SPONSORED" : data.format) as ArticleFormat,
    status: nextStatus,
    isLead: resolvedIsLead,
    isBreaking: resolvedIsBreaking,
    coverImage: resolvedCoverImage,
    coverCaption: resolvedCoverCaption,
    coverCredit: resolvedCoverCredit,
    coverFocalX: data.coverFocalX,
    coverFocalY: data.coverFocalY,
    tagsJson: JSON.stringify(cleanTags),
    location: data.location || "Jakarta",
    readMinutes,
    authorId: resolvedAuthorId,
    expertId: resolvedExpertId,
    reviewedById: nextStatus === "PUBLISHED" ? account.id : existing?.reviewedById ?? null,
    publishedAt: parsedPublishedAt,
    scheduledAt: parsedScheduledAt,
    unpublishAt: parsedUnpublishAt,
    isLiveBlog: data.isLiveBlog,
    liveBlogStatus: data.liveBlogStatus,
    keyTakeawaysJson: JSON.stringify(data.keyTakeaways),
    audioUrl: data.audioUrl || null,
    audioDurationSec: data.audioDurationSec ?? null,
    aiDisclosure: data.aiDisclosure || null,
    seoTitle: data.seoTitle || null,
    seoDescription: data.seoDescription || null,
    ogImage: data.ogImage || null,
    canonicalUrl: data.canonicalUrl || null,
    noIndex: data.noIndex,
    headlineVariantB: data.headlineVariantB || null,
    isSponsored: data.isSponsored,
    sponsorName: data.sponsorName || null,
    sponsorUrl: data.sponsorUrl || null,
    accessLevel: data.accessLevel,
    allowComments: data.allowComments,
    retractionReason: data.retractionReason || null,
    lockedById: null,
    lockedAt: null,
  };

  let saved;
  if (existing) {
    saved = await prisma.article.update({
      where: { id: existing.id },
      data: savePayload,
      include: {
        ...ARTICLE_PUBLIC_INCLUDE,
        lockedBy: { select: { name: true } },
      },
    });
  } else {
    saved = await prisma.article.create({
      data: savePayload,
      include: {
        ...ARTICLE_PUBLIC_INCLUDE,
        lockedBy: { select: { name: true } },
      },
    });
  }

  // Sync relational tags
  await prisma.articleTag.deleteMany({ where: { articleId: saved.id } });
  for (const tagName of cleanTags) {
    const tSlug = slugify(tagName);
    if (!tSlug) continue;
    const tagRow = await prisma.tag.upsert({
      where: { slug: tSlug },
      create: { slug: tSlug, name: tagName },
      update: {},
    });
    await prisma.articleTag
      .create({ data: { articleId: saved.id, tagId: tagRow.id } })
      .catch(() => {});
  }

  // Sync co-authors if provided
  if (data.coAuthors && perms.canAssignAuthor) {
    await prisma.articleCoAuthor.deleteMany({ where: { articleId: saved.id } });
    for (let i = 0; i < data.coAuthors.length; i += 1) {
      const ca = data.coAuthors[i];
      await prisma.articleCoAuthor
        .create({
          data: {
            articleId: saved.id,
            accountId: ca.accountId,
            role: ca.role,
            sortOrder: i + 1,
          },
        })
        .catch(() => {});
    }
  }

  // Save automatic Revision snapshot & cap retention at 25 latest versions per article
  const latestRev = await prisma.articleRevision.aggregate({
    where: { articleId: saved.id },
    _max: { versionNumber: true },
  });
  const nextVersion = (latestRev._max.versionNumber ?? 0) + 1;
  await prisma.articleRevision
    .create({
      data: {
        articleId: saved.id,
        editorId: account.id,
        versionNumber: nextVersion,
        title: saved.title,
        summary: saved.summary,
        blocksJson: saved.blocksJson,
        category: saved.category,
        status: saved.status,
        changeNote: data.changeNote || (existing ? "Pembaruan naskah" : "Naskah awal"),
      },
    })
    .catch(() => {});
  if (nextVersion > 25) {
    void prisma.articleRevision
      .deleteMany({
        where: { articleId: saved.id, versionNumber: { lte: nextVersion - 25 } },
      })
      .catch(() => {});
  }

  // Sync Headline A/B Experiment if variant B provided
  if (data.headlineVariantB && data.headlineVariantB.trim().length >= 8 && nextStatus === "PUBLISHED") {
    await prisma.headlineExperiment
      .upsert({
        where: { articleId: saved.id },
        create: {
          articleId: saved.id,
          variantA: saved.title,
          variantB: data.headlineVariantB.trim(),
          status: "RUNNING",
        },
        update: {
          variantA: saved.title,
          variantB: data.headlineVariantB.trim(),
        },
      })
      .catch(() => {});
  }

  // Sync FTS5 search index
  void syncArticleSearchIndex(saved.id);

  // Trigger optional webhooks/Telegram on newly published article
  if (nextStatus === "PUBLISHED" && existing?.status !== "PUBLISHED") {
    void triggerOptionalPublishWebhooks({
      title: saved.title,
      slug: saved.slug,
      summary: saved.summary,
      category: saved.category,
    });
  }

  const { ipAddress } = await getClientMetadata();
  await recordAuditLog({
    actorId: account.id,
    actorName: account.name,
    action: existing ? "UPDATE_ARTICLE" : "CREATE_ARTICLE",
    entityType: "Article",
    entityId: saved.id,
    summary: `${nextStatus === "PUBLISHED" ? "Menerbitkan" : existing ? "Menyimpan perubahan" : "Membuat"} ${resolvedExpertName ? `kolom pakar (${resolvedExpertName})` : "berita"} "${saved.title.slice(0, 80)}"`,
    ipAddress,
  });

  const categorySlug = slugify(saved.category);
  const pathsToRevalidate = [
    "/",
    `/berita/${saved.slug}`,
    `/live/${saved.slug}`,
    `/og/article/${saved.slug}`,
    "/indeks",
    "/cari",
    "/kolom",
    "/tersimpan",
    "/untuk-anda",
    "/sitemap.xml",
    "/rss.xml",
    "/news-sitemap.xml",
  ];
  if (categorySlug) {
    pathsToRevalidate.push(`/rubrik/${categorySlug}`, `/rubrik/${categorySlug}/rss.xml`);
  }
  if (existing?.category && existing.category !== saved.category) {
    const oldCatSlug = slugify(existing.category);
    if (oldCatSlug) pathsToRevalidate.push(`/rubrik/${oldCatSlug}`);
  }
  for (const tagName of data.tags.slice(0, 6)) {
    const tSlug = slugify(tagName);
    if (tSlug) pathsToRevalidate.push(`/topik/${tSlug}`);
  }
  if (resolvedExpertSlug) pathsToRevalidate.push(`/kolom/${resolvedExpertSlug}`);
  if (existing?.expert?.slug && existing.expert.slug !== resolvedExpertSlug) {
    pathsToRevalidate.push(`/kolom/${existing.expert.slug}`);
  }

  invalidateCacheTags(
    [CACHE_TAGS.ARTICLES, CACHE_TAGS.EXPERTS, CACHE_TAGS.HOMEPAGE, CACHE_TAGS.TAGS, CACHE_TAGS.CATEGORIES],
    pathsToRevalidate,
  );

  // Refetch with updated coAuthors
  const finalRow = await prisma.article.findUnique({
    where: { id: saved.id },
    include: {
      ...ARTICLE_PUBLIC_INCLUDE,
      lockedBy: { select: { name: true } },
    },
  });

  return NextResponse.json(
    {
      ok: true,
      article: serializeArticle(finalRow ?? saved),
    },
    { status: existing ? 200 : 201 },
  );
}
