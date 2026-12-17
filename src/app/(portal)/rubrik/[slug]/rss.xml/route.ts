import { NextResponse } from "next/server";
import { getCategoryBySlugServer, getPaginatedArticlesServer } from "@/lib/public-data";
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

export async function GET(
  _request: Request,
  ctx: RouteContext<"/rubrik/[slug]/rss.xml">,
) {
  const { slug } = await ctx.params;
  const [settings, catData, pageData] = await Promise.all([
    getSiteSettingsServer(),
    getCategoryBySlugServer(slug),
    getPaginatedArticlesServer({ categorySlug: slug, pageSize: 25 }),
  ]);

  if (!catData.category) {
    return new NextResponse("Rubrik tidak ditemukan", { status: 404 });
  }

  const baseUrl = resolveSiteBaseUrl(settings.seo.siteUrl);
  const items = pageData.articles
    .map((a) => {
      const link = `${baseUrl}/berita/${a.slug}`;
      const pubDate = new Date(a.publishedAt ?? a.updatedAt).toUTCString();
      return `    <item>
      <title>${escapeXml(a.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${pubDate}</pubDate>
      <category>${escapeXml(a.category)}</category>
      <description>${escapeXml(a.summary)}</description>
    </item>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(catData.category.name)} — ${escapeXml(settings.brand.siteName)}</title>
    <link>${escapeXml(baseUrl)}/rubrik/${escapeXml(catData.category.slug)}</link>
    <description>${escapeXml(catData.category.description || settings.seo.defaultDescription)}</description>
    <language>id</language>
    <atom:link href="${escapeXml(baseUrl)}/rubrik/${escapeXml(catData.category.slug)}/rss.xml" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>`;

  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=1800, stale-while-revalidate=86400",
      "CDN-Cache-Control": "public, s-maxage=1800, stale-while-revalidate=86400",
      "Vercel-CDN-Cache-Control": "public, s-maxage=1800, stale-while-revalidate=86400",
    },
  });
}
