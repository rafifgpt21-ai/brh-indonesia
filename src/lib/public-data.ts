import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";
import { CACHE_TAGS } from "./cache-tags";
import { getLibsqlClient, getPrisma, hasDatabaseConfig } from "./prisma";
import { getCategoriesServer } from "./site-config";
import {
  serializeArticle,
  serializeExpertColumnist,
  serializeLiveEntry,
  serializeSpecialSeries,
  serializeTag,
} from "./serializers";
import type {
  Article,
  AuthorSummary,
  BriefingPoint,
  CategoryItem,
  ExpertColumnistItem,
  LiveBlogEntryItem,
  SpecialSeriesItem,
  TagItem,
} from "./news-types";
import { formatTimeWib } from "./format";

export const EXPERT_PUBLIC_SELECT = {
  id: true,
  slug: true,
  name: true,
  title: true,
  organization: true,
  expertise: true,
  avatarUrl: true,
  bio: true,
  clearanceMode: true,
  active: true,
} as const;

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

const CARD_AUTHOR_SELECT = {
  id: true,
  name: true,
  username: true,
  desk: true,
  jobTitle: true,
  avatarUrl: true,
  bio: true,
  ukwLevel: true,
} as const;

/** Lightweight select for homepage, rubric, index, search, and related cards (omits content/blocksJson/deep relations) */
export const ARTICLE_CARD_SELECT = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  category: true,
  categoryId: true,
  format: true,
  status: true,
  isLead: true,
  isBreaking: true,
  coverImage: true,
  coverCaption: true,
  coverCredit: true,
  coverFocalX: true,
  coverFocalY: true,
  tagsJson: true,
  location: true,
  readMinutes: true,
  views: true,
  authorId: true,
  expertId: true,
  publishedAt: true,
  isLiveBlog: true,
  liveBlogStatus: true,
  isSponsored: true,
  sponsorName: true,
  accessLevel: true,
  allowComments: true,
  createdAt: true,
  updatedAt: true,
  author: { select: CARD_AUTHOR_SELECT },
  expert: { select: EXPERT_PUBLIC_SELECT },
  categoryRef: { select: { slug: true, name: true } },
} as const;

/**
 * Lightweight select for Ruang Redaksi list/dashboard/builder views.
 * Omits heavy `content` and `blocksJson` columns (cutting initial DB/SSR payload by ~80-95%).
 * Full body is fetched lazily on demand when opening Preview Drawer or Composer.
 */
export const STUDIO_ARTICLE_LIST_SELECT = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  category: true,
  categoryId: true,
  format: true,
  status: true,
  isLead: true,
  isBreaking: true,
  coverImage: true,
  coverCaption: true,
  coverCredit: true,
  coverFocalX: true,
  coverFocalY: true,
  tagsJson: true,
  location: true,
  readMinutes: true,
  views: true,
  authorId: true,
  expertId: true,
  reviewedById: true,
  publishedAt: true,
  scheduledAt: true,
  unpublishAt: true,
  deletedAt: true,
  isLiveBlog: true,
  liveBlogStatus: true,
  keyTakeawaysJson: true,
  audioUrl: true,
  audioDurationSec: true,
  aiDisclosure: true,
  seoTitle: true,
  seoDescription: true,
  ogImage: true,
  canonicalUrl: true,
  noIndex: true,
  headlineVariantB: true,
  isSponsored: true,
  sponsorName: true,
  sponsorUrl: true,
  accessLevel: true,
  lockedById: true,
  lockedAt: true,
  allowComments: true,
  retractionReason: true,
  createdAt: true,
  updatedAt: true,
  author: { select: AUTHOR_SELECT },
  expert: { select: EXPERT_PUBLIC_SELECT },
  reviewedBy: { select: AUTHOR_SELECT },
  categoryRef: { select: { slug: true, name: true } },
  lockedBy: { select: { name: true } },
  corrections: {
    orderBy: { createdAt: "desc" as const },
    include: {
      createdBy: { select: { name: true } },
      linkedArticle: { select: { slug: true, title: true } },
    },
  },
} as const;

