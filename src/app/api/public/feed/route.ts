import { NextResponse, type NextRequest } from "next/server";
import { getPaginatedArticlesServer } from "@/lib/public-data";
import { getCategoriesServer, getSiteSettingsServer } from "@/lib/site-config";
import { resolveSiteBaseUrl, toAbsoluteSiteUrl } from "@/lib/site-url";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const page = Number(sp.get("page") ?? "1") || 1;
  const pageSize = Math.min(30, Number(sp.get("limit") ?? "12") || 12);
  const categorySlug = sp.get("rubrik") ?? undefined;
  const tagSlug = sp.get("topik") ?? undefined;
  const q = sp.get("q") ?? undefined;

  const [settings, categories, data] = await Promise.all([
    getSiteSettingsServer(),
    getCategoriesServer(true),
    getPaginatedArticlesServer({ page, pageSize, categorySlug, tagSlug, q }),
  ]);

  const baseUrl = resolveSiteBaseUrl(settings.seo.siteUrl);
  return NextResponse.json(
    {
      publisher: settings.brand.siteName,
      tagline: settings.brand.tagline,
      siteUrl: baseUrl,
      page: data.page,
      totalPages: data.totalPages,
      total: data.total,
      rubrics: categories.map((c) => ({ name: c.name, slug: c.slug, url: `${baseUrl}/rubrik/${c.slug}` })),
      items: data.articles.map((a) => ({
        id: a.id,
        slug: a.slug,
        url: `${baseUrl}/berita/${a.slug}`,
        title: a.title,
        summary: a.summary,
        category: a.category,
        format: a.format,
        location: a.location,
        tags: a.tags,
        coverImage: a.coverImage
          ? toAbsoluteSiteUrl(a.coverImage, baseUrl)
          : `${baseUrl}/og/article/${encodeURIComponent(a.slug)}`,
        author: a.author?.name ?? "Redaksi",
        readMinutes: a.readMinutes,
        publishedAt: a.publishedAt,
        updatedAt: a.updatedAt,
      })),
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    },
  );
}
