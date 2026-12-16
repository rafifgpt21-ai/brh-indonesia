/**
 * Resolves the canonical public base URL for metadata, Open Graph thumbnails,
 * sitemaps, RSS feeds, and social sharing links.
 *
 * Prevents broken WhatsApp/Facebook previews when the database still holds the
 * seeded placeholder ("https://brh.id") while deployed on Vercel or another host.
 */

const PLACEHOLDER_HOSTS = new Set(["brh.id", "www.brh.id"]);
export const DEFAULT_PUBLIC_SITE_URL = "https://brhindonesia.com";

function normalizeOrigin(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : trimmed.startsWith("localhost") || trimmed.startsWith("127.0.0.1")
      ? `http://${trimmed}`
      : `https://${trimmed}`;

  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function isPlaceholderOrigin(origin: string): boolean {
  try {
    const host = new URL(origin).hostname.toLowerCase();
    return PLACEHOLDER_HOSTS.has(host);
  } catch {
    return false;
  }
}

function resolveDeploymentOrigin(): string | null {
  // Explicit environment configuration always wins if set
  const explicit =
    normalizeOrigin(process.env.NEXT_PUBLIC_SITE_URL) ||
    normalizeOrigin(process.env.SITE_URL);
  if (explicit) return explicit;

  // Vercel Preview deployments should point OG images to the live preview URL
  if (process.env.VERCEL_ENV === "preview") {
    const preview = normalizeOrigin(process.env.VERCEL_URL);
    if (preview) return preview;
  }

  // Vercel Production automatically exposes the primary production domain
  // (either custom domain or *.vercel.app) without opting routes out of ISR.
  const vercelProd = normalizeOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL);
  if (vercelProd) return vercelProd;

  const vercelUrl = normalizeOrigin(process.env.VERCEL_URL);
  if (vercelUrl) return vercelUrl;

  // Other common PaaS providers
  const paas =
    normalizeOrigin(process.env.CF_PAGES_URL) ||
    normalizeOrigin(process.env.RAILWAY_PUBLIC_DOMAIN) ||
    normalizeOrigin(process.env.RENDER_EXTERNAL_URL) ||
    normalizeOrigin(process.env.URL);
  if (paas) return paas;

  return null;
}

export function resolveSiteBaseUrl(configuredSiteUrl?: string | null): string {
  // 1. Explicit env override (NEXT_PUBLIC_SITE_URL / SITE_URL)
  const explicitEnv =
    normalizeOrigin(process.env.NEXT_PUBLIC_SITE_URL) ||
    normalizeOrigin(process.env.SITE_URL);
  if (explicitEnv) return explicitEnv;

  const configured = normalizeOrigin(configuredSiteUrl);
  const deployment = resolveDeploymentOrigin();

  // 2. If admin configured a real custom domain (not the seeded placeholder), use it
  //    (except on Vercel preview deployments where preview URL should serve preview assets)
  if (configured && !isPlaceholderOrigin(configured)) {
    if (process.env.VERCEL_ENV === "preview" && deployment) {
      return deployment;
    }
    return configured;
  }

  // 3. Auto-detected live deployment origin (Vercel / Cloudflare / Railway / Render / Netlify)
  if (deployment) return deployment;

  // 4. Local development fallback
  if (process.env.NODE_ENV === "development") {
    const port = process.env.PORT || "3000";
    return `http://localhost:${port}`;
  }

  // 5. Final fallback to official production domain
  if (configured && !isPlaceholderOrigin(configured)) return configured;
  return DEFAULT_PUBLIC_SITE_URL;
}

export function toAbsoluteSiteUrl(pathOrUrl: string, baseUrl: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  if (!pathOrUrl) return cleanBase;
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const cleanPath = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return `${cleanBase}${cleanPath}`;
}
