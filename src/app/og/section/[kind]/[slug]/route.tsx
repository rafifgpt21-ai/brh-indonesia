import type { NextRequest } from "next/server";
import {
  buildOgImageResponse,
  extractDomainLabel,
  isSvgImageUrl,
  loadRasterImageBytes,
  optimizePhotoForOg,
  renderEditorialOgCardJpeg,
} from "@/lib/og-image";
import {
  getAuthorByUsernameServer,
  getCategoryBySlugServer,
  getExpertBySlugServer,
  getSpecialSeriesBySlugServer,
  getTagBySlugServer,
} from "@/lib/public-data";
import { getSiteSettingsServer, getStaticPageBySlugServer } from "@/lib/site-config";
import { resolveSiteBaseUrl } from "@/lib/site-url";

export const runtime = "nodejs";

async function tryServeRasterCover(
  coverUrl: string | null | undefined,
  method: "GET" | "HEAD",
  versioned: boolean,
): Promise<Response | null> {
  const trimmed = (coverUrl ?? "").trim();
  if (!trimmed || isSvgImageUrl(trimmed)) return null;
  const rawBytes = await loadRasterImageBytes(trimmed);
  if (!rawBytes) return null;
  const optimized = await optimizePhotoForOg(rawBytes);
  if (!optimized) return null;
  return buildOgImageResponse(optimized.buffer, optimized.contentType, method, versioned);
}

async function handleSectionOg(
  kind: string,
  slug: string,
  method: "GET" | "HEAD",
  versioned: boolean,
): Promise<Response> {
  const settings = await getSiteSettingsServer();
  const baseUrl = resolveSiteBaseUrl(settings.seo.siteUrl);
  const siteName = settings.brand.siteName || "BRH Indonesia";
  const domainLabel = extractDomainLabel(baseUrl);

  if (kind === "rubrik") {
    const { category } = await getCategoryBySlugServer(slug);
    if (!category) return new Response("Not found", { status: 404 });

    const photoRes = await tryServeRasterCover(category.coverImage, method, versioned);
    if (photoRes) return photoRes;

    const rendered = await renderEditorialOgCardJpeg({
      siteName,
      accentColor: category.accentColor || settings.brand.accentColor,
      domainLabel,
      kicker: "Rubrik Berita",
      title: category.seoTitle || category.name,
      description:
        category.seoDescription ||
        category.description ||
        `Laporan terbaru, analisis, dan berita terverifikasi di rubrik ${category.name} ${siteName}.`,
      footerTags: [category.name, `${category.articleCount} Berita`, "Independen"],
    });
    return buildOgImageResponse(rendered.buffer, rendered.contentType, method, versioned);
  }

  if (kind === "kolom") {
    const expert = await getExpertBySlugServer(slug);
    if (!expert) return new Response("Not found", { status: 404 });

    const rendered = await renderEditorialOgCardJpeg({
      siteName,
      accentColor: settings.brand.accentColor,
      domainLabel,
      kicker: "Kolom Pakar",
      title: expert.name,
      description:
        expert.bio ||
        `Kumpulan tulisan, opini, dan analisis ${expert.name}${expert.title ? ` (${expert.title})` : ""} di ${siteName}.`,
      portraitUrl: expert.avatarUrl,
      portraitLabel: expert.expertise || "Kolumnis Pakar",
      portraitSubtitle:
        [expert.title, expert.organization].filter(Boolean).join(" · ") || null,
      footerTags: ["Kolom Pakar", `${expert.articleCount} Tulisan`, ...(expert.expertise ? [expert.expertise] : [])],
    });
    return buildOgImageResponse(rendered.buffer, rendered.contentType, method, versioned);
  }

  if (kind === "liputan-khusus") {
    const series = await getSpecialSeriesBySlugServer(slug);
    if (!series) return new Response("Not found", { status: 404 });

    const photoRes = await tryServeRasterCover(series.coverImage, method, versioned);
    if (photoRes) return photoRes;

    const rendered = await renderEditorialOgCardJpeg({
      siteName,
      accentColor: series.accentColor || settings.brand.accentColor,
      domainLabel,
      kicker: "Liputan Khusus",
      title: series.title,
      description: series.summary,
      footerTags: ["Liputan Khusus", `${series.articles?.length ?? series.articleCount ?? 0} Bagian`],
    });
    return buildOgImageResponse(rendered.buffer, rendered.contentType, method, versioned);
  }

  if (kind === "topik") {
    const tag = await getTagBySlugServer(slug);
    if (!tag) return new Response("Not found", { status: 404 });

    const rendered = await renderEditorialOgCardJpeg({
      siteName,
      accentColor: settings.brand.accentColor,
      domainLabel,
      kicker: "Dossier Topik",
      title: `#${tag.name}`,
      description:
        tag.description ||
        `Kumpulan berita dan liputan mendalam terkait topik ${tag.name} di ${siteName}.`,
      footerTags: [`#${tag.name}`, `${tag.articleCount} Berita`],
    });
    return buildOgImageResponse(rendered.buffer, rendered.contentType, method, versioned);
  }

  if (kind === "penulis") {
    const author = await getAuthorByUsernameServer(slug);
    if (!author) return new Response("Not found", { status: 404 });

    const rendered = await renderEditorialOgCardJpeg({
      siteName,
      accentColor: settings.brand.accentColor,
      domainLabel,
      kicker: "Profil Jurnalis",
      title: author.name,
      description:
        author.bio ||
        `${author.jobTitle} di Desk ${author.desk} ${siteName}.`,
      portraitUrl: author.avatarUrl,
      portraitLabel: author.jobTitle,
      portraitSubtitle: `Desk ${author.desk}`,
      footerTags: [author.jobTitle, `Desk ${author.desk}`, `${author.articleCount} Berita`],
    });
    return buildOgImageResponse(rendered.buffer, rendered.contentType, method, versioned);
  }

  if (kind === "halaman") {
    const page = await getStaticPageBySlugServer(slug);
    if (!page) return new Response("Not found", { status: 404 });

    const rendered = await renderEditorialOgCardJpeg({
      siteName,
      accentColor: settings.brand.accentColor,
      domainLabel,
      kicker: siteName,
      title: page.seoTitle || page.title,
      description: page.seoDescription || page.summary || settings.seo.defaultDescription,
    });
    return buildOgImageResponse(rendered.buffer, rendered.contentType, method, versioned);
  }

  return new Response("Not found", { status: 404 });
}

export async function GET(
  req: NextRequest,
  ctx: RouteContext<"/og/section/[kind]/[slug]">,
) {
  const { kind, slug } = await ctx.params;
  const versioned = Boolean(req.nextUrl.searchParams.get("v"));
  return handleSectionOg(kind, slug, "GET", versioned);
}

export async function HEAD(
  req: NextRequest,
  ctx: RouteContext<"/og/section/[kind]/[slug]">,
) {
  const { kind, slug } = await ctx.params;
  const versioned = Boolean(req.nextUrl.searchParams.get("v"));
  return handleSectionOg(kind, slug, "HEAD", versioned);
}
