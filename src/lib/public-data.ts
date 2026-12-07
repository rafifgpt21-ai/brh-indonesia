import "server-only";

import { createClient } from "@libsql/client";
import { getPrisma, hasDatabaseConfig } from "./prisma";
import {
  serializeArticle,
  serializeCategory,
  serializeLiveEntry,
  serializeSpecialSeries,
  serializeTag,
} from "./serializers";
import type {
  Article,
  AuthorSummary,
  BriefingPoint,
  CategoryItem,
  LiveBlogEntryItem,
  SpecialSeriesItem,
  TagItem,
} from "./news-types";
import { formatTimeWib } from "./format";

export const AUTHOR_SELECT = {
  id: true,
  name: true,
  username: true,
  desk: true,
  jobTitle: true,
  avatarUrl: true,
  bio: true,
  ukwLevel: true,
} as const;

export const ARTICLE_PUBLIC_INCLUDE = {
  author: { select: AUTHOR_SELECT },
  reviewedBy: { select: AUTHOR_SELECT },
  categoryRef: { select: { slug: true, name: true } },
  coAuthors: {
    orderBy: { sortOrder: "asc" as const },
    include: { account: { select: AUTHOR_SELECT } },
  },
  corrections: {
    orderBy: { createdAt: "desc" as const },
    include: {
      linkedArticle: { select: { slug: true, title: true } },
      createdBy: { select: { name: true } },
    },
  },
} as const;

/** Publish any SCHEDULED articles whose scheduledAt <= now (opportunistic helper alongside cron) */
export async function promoteDueScheduledArticles(): Promise<void> {
  if (!hasDatabaseConfig()) return;
  try {
    const prisma = getPrisma();
    const now = new Date();
    const due = await prisma.article.findMany({
      where: {
        status: "SCHEDULED",
        deletedAt: null,
        scheduledAt: { lte: now },
      },
      select: { id: true, scheduledAt: true },
      take: 25,
    });
    for (const item of due) {
      await prisma.article.update({
        where: { id: item.id },
        data: {
          status: "PUBLISHED",
          publishedAt: item.scheduledAt ?? now,
        },
      });
    }
    // Auto-archive expired unpublishAt articles
    await prisma.article.updateMany({
      where: {
        status: "PUBLISHED",
        unpublishAt: { lte: now },
      },
      data: {
        status: "ARCHIVED",
        isLead: false,
        isBreaking: false,
      },
    });
  } catch {
    // Non-critical
  }
}

export async function getPublishedArticlesServer(limit = 40): Promise<Article[]> {
  if (!hasDatabaseConfig()) return [];
  try {
    await promoteDueScheduledArticles();
    const prisma = getPrisma();
    const rows = await prisma.article.findMany({
      where: { status: "PUBLISHED", deletedAt: null },
      include: ARTICLE_PUBLIC_INCLUDE,
      orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
      take: limit,
    });
    return rows.map(serializeArticle);
  } catch (err) {
    console.error("Failed to fetch published articles:", err);
    return [];
  }
}

