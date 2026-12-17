import type { NextRequest } from "next/server";
import {
  buildOgImageResponse,
  extractDomainLabel,
  loadRasterImageBytes,
  loadStaticDefaultSiteOg,
  optimizePhotoForOg,
  renderEditorialOgCardJpeg,
} from "@/lib/og-image";
import { getCategoriesServer, getSiteSettingsServer } from "@/lib/site-config";
import { resolveSiteBaseUrl } from "@/lib/site-url";

export const runtime = "nodejs";

const LEGACY_PLACEHOLDER_OG = "/api/media/placeholders/jakarta-transit.jpg";
const DEFAULT_SITE_NAME = "BRH Indonesia";
const DEFAULT_TAGLINE =
  "Jejaring Media, Analisis & Perspektif · Membaca Peristiwa, Memahami Dunia.";
const DEFAULT_SLOGAN = "Membaca Peristiwa, Memahami Dunia.";
const DEFAULT_KICKER = "Jejaring Media, Analisis & Perspektif";
const DEFAULT_ACCENT = "#bf091c";

async function handleSiteOg(method: "GET" | "HEAD", versioned: boolean): Promise<Response> {
  const [settings, categories] = await Promise.all([
    getSiteSettingsServer(),
    getCategoriesServer(true),
  ]);

  const customOg = (settings.seo.defaultOgImage ?? "").trim();
  if (customOg && customOg !== LEGACY_PLACEHOLDER_OG) {
    const rawBytes = await loadRasterImageBytes(customOg);
    if (rawBytes) {
      const optimized = await optimizePhotoForOg(rawBytes);
      if (optimized) {
        return buildOgImageResponse(optimized.buffer, optimized.contentType, method, versioned);
      }
    }
  }

  const baseUrl = resolveSiteBaseUrl(settings.seo.siteUrl);
  const domainLabel = extractDomainLabel(baseUrl);
  const isDefaultBrand =
    (settings.brand.siteName || DEFAULT_SITE_NAME) === DEFAULT_SITE_NAME &&
    (settings.brand.tagline || DEFAULT_TAGLINE) === DEFAULT_TAGLINE &&
    (settings.brand.accentColor || DEFAULT_ACCENT).toLowerCase() === DEFAULT_ACCENT &&
    domainLabel === "brhindonesia.com";

  // Ultra-fast static 1200x630 JPEG path (<5ms, zero WASM/sharp cold start)
  if (isDefaultBrand) {
    const staticJpeg = await loadStaticDefaultSiteOg();
    if (staticJpeg) {
      return buildOgImageResponse(staticJpeg, "image/jpeg", method, versioned);
    }
  }

  const footerTags = categories
    .filter((c) => c.showInNav && !c.parentId)
    .slice(0, 5)
    .map((c) => c.name);

  const rawTagline = (settings.brand.tagline || "").trim();
  const cardTitle =
    !rawTagline || rawTagline.toLowerCase().startsWith("jejaring media, analisis")
      ? DEFAULT_SLOGAN
      : rawTagline;

  const rendered = await renderEditorialOgCardJpeg({
    siteName: settings.brand.siteName || DEFAULT_SITE_NAME,
    accentColor: settings.brand.accentColor,
    domainLabel,
    kicker: DEFAULT_KICKER,
    title: cardTitle || settings.seo.defaultTitle || DEFAULT_SLOGAN,
    description: settings.seo.defaultDescription,
    footerTags: footerTags.length > 0 ? footerTags : undefined,
  });

  return buildOgImageResponse(rendered.buffer, rendered.contentType, method, versioned);
}

export async function GET(req: NextRequest) {
  const versioned = Boolean(req.nextUrl.searchParams.get("v"));
  return handleSiteOg("GET", versioned);
}

export async function HEAD(req: NextRequest) {
  const versioned = Boolean(req.nextUrl.searchParams.get("v"));
  return handleSiteOg("HEAD", versioned);
}