export const ARTICLE_PUBLIC_INCLUDE = {
  author: { select: AUTHOR_SELECT },
  expert: { select: EXPERT_PUBLIC_SELECT },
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

let lastPromoteCheckAt = 0;
const PROMOTE_COOLDOWN_MS = 300_000;

/** Publish any SCHEDULED articles whose scheduledAt <= now (indexed split checks to avoid SQLite OR full-table scans) */
export async function promoteDueScheduledArticles(force = false): Promise<void> {
  if (!hasDatabaseConfig()) return;
  const nowMs = Date.now();
  if (!force && nowMs - lastPromoteCheckAt < PROMOTE_COOLDOWN_MS) return;
  lastPromoteCheckAt = nowMs;

  try {
    const now = new Date(nowMs);
    const nowIso = now.toISOString().replace("Z", "+00:00");
    const libsql = getLibsqlClient();

    let hasDueScheduled = false;
    let hasDueUnpublish = false;

    if (libsql) {
      // Single HTTP round-trip for both indexed point-checks (bypasses Prisma adapter Mutex)
      const [schedRes, unpubRes] = await libsql.batch(
        [
          {
            sql: `SELECT "id" FROM "Article" WHERE "status" = 'SCHEDULED' AND "deletedAt" IS NULL AND "scheduledAt" <= ? LIMIT 1`,
            args: [nowIso],
          },
          {
            sql: `SELECT "id" FROM "Article" WHERE "status" = 'PUBLISHED' AND "unpublishAt" <= ? LIMIT 1`,
            args: [nowIso],
          },
        ],
        "read",
      );
      hasDueScheduled = schedRes.rows.length > 0;
      hasDueUnpublish = unpubRes.rows.length > 0;
    } else {
      const prisma = getPrisma();
      const [dueSched, dueUnpub] = await Promise.all([
        prisma.article.findFirst({
          where: { status: "SCHEDULED", deletedAt: null, scheduledAt: { lte: now } },
          select: { id: true },
        }),
        prisma.article.findFirst({
          where: { status: "PUBLISHED", unpublishAt: { lte: now } },
          select: { id: true },
        }),
      ]);
      hasDueScheduled = Boolean(dueSched);
      hasDueUnpublish = Boolean(dueUnpub);
    }

    if (!hasDueScheduled && !hasDueUnpublish) return;

    const prisma = getPrisma();
    if (hasDueScheduled) {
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
    }

    if (hasDueUnpublish) {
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
    }
  } catch {
    // Non-critical
  }
}

const CANONICAL_RECENT_LIMIT = 40;

const loadTopPublishedArticlesCached = unstable_cache(
  async (): Promise<Article[]> => {
    if (!hasDatabaseConfig()) return [];
    try {
      await promoteDueScheduledArticles(false);
      const prisma = getPrisma();
      const rows = await prisma.article.findMany({
        where: { status: "PUBLISHED", deletedAt: null },
        select: ARTICLE_CARD_SELECT,
        orderBy: { publishedAt: "desc" },
        take: CANONICAL_RECENT_LIMIT,
      });
      return rows.map(serializeArticle);
    } catch (err) {
      console.error("Failed to fetch published articles:", err);
      return [];
    }
  },
  ["published-articles-cards-top40"],
  { revalidate: 3600, tags: [CACHE_TAGS.ARTICLES] },
);

const loadPublishedArticlesExtendedCached = unstable_cache(
  async (limit: number): Promise<Article[]> => {
    if (!hasDatabaseConfig()) return [];
    try {
      await promoteDueScheduledArticles(false);
      const prisma = getPrisma();
      const rows = await prisma.article.findMany({
        where: { status: "PUBLISHED", deletedAt: null },
        select: ARTICLE_CARD_SELECT,
        orderBy: { publishedAt: "desc" },
        take: limit,
      });
      return rows.map(serializeArticle);
    } catch (err) {
      console.error("Failed to fetch published articles:", err);
      return [];
    }
  },
  ["published-articles-cards-ext"],
  { revalidate: 3600, tags: [CACHE_TAGS.ARTICLES] },
);

/**
 * Shares one canonical 40-item cache across Homepage (36), Related (20), Tersimpan (24), and Untuk Anda (30)
 * so visiting any one warms the cache for all of them with ZERO extra DB queries.
 */
export const getPublishedArticlesServer = cache(async (limit = 40): Promise<Article[]> => {
  if (limit <= CANONICAL_RECENT_LIMIT) {
    const top = await loadTopPublishedArticlesCached();
    return limit >= top.length ? top : top.slice(0, limit);
  }
  return loadPublishedArticlesExtendedCached(limit);
});

async function queryPaginatedArticles(params: {
  page: number;
  pageSize: number;
  category?: string;
  categorySlug?: string;
  format?: string;
  authorUsername?: string;
  expertSlug?: string;
  onlyExpertColumns?: boolean;
  tagSlug?: string;
  dateFrom?: string;
  dateTo?: string;
  q?: string;
}): Promise<{ articles: Article[]; total: number; page: number; totalPages: number }> {
  const { page, pageSize } = params;
  if (!hasDatabaseConfig()) return { articles: [], total: 0, page, totalPages: 1 };

  try {
    const prisma = getPrisma();
    const where: Record<string, unknown> = {
      status: "PUBLISHED",
      deletedAt: null,
    };

    if (params.category) {
      where.category = params.category;
    }
    if (params.categorySlug) {
      const allCats = await getCategoriesServer(true);
      const matched = allCats.find((c) => c.slug === params.categorySlug);
      if (matched) {
        const kids = allCats.filter((c) => c.parentId === matched.id);
        const names = [matched.name, ...kids.map((c) => c.name)];
        const ids = [matched.id, ...kids.map((c) => c.id)];
        where.OR = [{ categoryId: { in: ids } }, { category: { in: names } }];
      } else {
        return { articles: [], total: 0, page, totalPages: 1 };
      }
    }
    if (
      params.format &&
      ["STANDARD", "BRIEF", "DEEP_DIVE", "OPINION", "ANALYSIS", "SPONSORED"].includes(params.format)
    ) {
      where.format = params.format;
    }
    if (params.authorUsername) {
      where.author = { username: params.authorUsername };
      where.expertId = null;
    }
    if (params.expertSlug) {
      where.expert = { slug: params.expertSlug, active: true };
    } else if (params.onlyExpertColumns) {
      where.expertId = { not: null };
      where.expert = { active: true };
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

    // Try SQLite FTS5 when searching with `q` (never full-scan heavy `content` column with LIKE)
    const query = params.q?.trim();
    if (query) {
      const ftsIds = await searchArticleIdsViaFts(query);
      if (ftsIds !== null && ftsIds.length > 0) {
        where.id = { in: ftsIds };
      } else {
        where.AND = [
          {
            OR: [
              { title: { contains: query } },
              { summary: { contains: query } },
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
        select: ARTICLE_CARD_SELECT,
        orderBy: { publishedAt: "desc" },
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

const loadPaginatedArticlesCached = unstable_cache(
  async (
    page: number,
    pageSize: number,
    category: string,
    categorySlug: string,
    format: string,
    authorUsername: string,
    expertSlug: string,
    onlyExpertColumns: boolean,
    tagSlug: string,
    dateFrom: string,
    dateTo: string,
  ) => {
    return queryPaginatedArticles({
      page,
      pageSize,
      category: category || undefined,
      categorySlug: categorySlug || undefined,
      format: format || undefined,
      authorUsername: authorUsername || undefined,
      expertSlug: expertSlug || undefined,
      onlyExpertColumns: onlyExpertColumns || undefined,
      tagSlug: tagSlug || undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
    });
  },
  ["paginated-articles-cards"],
  { revalidate: 3600, tags: [CACHE_TAGS.ARTICLES, CACHE_TAGS.EXPERTS, CACHE_TAGS.CATEGORIES, CACHE_TAGS.TAGS] },
);

const loadSearchArticlesCached = unstable_cache(
  async (
    qNormalized: string,
    page: number,
    pageSize: number,
    categorySlug: string,
    format: string,
    dateFrom: string,
    dateTo: string,
  ) => {
    return queryPaginatedArticles({
      q: qNormalized,
      page,
      pageSize,
      categorySlug: categorySlug || undefined,
      format: format || undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
    });
  },
  ["search-articles-cards"],
  { revalidate: 900, tags: [CACHE_TAGS.ARTICLES] },
);

export async function getPaginatedArticlesServer(params: {
  page?: number;
  pageSize?: number;
  category?: string;
  categorySlug?: string;
  format?: string;
  authorUsername?: string;
  expertSlug?: string;
  onlyExpertColumns?: boolean;
  tagSlug?: string;
  dateFrom?: string;
  dateTo?: string;
  q?: string;
}): Promise<{ articles: Article[]; total: number; page: number; totalPages: number }> {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(48, Math.max(1, params.pageSize ?? 12));
  const q = params.q?.trim();

  if (q) {
    return loadSearchArticlesCached(
      q.toLowerCase().slice(0, 120),
      page,
      pageSize,
      params.categorySlug ?? "",
      params.format ?? "",
      params.dateFrom ?? "",
      params.dateTo ?? "",
    );
  }

  return loadPaginatedArticlesCached(
    page,
    pageSize,
    params.category ?? "",
    params.categorySlug ?? "",
    params.format ?? "",
    params.authorUsername ?? "",
    params.expertSlug ?? "",
    Boolean(params.onlyExpertColumns),
    params.tagSlug ?? "",
    params.dateFrom ?? "",
    params.dateTo ?? "",
  );
}

function getFtsLibsqlClient() {
  return getLibsqlClient();
}

async function searchArticleIdsViaFts(rawQuery: string): Promise<string[] | null> {
  const client = getFtsLibsqlClient();
  if (!client) return null;
  const terms = rawQuery
    .replace(/["'()*^{}[\]:]/g, " ")
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .slice(0, 6);
  if (terms.length === 0) return null;
  const matchExpr = terms.map((t) => `"${t}"*`).join(" ");
  try {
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
  const client = getFtsLibsqlClient();
  if (!client) return;
  try {
    const prisma = getPrisma();
    const row = await prisma.article.findUnique({
      where: { id: articleId },
      include: {
        author: { select: { name: true } },
        expert: { select: { name: true } },
      },
    });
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
        row.expert?.name ?? row.author?.name ?? "",
      ],
    });
  } catch {
    // Non-critical if FTS5 unavailable
  }
}

async function queryArticleBySlug(
  slug: string,
  allowUnpublished: boolean,
): Promise<{
  article: Article | null;
  related: Article[];
  liveEntries: LiveBlogEntryItem[];
  reactions: Record<string, number>;
  commentCount: number;
}> {
  if (!hasDatabaseConfig()) {
    return { article: null, related: [], liveEntries: [], reactions: {}, commentCount: 0 };
  }
  try {
    const prisma = getPrisma();
    // Fetch full article + coAuthors + corrections + reactions + approved comment count in ONE DB round-trip
    const [row, recentPublished] = await Promise.all([
      prisma.article.findUnique({
        where: { slug },
        include: {
          ...ARTICLE_PUBLIC_INCLUDE,
          reactions: true,
          _count: {
            select: {
              comments: { where: { status: "APPROVED" } },
            },
          },
        },
      }),
      getPublishedArticlesServer(20),
    ]);

    if (!row || row.deletedAt) {
      return { article: null, related: [], liveEntries: [], reactions: {}, commentCount: 0 };
    }
    if (row.status !== "PUBLISHED" && row.status !== "RETRACTED" && !allowUnpublished) {
      return { article: null, related: [], liveEntries: [], reactions: {}, commentCount: 0 };
    }

    // Only query liveEntries when the article is actually a Live Blog (zero extra round-trip for 99% of articles!)
    const liveEntryRows = row.isLiveBlog
      ? await prisma.liveBlogEntry.findMany({
          where: allowUnpublished ? { articleId: row.id } : { articleId: row.id, status: "PUBLISHED" },
          orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
          include: { author: { select: AUTHOR_SELECT } },
        })
      : [];

    const article = serializeArticle(row);

    // Hydrate up-to-date headlines for embedded "Baca Juga" (related) blocks in one lightweight query
    const relatedBlockSlugs = Array.from(
      new Set(
        article.blocks.flatMap((b) =>
          b.type === "related" && Array.isArray(b.relatedSlugs) ? b.relatedSlugs : [],
        ),
      ),
    );
    if (relatedBlockSlugs.length > 0) {
      const linkedRows = await prisma.article.findMany({
        where: { slug: { in: relatedBlockSlugs }, deletedAt: null },
        select: {
          slug: true,
          title: true,
          category: true,
          coverImage: true,
          publishedAt: true,
        },
      });
      if (linkedRows.length > 0) {
        const linkedMap = new Map(
          linkedRows.map((r) => [
            r.slug,
            {
              slug: r.slug,
              title: r.title,
              category: r.category,
              coverImage: r.coverImage ?? undefined,
              publishedAt: r.publishedAt ? r.publishedAt.toISOString() : null,
            },
          ]),
        );
        article.blocks = article.blocks.map((b) => {
          if (b.type !== "related" || !b.relatedSlugs?.length) return b;
          const storedMap = new Map((b.relatedItems ?? []).map((item) => [item.slug, item]));
          const hydratedItems = b.relatedSlugs
            .map((s) => linkedMap.get(s) ?? storedMap.get(s))
            .filter((item): item is NonNullable<typeof item> => Boolean(item));
          return { ...b, relatedItems: hydratedItems };
        });
      }
    }

    const related = recentPublished
      .filter((a) => a.id !== row.id)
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
      liveEntries: liveEntryRows.map(serializeLiveEntry),
      reactions,
      commentCount: row._count.comments,
    };
  } catch (err) {
    console.error("Failed to fetch article by slug:", err);
    return { article: null, related: [], liveEntries: [], reactions: {}, commentCount: 0 };
  }
}

const loadPublicArticleBySlugCached = unstable_cache(
  async (slug: string) => queryArticleBySlug(slug, false),
  ["public-article-by-slug"],
  { revalidate: 86400, tags: [CACHE_TAGS.ARTICLES, CACHE_TAGS.COMMENTS] },
);

export const getArticleBySlugServer = cache(
  async (
    slug: string,
    allowUnpublished = false,
  ): Promise<{
    article: Article | null;
    related: Article[];
    liveEntries: LiveBlogEntryItem[];
    reactions: Record<string, number>;
    commentCount: number;
  }> => {
    if (allowUnpublished) {
      return queryArticleBySlug(slug, true);
    }
    return loadPublicArticleBySlugCached(slug);
  },
);

export const getCategoryBySlugServer = cache(
  async (
    slug: string,
  ): Promise<{
    category: CategoryItem | null;
    children: CategoryItem[];
    parent: CategoryItem | null;
  }> => {
    const allCats = await getCategoriesServer(true);
    const category = allCats.find((c) => c.slug === slug) ?? null;
    if (!category) return { category: null, children: [], parent: null };
    const children = allCats.filter((c) => c.parentId === category.id);
    const parent = category.parentId ? allCats.find((c) => c.id === category.parentId) ?? null : null;
    return { category, children, parent };
  },
);

const loadTagBySlugCached = unstable_cache(
  async (slug: string): Promise<TagItem | null> => {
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
  },
  ["tag-by-slug"],
  { revalidate: 3600, tags: [CACHE_TAGS.TAGS] },
);

export const getTagBySlugServer = cache(async (slug: string): Promise<TagItem | null> => {
  return loadTagBySlugCached(slug);
});

const loadSpecialSeriesBySlugCached = unstable_cache(
  async (slug: string): Promise<SpecialSeriesItem | null> => {
    if (!hasDatabaseConfig()) return null;
    try {
      const prisma = getPrisma();
      const row = await prisma.specialSeries.findUnique({
        where: { slug },
        include: {
          _count: { select: { articles: true } },
          articles: {
            where: { article: { status: "PUBLISHED", deletedAt: null } },
            orderBy: { sortOrder: "asc" },
            include: {
              article: { select: ARTICLE_CARD_SELECT },
            },
          },
        },
      });
      if (!row || !row.active) return null;
      return serializeSpecialSeries(row);
    } catch {
      return null;
    }
  },
  ["special-series-by-slug"],
  { revalidate: 3600, tags: [CACHE_TAGS.SERIES, CACHE_TAGS.ARTICLES] },
);

export const getSpecialSeriesBySlugServer = cache(async (slug: string): Promise<SpecialSeriesItem | null> => {
  return loadSpecialSeriesBySlugCached(slug);
});

const loadAuthorByUsernameCached = unstable_cache(
  async (
    username: string,
  ): Promise<(AuthorSummary & { role: string; ukwNumber?: string | null; articleCount: number }) | null> => {
    if (!hasDatabaseConfig()) return null;
    try {
      const prisma = getPrisma();
      const row = await prisma.editorAccount.findUnique({
        where: { username },
        include: {
          _count: {
            select: {
              authoredArticles: {
                where: { status: "PUBLISHED", deletedAt: null, expertId: null },
              },
            },
          },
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
  },
  ["author-by-username"],
  { revalidate: 3600, tags: [CACHE_TAGS.ARTICLES, CACHE_TAGS.SETTINGS] },
);

export const getAuthorByUsernameServer = cache(async (username: string) => {
  return loadAuthorByUsernameCached(username);
});

const loadMastheadTeamCached = unstable_cache(
  async (): Promise<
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
  > => {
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
  },
  ["masthead-team"],
  { revalidate: 86400, tags: [CACHE_TAGS.SETTINGS] },
);

export const getMastheadTeamServer = cache(async () => {
  return loadMastheadTeamCached();
});

export function buildBriefingFromArticles(articles: Article[], limit = 4): BriefingPoint[] {
  return articles.slice(0, limit).map((art) => ({
    id: `br-${art.id}`,
    time: formatTimeWib(art.publishedAt ?? art.updatedAt),
    text: art.summary.length > 125 ? `${art.summary.slice(0, 122).trim()}...` : art.summary,
    articleSlug: art.slug,
  }));
}

const loadPublishedExpertColumnsCached = unstable_cache(
  async (limit: number): Promise<Article[]> => {
    if (!hasDatabaseConfig()) return [];
    try {
      const prisma = getPrisma();
      const rows = await prisma.article.findMany({
        where: {
          status: "PUBLISHED",
          deletedAt: null,
          expertId: { not: null },
          expert: { active: true },
        },
        select: ARTICLE_CARD_SELECT,
        orderBy: { publishedAt: "desc" },
        take: limit,
      });
      return rows.map(serializeArticle);
    } catch (err) {
      console.error("Failed to fetch published expert columns:", err);
      return [];
    }
  },
  ["published-expert-columns"],
  { revalidate: 3600, tags: [CACHE_TAGS.ARTICLES, CACHE_TAGS.EXPERTS] },
);

export const getPublishedExpertColumnsServer = cache(async (limit = 6): Promise<Article[]> => {
  return loadPublishedExpertColumnsCached(limit);
});

const loadActiveExpertsCached = unstable_cache(
  async (): Promise<ExpertColumnistItem[]> => {
    if (!hasDatabaseConfig()) return [];
    try {
      const prisma = getPrisma();
      const rows = await prisma.expertColumnist.findMany({
        where: { active: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        include: {
          _count: {
            select: {
              articles: { where: { status: "PUBLISHED", deletedAt: null } },
            },
          },
        },
      });
      return rows.map((row) => ({
        ...serializeExpertColumnist(row),
        clearedEditorIds: [],
        clearedEditors: undefined,
      }));
    } catch {
      return [];
    }
  },
  ["active-experts-public"],
  { revalidate: 3600, tags: [CACHE_TAGS.EXPERTS, CACHE_TAGS.ARTICLES] },
);

export const getActiveExpertsServer = cache(async (): Promise<ExpertColumnistItem[]> => {
  return loadActiveExpertsCached();
});

const loadExpertBySlugCached = unstable_cache(
  async (slug: string): Promise<ExpertColumnistItem | null> => {
    if (!hasDatabaseConfig()) return null;
    try {
      const prisma = getPrisma();
      const row = await prisma.expertColumnist.findUnique({
        where: { slug },
        include: {
          _count: {
            select: {
              articles: { where: { status: "PUBLISHED", deletedAt: null } },
            },
          },
        },
      });
      if (!row || !row.active) return null;
      return {
        ...serializeExpertColumnist(row),
        clearedEditorIds: [],
        clearedEditors: undefined,
      };
    } catch {
      return null;
    }
  },
  ["expert-by-slug"],
  { revalidate: 3600, tags: [CACHE_TAGS.EXPERTS, CACHE_TAGS.ARTICLES] },
);

export const getExpertBySlugServer = cache(async (slug: string): Promise<ExpertColumnistItem | null> => {
  return loadExpertBySlugCached(slug);
});