export async function getPaginatedArticlesServer(params: {
  page?: number;
  pageSize?: number;
  category?: string;
  categorySlug?: string;
  format?: string;
  authorUsername?: string;
  tagSlug?: string;
  dateFrom?: string;
  dateTo?: string;
  q?: string;
}): Promise<{ articles: Article[]; total: number; page: number; totalPages: number }> {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(48, Math.max(1, params.pageSize ?? 12));
  if (!hasDatabaseConfig()) return { articles: [], total: 0, page, totalPages: 1 };

  try {
    await promoteDueScheduledArticles();
    const prisma = getPrisma();
    const where: Record<string, unknown> = {
      status: "PUBLISHED",
      deletedAt: null,
    };

    if (params.category) {
      where.category = params.category;
    }
    if (params.categorySlug) {
      const cat = await prisma.category.findUnique({
        where: { slug: params.categorySlug },
        include: { children: { select: { id: true, name: true } } },
      });
      if (cat) {
        const names = [cat.name, ...cat.children.map((c) => c.name)];
        const ids = [cat.id, ...cat.children.map((c) => c.id)];
        where.OR = [{ categoryId: { in: ids } }, { category: { in: names } }];
      } else {
        return { articles: [], total: 0, page, totalPages: 1 };
      }
    }
    if (params.format && ["STANDARD", "BRIEF", "DEEP_DIVE", "OPINION", "ANALYSIS", "SPONSORED"].includes(params.format)) {
      where.format = params.format;
    }
    if (params.authorUsername) {
      where.author = { username: params.authorUsername };
    }
    if (params.tagSlug) {
      where.articleTags = { some: { tag: { slug: params.tagSlug } } };
    }
    if (params.dateFrom || params.dateTo) {
      const pubFilter: Record<string, Date> = {};
      if (params.dateFrom) {
        const d = new Date(`${params.dateFrom}T00:00:00+07:00`);
        if (!Number.isNaN(d.getTime())) pubFilter.gte = d;
      }
      if (params.dateTo) {
        const d = new Date(`${params.dateTo}T23:59:59+07:00`);
        if (!Number.isNaN(d.getTime())) pubFilter.lte = d;
      }
      if (Object.keys(pubFilter).length > 0) where.publishedAt = pubFilter;
    }

    // Try SQLite FTS5 when searching with `q`
    const query = params.q?.trim();
    if (query) {
      const ftsIds = await searchArticleIdsViaFts(query);
      if (ftsIds !== null) {
        if (ftsIds.length === 0) {
          // Fallback LIKE check in case FTS wasn't updated yet
          where.AND = [
            {
              OR: [
                { title: { contains: query } },
                { summary: { contains: query } },
                { content: { contains: query } },
                { location: { contains: query } },
                { tagsJson: { contains: query } },
              ],
            },
          ];
        } else {
          where.id = { in: ftsIds };
        }
      } else {
        where.AND = [
          {
            OR: [
              { title: { contains: query } },
              { summary: { contains: query } },
              { content: { contains: query } },
              { location: { contains: query } },
              { tagsJson: { contains: query } },
            ],
          },
        ];
      }
    }

    const [total, rows] = await Promise.all([
      prisma.article.count({ where }),
      prisma.article.findMany({
        where,
        include: ARTICLE_PUBLIC_INCLUDE,
        orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      articles: rows.map(serializeArticle),
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  } catch (err) {
    console.error("Failed paginated articles fetch:", err);
    return { articles: [], total: 0, page, totalPages: 1 };
  }
}

async function searchArticleIdsViaFts(rawQuery: string): Promise<string[] | null> {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;
  if (!url || !authToken) return null;
  const terms = rawQuery
    .replace(/["'()*^{}[\]:]/g, " ")
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .slice(0, 6);
  if (terms.length === 0) return null;
  const matchExpr = terms.map((t) => `"${t}"*`).join(" ");
  try {
    const client = createClient({ url, authToken });
    const res = await client.execute({
      sql: `SELECT "articleId" FROM "ArticleFts" WHERE "ArticleFts" MATCH ? ORDER BY rank LIMIT 200`,
      args: [matchExpr],
    });
    return res.rows.map((r) => String(r.articleId));
  } catch {
    return null;
  }
}

export async function syncArticleSearchIndex(articleId: string): Promise<void> {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;
  if (!url || !authToken) return;
  try {
    const prisma = getPrisma();
    const row = await prisma.article.findUnique({
      where: { id: articleId },
      include: { author: { select: { name: true } } },
    });
    const client = createClient({ url, authToken });
    await client.execute({ sql: `DELETE FROM "ArticleFts" WHERE "articleId" = ?`, args: [articleId] });
    if (!row || row.status !== "PUBLISHED" || row.deletedAt) return;
    let tagsText = "";
    try {
      const parsed = JSON.parse(row.tagsJson || "[]");
      if (Array.isArray(parsed)) tagsText = parsed.join(" ");
    } catch {}
    await client.execute({
      sql: `INSERT INTO "ArticleFts" ("articleId", "title", "summary", "content", "category", "tags", "location", "authorName") VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        row.id,
        row.title,
        row.summary,
        row.content,
        row.category,
        tagsText,
        row.location,
        row.author?.name ?? "",
      ],
    });
  } catch {
    // Non-critical if FTS5 unavailable
  }
}

export async function getArticleBySlugServer(
  slug: string,
  allowUnpublished = false,
): Promise<{
  article: Article | null;
  related: Article[];
  liveEntries: LiveBlogEntryItem[];
  reactions: Record<string, number>;
}> {
  if (!hasDatabaseConfig()) {
    return { article: null, related: [], liveEntries: [], reactions: {} };
  }
  try {
    await promoteDueScheduledArticles();
    const prisma = getPrisma();
    const row = await prisma.article.findUnique({
      where: { slug },
      include: {
        ...ARTICLE_PUBLIC_INCLUDE,
        reactions: true,
        liveEntries: {
          where: allowUnpublished ? {} : { status: "PUBLISHED" },
          orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
          include: { author: { select: AUTHOR_SELECT } },
        },
      },
    });

    if (!row || row.deletedAt) {
      return { article: null, related: [], liveEntries: [], reactions: {} };
    }
    if (row.status !== "PUBLISHED" && row.status !== "RETRACTED" && !allowUnpublished) {
      return { article: null, related: [], liveEntries: [], reactions: {} };
    }

    const article = serializeArticle(row);

    const relatedRows = await prisma.article.findMany({
      where: {
        status: "PUBLISHED",
        deletedAt: null,
        id: { not: row.id },
      },
      include: ARTICLE_PUBLIC_INCLUDE,
      orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
      take: 12,
    });

    const related = relatedRows
      .map(serializeArticle)
      .sort((a, b) => {
        const sameA = a.category === article.category ? 1 : 0;
        const sameB = b.category === article.category ? 1 : 0;
        if (sameA !== sameB) return sameB - sameA;
        return (
          new Date(b.publishedAt ?? b.updatedAt).getTime() -
          new Date(a.publishedAt ?? a.updatedAt).getTime()
        );
      })
      .slice(0, 3);

    const reactions: Record<string, number> = {
      INFORMATIVE: 0,
      IMPORTANT: 0,
      INSPIRING: 0,
    };
    for (const r of row.reactions) {
      reactions[r.reactionType] = r.count;
    }

    return {
      article,
      related,
      liveEntries: row.liveEntries.map(serializeLiveEntry),
      reactions,
    };
  } catch (err) {
    console.error("Failed to fetch article by slug:", err);
    return { article: null, related: [], liveEntries: [], reactions: {} };
  }
}

export async function getCategoryBySlugServer(slug: string): Promise<{
  category: CategoryItem | null;
  children: CategoryItem[];
  parent: CategoryItem | null;
}> {
  if (!hasDatabaseConfig()) return { category: null, children: [], parent: null };
  try {
    const prisma = getPrisma();
    const row = await prisma.category.findUnique({
      where: { slug },
      include: {
        leadEditor: { select: { name: true } },
        _count: { select: { articles: true } },
        parent: { include: { leadEditor: { select: { name: true } } } },
        children: {
          where: { active: true },
          orderBy: { sortOrder: "asc" },
          include: { leadEditor: { select: { name: true } }, _count: { select: { articles: true } } },
        },
      },
    });
    if (!row || !row.active) return { category: null, children: [], parent: null };
    return {
      category: serializeCategory(row),
      children: row.children.map(serializeCategory),
      parent: row.parent ? serializeCategory(row.parent) : null,
    };
  } catch {
    return { category: null, children: [], parent: null };
  }
}

export async function getTagBySlugServer(slug: string): Promise<TagItem | null> {
  if (!hasDatabaseConfig()) return null;
  try {
    const prisma = getPrisma();
    const row = await prisma.tag.findUnique({
      where: { slug },
      include: { _count: { select: { articles: true } } },
    });
    return row ? serializeTag(row) : null;
  } catch {
    return null;
  }
}

export async function getSpecialSeriesBySlugServer(slug: string): Promise<SpecialSeriesItem | null> {
  if (!hasDatabaseConfig()) return null;
  try {
    const prisma = getPrisma();
    const row = await prisma.specialSeries.findUnique({
      where: { slug },
      include: {
        _count: { select: { articles: true } },
        articles: {
          orderBy: { sortOrder: "asc" },
          include: {
            article: { include: ARTICLE_PUBLIC_INCLUDE },
          },
        },
      },
    });
    if (!row || !row.active) return null;
    const filtered = {
      ...row,
      articles: row.articles.filter((a) => a.article.status === "PUBLISHED" && !a.article.deletedAt),
    };
    return serializeSpecialSeries(filtered);
  } catch {
    return null;
  }
}

export async function getAuthorByUsernameServer(username: string): Promise<
  (AuthorSummary & { role: string; ukwNumber?: string | null; articleCount: number }) | null
> {
  if (!hasDatabaseConfig()) return null;
  try {
    const prisma = getPrisma();
    const row = await prisma.editorAccount.findUnique({
      where: { username },
      include: {
        _count: { select: { authoredArticles: { where: { status: "PUBLISHED", deletedAt: null } } } },
      },
    });
    if (!row || !row.active) return null;
    return {
      id: row.id,
      name: row.name,
      username: row.username,
      desk: row.desk,
      jobTitle: row.jobTitle,
      avatarUrl: row.avatarUrl,
      bio: row.bio,
      role: row.role,
      ukwLevel: row.ukwLevel,
      ukwNumber: row.ukwNumber,
      articleCount: row._count.authoredArticles,
    };
  } catch {
    return null;
  }
}

export async function getMastheadTeamServer(): Promise<
  Array<{
    id: string;
    name: string;
    username: string;
    role: string;
    desk: string;
    jobTitle: string;
    avatarUrl: string | null;
    bio: string | null;
    ukwLevel: string | null;
    ukwNumber: string | null;
  }>
> {
  if (!hasDatabaseConfig()) return [];
  try {
    const prisma = getPrisma();
    return prisma.editorAccount.findMany({
      where: { active: true, showInMasthead: true },
      orderBy: [{ mastheadOrder: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        name: true,
        username: true,
        role: true,
        desk: true,
        jobTitle: true,
        avatarUrl: true,
        bio: true,
        ukwLevel: true,
        ukwNumber: true,
      },
    });
  } catch {
    return [];
  }
}

export function buildBriefingFromArticles(articles: Article[], limit = 4): BriefingPoint[] {
  return articles.slice(0, limit).map((art) => ({
    id: `br-${art.id}`,
    time: formatTimeWib(art.publishedAt ?? art.updatedAt),
    text: art.summary.length > 125 ? `${art.summary.slice(0, 122).trim()}...` : art.summary,
    articleSlug: art.slug,
  }));
}
