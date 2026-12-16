import crypto from "node:crypto";
import type { Metadata } from "next";
import type { SiteSettingsBundle } from "./news-types";
import { resolveSiteBaseUrl, toAbsoluteSiteUrl } from "./site-url";

export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;
export const OG_IMAGE_TYPE = "image/jpeg";

export function cleanMetaText(value: string | null | undefined, maxLen = 220): string {
  const collapsed = (value ?? "").replace(/\s+/g, " ").trim();
  if (!collapsed) return "";
  if (collapsed.length <= maxLen) return collapsed;
  return `${collapsed.slice(0, maxLen - 1).trimEnd()}…`;
}

const OG_TEMPLATE_VERSION = "og-v3";

export function buildOgVersionTag(parts: Array<string | null | undefined>): string {
  const input = [OG_TEMPLATE_VERSION, ...parts.filter(Boolean)].join("|");
  return crypto.createHash("sha1").update(input).digest("hex").slice(0, 10);
}

export function buildOgImageDescriptor(params: {
  baseUrl: string;
  imagePath: string;
  alt: string;
  version?: string;
}) {
  const withVersion = params.version
    ? `${params.imagePath}${params.imagePath.includes("?") ? "&" : "?"}v=${encodeURIComponent(params.version)}`
    : params.imagePath;
  const absoluteUrl = toAbsoluteSiteUrl(withVersion, params.baseUrl);
  return {
    url: absoluteUrl,
    ...(absoluteUrl.startsWith("https://") ? { secureUrl: absoluteUrl } : {}),
    width: OG_IMAGE_WIDTH,
    height: OG_IMAGE_HEIGHT,
    alt: cleanMetaText(params.alt, 160),
  };
}

export function buildSiteOgImagePath(settings: SiteSettingsBundle): {
  imagePath: string;
  version: string;
} {
  const version = buildOgVersionTag([
    settings.brand.siteName,
    settings.brand.tagline,
    settings.brand.accentColor,
    settings.seo.defaultTitle,
    settings.seo.defaultOgImage,
  ]);
  return { imagePath: "/og/site", version };
}

export function buildPortalPageMetadata(params: {
  settings: SiteSettingsBundle;
  title: string;
  ogTitle?: string;
  description: string;
  pathname: string;
  imagePath?: string;
  imageAlt?: string;
  imageVersion?: string;
  type?: "website" | "profile";
  canonical?: string;
  noIndex?: boolean;
  alternates?: Metadata["alternates"];
}): Metadata {
  const baseUrl = resolveSiteBaseUrl(params.settings.seo.siteUrl);
  const siteName = params.settings.brand.siteName || "BRH Indonesia";
  const pageUrl = toAbsoluteSiteUrl(params.pathname, baseUrl);
  const ogTitle = cleanMetaText(params.ogTitle || params.title, 120);
  const description = cleanMetaText(
    params.description || params.settings.seo.defaultDescription,
    220,
  );

  const siteOg = buildSiteOgImagePath(params.settings);
  const ogImage = buildOgImageDescriptor({
    baseUrl,
    imagePath: params.imagePath || siteOg.imagePath,
    version: params.imagePath ? params.imageVersion : siteOg.version,
    alt: params.imageAlt || ogTitle || siteName,
  });

  const mergedAlternates: Metadata["alternates"] = {
    ...params.alternates,
    canonical: params.canonical || pageUrl,
  };

  return {
    title: params.title,
    description,
    ...(params.noIndex ? { robots: { index: false, follow: false } } : {}),
    alternates: mergedAlternates,
    openGraph: {
      type: params.type ?? "website",
      locale: "id_ID",
      siteName,
      title: ogTitle,
      description,
      url: pageUrl,
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description,
      images: [{ url: ogImage.url, alt: ogImage.alt }],
    },
  };
}
