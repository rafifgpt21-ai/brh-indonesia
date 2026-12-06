import "server-only";

import { getPrisma, hasDatabaseConfig } from "./prisma";
import { serializeArticle } from "./serializers";
import type { Article, BriefingPoint } from "./news-types";
import { formatTimeWib } from "./format";

const AUTHOR_SELECT = {
  id: true,
  name: true,
  desk: true,
  jobTitle: true,
  avatarUrl: true,
  bio: true,
} as const;

export async function getPublishedArticlesServer(): Promise<Article[]> {
  if (!hasDatabaseConfig()) return [];
  try {
    const prisma = getPrisma();
    const rows = await prisma.article.findMany({
      where: { status: "PUBLISHED" },
      include: {
        author: { select: AUTHOR_SELECT },
        reviewedBy: { select: AUTHOR_SELECT },
      },
      orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
    });
    return rows.map(serializeArticle);
  } catch (err) {
    console.error("Failed to fetch published articles:", err);
    return [];
  }
}

export async function getArticleBySlugServer(
  slug: string,
  allowUnpublished = false,
): Promise<{ article: Article | null; related: Article[] }> {
  if (!hasDatabaseConfig()) return { article: null, related: [] };
  try {
    const prisma = getPrisma();
    const row = await prisma.article.findUnique({
      where: { slug },
      include: {
        author: { select: AUTHOR_SELECT },
        reviewedBy: { select: AUTHOR_SELECT },
      },
    });

    if (!row) return { article: null, related: [] };
    if (row.status !== "PUBLISHED" && !allowUnpublished) {
      return { article: null, related: [] };
    }

    const article = serializeArticle(row);

    const relatedRows = await prisma.article.findMany({
      where: {
        status: "PUBLISHED",
        id: { not: row.id },
      },
      include: {
        author: { select: AUTHOR_SELECT },
        reviewedBy: { select: AUTHOR_SELECT },
      },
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

    return { article, related };
  } catch (err) {
    console.error("Failed to fetch article by slug:", err);
    return { article: null, related: [] };
  }
}

export function buildBriefingFromArticles(articles: Article[]): BriefingPoint[] {
  return articles.slice(0, 4).map((art) => ({
    id: `br-${art.id}`,
    time: formatTimeWib(art.publishedAt ?? art.updatedAt),
    text: art.summary.length > 125 ? `${art.summary.slice(0, 122).trim()}...` : art.summary,
    articleSlug: art.slug,
  }));
}
