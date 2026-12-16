import {
  buildOgImageResponse,
  extractDomainLabel,
  loadRasterImageBytes,
  optimizePhotoForOgJpeg,
  renderEditorialOgCardJpeg,
} from "@/lib/og-image";
import { getCategoriesServer, getSiteSettingsServer } from "@/lib/site-config";
import { resolveSiteBaseUrl } from "@/lib/site-url";

export const runtime = "nodejs";

const LEGACY_PLACEHOLDER_OG = "/api/media/placeholders/jakarta-transit.jpg";

async function handleSiteOg(method: "GET" | "HEAD"): Promise<Response> {
  const [settings, categories] = await Promise.all([
    getSiteSettingsServer(),
    getCategoriesServer(true),
  ]);

  const customOg = (settings.seo.defaultOgImage ?? "").trim();
  if (customOg && customOg !== LEGACY_PLACEHOLDER_OG) {
    const rawBytes = await loadRasterImageBytes(customOg);
    if (rawBytes) {
      try {
        const jpeg = await optimizePhotoForOgJpeg(rawBytes);
        return buildOgImageResponse(jpeg, "image/jpeg", method);
      } catch {
        // Fall through to generated brand card
      }
    }
  }

  const baseUrl = resolveSiteBaseUrl(settings.seo.siteUrl);
  const footerTags = categories
    .filter((c) => c.showInNav && !c.parentId)
    .slice(0, 5)
    .map((c) => c.name);

  const rendered = await renderEditorialOgCardJpeg({
    siteName: settings.brand.siteName || "BRH Indonesia",
    accentColor: settings.brand.accentColor,
    domainLabel: extractDomainLabel(baseUrl),
    kicker: "Portal Berita Independen",
    title: settings.brand.tagline || settings.seo.defaultTitle || "Jurnalisme Independen & Terverifikasi",
    description: settings.seo.defaultDescription,
    footerTags: footerTags.length > 0 ? footerTags : undefined,
  });

  return buildOgImageResponse(rendered.buffer, rendered.contentType, method);
}

export async function GET() {
  return handleSiteOg("GET");
}

export async function HEAD() {
  return handleSiteOg("HEAD");
}
