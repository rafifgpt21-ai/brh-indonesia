import type { MetadataRoute } from "next";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { getSiteSettingsServer } from "@/lib/site-config";
import { resolveSiteBaseUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const settings = await getSiteSettingsServer();
  const baseUrl = resolveSiteBaseUrl(settings.seo.siteUrl);

  const entries: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, lastModified: new Date(), changeFrequency: "always", priority: 1 },
    { url: `${baseUrl}/kolom`, lastModified: new Date(), changeFrequency: "daily", priority: 0.85 },
    { url: `${baseUrl}/indeks`, lastModified: new Date(), changeFrequency: "hourly", priority: 0.8 },
    { url: `${baseUrl}/redaksi-kami`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/hak-jawab`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/kirim-laporan`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/buletin`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.6 },
  ];

  if (!hasDatabaseConfig()) return entries;

  try {
    const prisma = getPrisma();
    const [articles, categories, tags, series, pages, authors, experts] = await Promise.all([
      prisma.article.findMany({
        where: { status: "PUBLISHED", deletedAt: null, noIndex: false },
        select: { slug: true, updatedAt: true, publishedAt: true, isLiveBlog: true },
        orderBy: { publishedAt: "desc" },
        take: 1000,
      }),
      prisma.category.findMany({ where: { active: true }, select: { slug: true, updatedAt: true } }),
      prisma.tag.findMany({ select: { slug: true, updatedAt: true }, take: 200 }),
      prisma.specialSeries.findMany({ where: { active: true }, select: { slug: true, updatedAt: true } }),
      prisma.staticPage.findMany({ where: { published: true }, select: { slug: true, updatedAt: true } }),
      prisma.editorAccount.findMany({ where: { active: true, showInMasthead: true }, select: { username: true, updatedAt: true } }),
      prisma.expertColumnist.findMany({ where: { active: true }, select: { slug: true, updatedAt: true } }),
    ]);

    for (const a of articles) {
      entries.push({
        url: `${baseUrl}${a.isLiveBlog ? "/live/" : "/berita/"}${a.slug}`,
        lastModified: a.updatedAt,
        changeFrequency: a.isLiveBlog ? "always" : "daily",
        priority: 0.9,
      });
    }
    for (const c of categories) {
      entries.push({
        url: `${baseUrl}/rubrik/${c.slug}`,
        lastModified: c.updatedAt,
        changeFrequency: "hourly",
        priority: 0.8,
      });
    }
    for (const t of tags) {
      entries.push({
        url: `${baseUrl}/topik/${t.slug}`,
        lastModified: t.updatedAt,
        changeFrequency: "daily",
        priority: 0.6,
      });
    }
    for (const s of series) {
      entries.push({
        url: `${baseUrl}/liputan-khusus/${s.slug}`,
        lastModified: s.updatedAt,
        changeFrequency: "daily",
        priority: 0.8,
      });
    }
    for (const p of pages) {
      entries.push({
        url: `${baseUrl}/${p.slug}`,
        lastModified: p.updatedAt,
        changeFrequency: "monthly",
        priority: 0.5,
      });
    }
    for (const au of authors) {
      entries.push({
        url: `${baseUrl}/penulis/${au.username}`,
        lastModified: au.updatedAt,
        changeFrequency: "weekly",
        priority: 0.5,
      });
    }
    for (const ex of experts) {
      entries.push({
        url: `${baseUrl}/kolom/${ex.slug}`,
        lastModified: ex.updatedAt,
        changeFrequency: "weekly",
        priority: 0.7,
      });
    }
  } catch {
    // Graceful fallback
  }

  return entries;
}
