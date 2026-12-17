const UPLOAD_URL_PREFIX = "/api/media/uploads/";
const PLACEHOLDER_URL_PREFIX = "/api/media/placeholders/";

/**
 * Built-in editorial placeholders already bundled as static files under `public/images/news/`.
 * Serving them directly from `/images/news/<file>` bypasses Serverless Functions, R2 Class B ops,
 * and Vercel Fast Origin Transfer completely.
 */
export const STATIC_PLACEHOLDER_FILES = new Set([
  "gedung-parlemen.jpg",
  "jakarta-transit.jpg",
  "koridor-kota.jpg",
  "pelabuhan-ekspor.jpg",
  "plts-terapung.jpg",
  "pusat-data-ai.jpg",
]);

function getNormalizedR2PublicBase(): string {
  // Strictly use `NEXT_PUBLIC_R2_PUBLIC_URL` here so SSR and CSR always resolve identical URLs
  // (server-only `R2_PUBLIC_URL` still drives the HTTP 308 redirect in `media-storage.ts`).
  const raw = process.env.NEXT_PUBLIC_R2_PUBLIC_URL || "";
  return raw.trim().replace(/\/+$/, "");
}

/**
 * Resolves any stored media URL into the lowest-usage delivery URL:
 * 1. Built-in placeholders -> static `/images/news/<file>` (0 Function / 0 R2 ops).
 * 2. Uploaded media (`/api/media/uploads/<key>`) -> direct Cloudflare R2 CDN URL when
 *    `NEXT_PUBLIC_R2_PUBLIC_URL` (or `R2_PUBLIC_URL`) is configured, otherwise `/api/media/uploads/<key>`
 *    backed by 1-year `Vercel-CDN-Cache-Control: immutable`.
 */
export function resolvePublicMediaUrl(rawUrl: string | null | undefined): string {
  const trimmed = rawUrl?.trim() || "";
  if (!trimmed) return "/images/news/jakarta-transit.jpg";

  if (trimmed.startsWith(PLACEHOLDER_URL_PREFIX)) {
    const rawFile = trimmed.slice(PLACEHOLDER_URL_PREFIX.length).split(/[?#]/)[0] ?? "";
    const lower = rawFile.toLowerCase();
    if (STATIC_PLACEHOLDER_FILES.has(lower)) {
      return `/images/news/${lower}`;
    }
    const r2Base = getNormalizedR2PublicBase();
    if (r2Base && rawFile) {
      return `${r2Base}/placeholders/${rawFile}`;
    }
    return trimmed;
  }

  if (trimmed.startsWith(UPLOAD_URL_PREFIX)) {
    const r2Base = getNormalizedR2PublicBase();
    if (r2Base) {
      const key = trimmed.slice(UPLOAD_URL_PREFIX.length).replace(/^\/+/, "");
      if (key) return `${r2Base}/${key}`;
    }
    return trimmed;
  }

  return trimmed;
}

/**
 * Media that is already compressed at upload time, bundled statically, SVG, or served from
 * R2/local CDN does not need Vercel's paid Image Optimization (`/ _next/image`) transforms.
 */
export function shouldBypassNextImageOptimizer(resolvedUrl: string): boolean {
  if (!resolvedUrl) return true;
  if (
    resolvedUrl.startsWith("data:") ||
    resolvedUrl.startsWith("blob:") ||
    resolvedUrl.startsWith("/api/media/") ||
    resolvedUrl.startsWith("/images/") ||
    resolvedUrl.startsWith("/brand/") ||
    resolvedUrl.startsWith("/og/")
  ) {
    return true;
  }
  const clean = resolvedUrl.split(/[?#]/)[0]?.toLowerCase() ?? "";
  if (clean.endsWith(".svg")) return true;
  const r2Base = getNormalizedR2PublicBase();
  if (r2Base && resolvedUrl.startsWith(`${r2Base}/`)) return true;
  return false;
}
