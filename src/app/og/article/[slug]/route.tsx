import type { NextRequest } from "next/server";
import type { Article } from "@/lib/news-types";
import {
  buildOgImageResponse,
  extractDomainLabel,
  isSvgImageUrl,
  loadRasterImageBytes,
  optimizePhotoForOg,
  renderEditorialOgCardJpeg,
} from "@/lib/og-image";
import { getArticleBySlugServer } from "@/lib/public-data";
import { getSiteSettingsServer } from "@/lib/site-config";
import { resolveSiteBaseUrl } from "@/lib/site-url";

export const runtime = "nodejs";

function pickArticleRasterSource(article: Article): string | null {
  const directCandidates = [article.ogImage, article.coverImage];
  for (const url of directCandidates) {
    const trimmed = (url ?? "").trim();
    if (trimmed && !isSvgImageUrl(trimmed)) return trimmed;
  }

  // Fallback to first raster image block inside the article body
  for (const block of article.blocks ?? []) {
    if (block.type === "image") {
      const u = (block.url ?? "").trim();
      if (u && !isSvgImageUrl(u)) return u;
    } else if (block.type === "gallery" && Array.isArray(block.items)) {
      for (const item of block.items) {
        const u = (item.url ?? "").trim();
        if (u && !isSvgImageUrl(u)) return u;
      }
    }
  }

  return null;
}

async function handleArticleOg(
  slug: string,
  method: "GET" | "HEAD",
  versioned: boolean,
): Promise<Response> {
  const [{ article }, settings] = await Promise.all([
    getArticleBySlugServer(slug, false),
    getSiteSettingsServer(),
  ]);

  if (!article) {
    return new Response("Not found", { status: 404 });
  }

  const photoUrl = pickArticleRasterSource(article);
  if (photoUrl) {
    const rawBytes = await loadRasterImageBytes(photoUrl);
    if (rawBytes) {
      const optimized = await optimizePhotoForOg(rawBytes, {
        focalX: article.coverFocalX,
        focalY: article.coverFocalY,
      });
      if (optimized) {
        return buildOgImageResponse(optimized.buffer, optimized.contentType, method, versioned);
      }
    }
  }

  // Branded editorial card fallback (ideal for text-only Kolom Pakar essays or articles without photos)
  const baseUrl = resolveSiteBaseUrl(settings.seo.siteUrl);
  const kicker = article.isLiveBlog
    ? `LIVE · ${article.category}`
    : article.expert
      ? "Kolom Pakar"
      : article.category;

  const footerTags: string[] = [];
  if (article.category) footerTags.push(article.category);
  if (article.location) footerTags.push(article.location);
  for (const tag of article.tags.slice(0, 2)) {
    footerTags.push(`#${tag}`);
  }

  const rendered = await renderEditorialOgCardJpeg({
    siteName: settings.brand.siteName || "BRH Indonesia",
    accentColor: settings.brand.accentColor,
    domainLabel: extractDomainLabel(baseUrl),
    kicker,
    title: article.seoTitle || article.title,
    description: article.seoDescription || article.summary,
    portraitUrl: article.expert?.avatarUrl ?? null,
    portraitLabel: article.expert?.name ?? null,
    portraitSubtitle:
      [article.expert?.title, article.expert?.organization].filter(Boolean).join(" · ") || null,
    footerTags,
  });

  return buildOgImageResponse(rendered.buffer, rendered.contentType, method, versioned);
}

export async function GET(
  req: NextRequest,
  ctx: RouteContext<"/og/article/[slug]">,
) {
  const { slug } = await ctx.params;
  const versioned = Boolean(req.nextUrl.searchParams.get("v"));
  return handleArticleOg(slug, "GET", versioned);
}

export async function HEAD(
  req: NextRequest,
  ctx: RouteContext<"/og/article/[slug]">,
) {
  const { slug } = await ctx.params;
  const versioned = Boolean(req.nextUrl.searchParams.get("v"));
  return handleArticleOg(slug, "HEAD", versioned);
}
