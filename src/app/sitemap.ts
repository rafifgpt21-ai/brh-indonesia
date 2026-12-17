import type { MetadataRoute } from "next";
import { unstable_cache } from "next/cache";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { getSiteSettingsServer } from "@/lib/site-config";
import { resolveSiteBaseUrl } from "@/lib/site-url";

export const revalidate = 3600;

const loadSitemapEntriesCached = unstable_cache(
  async (baseUrl: string): Promise<MetadataRoute.Sitemap> => {
    const nowIso = new Date().toISOString();
    const entries: MetadataRoute.Sitemap = [
      { url: `${baseUrl}/`, lastModified: nowIso, changeFrequency: "hourly", priority: 1 },
      { url: `${baseUrl}/kolom`, lastModified: nowIso, changeFrequency: "daily", priority: 0.85 },
      { url: `${baseUrl}/indeks`, lastModified: nowIso, changeFrequency: "hourly", priority: 0.8 },
      { url: `${baseUrl}/redaksi-kami`, lastModified: nowIso, changeFrequency: "monthly", priority: 0.6 },
      { url: `${baseUrl}/hak-jawab`, lastModified: nowIso, changeFrequency: "monthly", priority: 0.5 },
      { url: `${baseUrl}/kirim-laporan`, lastModified: nowIso, changeFrequency: "monthly", priority: 0.5 },
      { url: `${baseUrl}/buletin`, lastModified: nowIso, changeFrequency: "weekly", priority: 0.6 },
    ];

    if (!hasDatabaseConfig()) return entries;

    try {
      const prisma = getPrisma();
      const [articles, categories, tags, series, pages, authors, experts] = await Promise.all([
        prisma.article.findMany({
          where: { status: "PUBLISHED", deletedAt: null, noIndex: false },
          select: { slug: true, updatedAt: true, isLiveBlog: true },
          orderBy: { publishedAt: "desc" },
          take: 1000,
        }),
        prisma.category.findMany({ where: { active: true }, select: { slug: true, updatedAt: true } }),
        prisma.tag.findMany({ select: { slug: true, updatedAt: true }, take: 200 }),
        prisma.specialSeries.findMany({ where: { active: true }, select: { slug: true, updatedAt: true } }),
        prisma.staticPage.findMany({ where: { published: true }, select: { slug: true, updatedAt: true } }),
        prisma.editorAccount.findMany({
          where: { active: true, showInMasthead: true },
          select: { username: true, updatedAt: true },
        }),
        prisma.expertColumnist.findMany({ where: { active: true }, select: { slug: true, updatedAt: true } }),
      ]);

      for (const a of articles) {
        entries.push({
          url: `${baseUrl}${a.isLiveBlog ? "/live/" : "/berita/"}${a.slug}`,
          lastModified: a.updatedAt.toISOString(),
          changeFrequency: a.isLiveBlog ? "always" : "daily",
          priority: 0.9,
        });
      }
      for (const c of categories) {
        entries.push({
          url: `${baseUrl}/rubrik/${c.slug}`,
          lastModified: c.updatedAt.toISOString(),
          changeFrequency: "hourly",
          priority: 0.8,
        });
      }
      for (const t of tags) {
        entries.push({
          url: `${baseUrl}/topik/${t.slug}`,
          lastModified: t.updatedAt.toISOString(),
          changeFrequency: "daily",
          priority: 0.6,
        });
      }
      for (const s of series) {
        entries.push({
          url: `${baseUrl}/liputan-khusus/${s.slug}`,
          lastModified: s.updatedAt.toISOString(),
          changeFrequency: "daily",
          priority: 0.8,
        });
      }
      for (const p of pages) {
        entries.push({
          url: `${baseUrl}/${p.slug}`,
          lastModified: p.updatedAt.toISOString(),
          changeFrequency: "monthly",
          priority: 0.5,
        });
      }
      for (const au of authors) {
        entries.push({
          url: `${baseUrl}/penulis/${au.username}`,
          lastModified: au.updatedAt.toISOString(),
          changeFrequency: "weekly",
          priority: 0.5,
        });
      }
      for (const ex of experts) {
        entries.push({
          url: `${baseUrl}/kolom/${ex.slug}`,
          lastModified: ex.updatedAt.toISOString(),
          changeFrequency: "weekly",
          priority: 0.7,
        });
      }
    } catch {
      // Graceful fallback
    }

    return entries;
  },
  ["sitemap-entries-v1"],
  {
    revalidate: 3600,
    tags: [
      CACHE_TAGS.ARTICLES,
      CACHE_TAGS.CATEGORIES,
      CACHE_TAGS.TAGS,
      CACHE_TAGS.SERIES,
      CACHE_TAGS.PAGES,
      CACHE_TAGS.EXPERTS,
      CACHE_TAGS.SETTINGS,
    ],
  },
);

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const settings = await getSiteSettingsServer();
  const baseUrl = resolveSiteBaseUrl(settings.seo.siteUrl);
  return loadSitemapEntriesCached(baseUrl);
}
