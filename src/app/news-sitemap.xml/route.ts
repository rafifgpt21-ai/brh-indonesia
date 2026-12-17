import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { getSiteSettingsServer } from "@/lib/site-config";
import { resolveSiteBaseUrl } from "@/lib/site-url";

export const revalidate = 1800;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

const loadRecentNewsForSitemapCached = unstable_cache(
  async (): Promise<Array<{ slug: string; title: string; publishedAtIso: string; isLiveBlog: boolean }>> => {
    if (!hasDatabaseConfig()) return [];
    try {
      const prisma = getPrisma();
      const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000);
      const recent = await prisma.article.findMany({
        where: {
          status: "PUBLISHED",
          deletedAt: null,
          noIndex: false,
          isSponsored: false,
          publishedAt: { gte: cutoff },
        },
        orderBy: { publishedAt: "desc" },
        take: 200,
        select: { slug: true, title: true, publishedAt: true, isLiveBlog: true },
      });
      return recent.map((a) => ({
        slug: a.slug,
        title: a.title,
        publishedAtIso: (a.publishedAt ?? new Date()).toISOString(),
        isLiveBlog: a.isLiveBlog,
      }));
    } catch {
      return [];
    }
  },
  ["news-sitemap-48h"],
  { revalidate: 1800, tags: [CACHE_TAGS.ARTICLES] },
);

/** Google News Sitemap — strictly articles published within the last 48 hours */
export async function GET() {
  const [settings, recent] = await Promise.all([
    getSiteSettingsServer(),
    loadRecentNewsForSitemapCached(),
  ]);
  const baseUrl = resolveSiteBaseUrl(settings.seo.siteUrl);
  const pubName = settings.brand.siteName || "BRH Indonesia";

  const itemsXml = recent
    .map((a) => {
      const loc = `${baseUrl}${a.isLiveBlog ? "/live/" : "/berita/"}${a.slug}`;
      return `  <url>
    <loc>${escapeXml(loc)}</loc>
    <news:news>
      <news:publication>
        <news:name>${escapeXml(pubName)}</news:name>
        <news:language>id</news:language>
      </news:publication>
      <news:publication_date>${escapeXml(a.publishedAtIso)}</news:publication_date>
      <news:title>${escapeXml(a.title)}</news:title>
    </news:news>
  </url>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${itemsXml}
</urlset>`;

  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=1800, stale-while-revalidate=86400",
      "CDN-Cache-Control": "public, s-maxage=1800, stale-while-revalidate=86400",
      "Vercel-CDN-Cache-Control": "public, s-maxage=1800, stale-while-revalidate=86400",
    },
  });
}
