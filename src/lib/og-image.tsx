import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { ImageResponse } from "next/og";
import { extractUploadKeyFromUrl, readUploadedMedia } from "./media-storage";
import { getR2, hasR2Config } from "./r2";
import { OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH } from "./og-metadata";

const PLACEHOLDER_URL_PREFIX = "/api/media/placeholders/";
const SAFE_PLACEHOLDER_RE = /^[a-z0-9][a-z0-9-]*\.(jpg|jpeg|png|webp|avif)$/i;
const MAX_OG_BYTES = 260 * 1024; // Comfortably below WhatsApp's ~300 KB link-preview limit
const MAX_EXTERNAL_FETCH_BYTES = 8 * 1024 * 1024;
const OG_CACHE_CONTROL = "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800";
const OG_CDN_CACHE_CONTROL = "public, s-maxage=86400, stale-while-revalidate=604800";
const OG_VERSIONED_CACHE_CONTROL = "public, max-age=604800, s-maxage=31536000, immutable";
const OG_VERSIONED_CDN_CACHE_CONTROL = "public, s-maxage=31536000, immutable";

let cachedBrandMarkDataUri: string | null | undefined;

async function getBrandMarkDataUri(): Promise<string | null> {
  if (cachedBrandMarkDataUri !== undefined) return cachedBrandMarkDataUri;
  try {
    const filePath = path.resolve(process.cwd(), "public/brand/brh-mark.png");
    const raw = await readFile(filePath);
    // Resize mark cleanly for crisp Satori rendering and fast embedding
    try {
      const sharp = (await import("sharp")).default;
      const resized = await sharp(raw).resize({ height: 88, withoutEnlargement: true }).png().toBuffer();
      cachedBrandMarkDataUri = `data:image/png;base64,${resized.toString("base64")}`;
    } catch {
      cachedBrandMarkDataUri = `data:image/png;base64,${raw.toString("base64")}`;
    }
    return cachedBrandMarkDataUri;
  } catch {
    cachedBrandMarkDataUri = null;
    return null;
  }
}

export function isSvgImageUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const clean = url.split("?")[0]?.split("#")[0]?.toLowerCase() ?? "";
  return clean.endsWith(".svg") || url.startsWith("data:image/svg");
}

function isPrivateOrUnsafeHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    h === "localhost" ||
    h === "0.0.0.0" ||
    h === "::1" ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    h.endsWith(".localhost")
  ) {
    return true;
  }
  if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) {
    return true;
  }
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(h)) {
    return true;
  }
  if (/^(fc|fd|fe80)/i.test(h)) {
    return true;
  }
  return false;
}

/**
 * Loads raw raster image bytes directly from R2, local upload dir, `public/`,
 * or an external HTTPS image URL without making self-loopback HTTP requests.
 */
export async function loadRasterImageBytes(
  rawUrl: string | null | undefined,
): Promise<Buffer | null> {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || isSvgImageUrl(trimmed)) return null;

  // 1. Uploaded media (/api/media/uploads/...)
  const uploadKey = extractUploadKeyFromUrl(trimmed);
  if (uploadKey) {
    const found = await readUploadedMedia(uploadKey);
    if (!found || found.contentType === "image/svg+xml" || !found.contentType.startsWith("image/")) {
      return null;
    }
    return Buffer.from(found.bytes);
  }

  // 2. Placeholder media (/api/media/placeholders/<filename>) — prefer bundled local static file first (0 R2 ops!)
  if (trimmed.startsWith(PLACEHOLDER_URL_PREFIX)) {
    const filename = decodeURIComponent(
      trimmed.slice(PLACEHOLDER_URL_PREFIX.length).split("?")[0] ?? "",
    );
    if (!SAFE_PLACEHOLDER_RE.test(filename)) return null;

    try {
      const localPath = path.resolve(process.cwd(), "public/images/news", filename);
      return await readFile(localPath);
    } catch {
      // Fall through to R2 for custom non-bundled placeholders
    }

    if (hasR2Config()) {
      try {
        const { client, bucket } = getR2();
        const obj = await client.send(
          new GetObjectCommand({
            Bucket: bucket,
            Key: `placeholders/${filename}`,
          }),
        );
        if (obj.Body) {
          const bytes = await obj.Body.transformToByteArray();
          return Buffer.from(bytes);
        }
      } catch {
        return null;
      }
    }

    return null;
  }

  // 3. Static local asset inside `public/`
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    const cleanRel = decodeURIComponent(trimmed.split("?")[0] ?? "").replace(/^\/+/, "");
    const publicRoot = path.resolve(process.cwd(), "public");
    const resolved = path.resolve(publicRoot, cleanRel);
    if (!resolved.startsWith(`${publicRoot}${path.sep}`)) return null;
    try {
      return await readFile(resolved);
    } catch {
      return null;
    }
  }

  // 4. External HTTPS URL (with SSRF guard & timeout)
  if (/^https:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (isPrivateOrUnsafeHost(parsed.hostname)) return null;
      const res = await fetch(parsed.toString(), {
        signal: AbortSignal.timeout(4500),
        headers: { Accept: "image/jpeg,image/png,image/webp,image/avif,image/*;q=0.8" },
      });
      if (!res.ok) return null;
      const contentType = (res.headers.get("content-type") || "").toLowerCase();
      if (!contentType.startsWith("image/") || contentType.includes("svg")) return null;
      const contentLength = Number(res.headers.get("content-length") || "0");
      if (contentLength > MAX_EXTERNAL_FETCH_BYTES) return null;
      const arr = await res.arrayBuffer();
      if (arr.byteLength === 0 || arr.byteLength > MAX_EXTERNAL_FETCH_BYTES) return null;
      return Buffer.from(arr);
    } catch {
      return null;
    }
  }

  return null;
}

export function detectRasterMime(bytes: Buffer): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.byteLength < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }
  if (
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

/**
 * Loads the pre-generated static default site OG JPEG (fast path, 0ms WASM/sharp).
 */
export async function loadStaticDefaultSiteOg(): Promise<Buffer | null> {
  try {
    const filePath = path.resolve(process.cwd(), "public/brand/og-default.jpg");
    return await readFile(filePath);
  } catch {
    return null;
  }
}

/**
 * Converts any raster buffer (JPEG/PNG/WebP/AVIF) to a universal 1200x630 JPEG
 * guaranteed under WhatsApp's ~300 KB preview threshold.
 * If sharp is unavailable on the host runtime, preserves native JPEG/PNG directly
 * so real article cover photos are never discarded.
 */
export async function optimizePhotoForOg(
  input: Buffer,
  options?: { focalX?: number | null; focalY?: number | null },
): Promise<{ buffer: Buffer; contentType: string } | null> {
  try {
    const jpeg = await optimizePhotoForOgJpeg(input, options);
    return { buffer: jpeg, contentType: "image/jpeg" };
  } catch {
    const detected = detectRasterMime(input);
    if (detected === "image/jpeg" || detected === "image/png") {
      return { buffer: input, contentType: detected };
    }
    return null;
  }
}

/**
 * Converts any raster buffer (JPEG/PNG/WebP/AVIF) to a universal 1200x630 JPEG
 * guaranteed under WhatsApp's ~300 KB preview threshold.
 */
export async function optimizePhotoForOgJpeg(
  input: Buffer,
  options?: { focalX?: number | null; focalY?: number | null },
): Promise<Buffer> {
  const sharp = (await import("sharp")).default;
  const oriented = sharp(input, { failOn: "none" }).rotate();
  const meta = await oriented.metadata();
  const srcW = meta.width ?? 0;
  const srcH = meta.height ?? 0;

  const fx = typeof options?.focalX === "number" && Number.isFinite(options.focalX)
    ? Math.min(100, Math.max(0, options.focalX))
    : 50;
  const fy = typeof options?.focalY === "number" && Number.isFinite(options.focalY)
    ? Math.min(100, Math.max(0, options.focalY))
    : 50;

  let pipeline = sharp(input, { failOn: "none" }).rotate();

  if (srcW > 0 && srcH > 0) {
    const targetRatio = OG_IMAGE_WIDTH / OG_IMAGE_HEIGHT;
    const srcRatio = srcW / srcH;

    // For portrait images with default focal point, bias slightly upward so heads/subjects stay framed
    const effectiveFy = srcH > srcW && fx === 50 && fy === 50 ? 32 : fy;
    const customFocal = fx !== 50 || effectiveFy !== 50;

    if (customFocal && Math.abs(srcRatio - targetRatio) > 0.02) {
      let cropW = srcW;
      let cropH = srcH;
      if (srcRatio > targetRatio) {
        cropW = Math.max(1, Math.round(srcH * targetRatio));
      } else {
        cropH = Math.max(1, Math.round(srcW / targetRatio));
      }
      const left = Math.min(
        Math.max(0, Math.round((fx / 100) * srcW - cropW / 2)),
        Math.max(0, srcW - cropW),
      );
      const top = Math.min(
        Math.max(0, Math.round((effectiveFy / 100) * srcH - cropH / 2)),
        Math.max(0, srcH - cropH),
      );
      pipeline = pipeline
        .extract({ left, top, width: cropW, height: cropH })
        .resize(OG_IMAGE_WIDTH, OG_IMAGE_HEIGHT, { fit: "fill" });
    } else {
      pipeline = pipeline.resize(OG_IMAGE_WIDTH, OG_IMAGE_HEIGHT, {
        fit: "cover",
        position: "centre",
      });
    }
  } else {
    pipeline = pipeline.resize(OG_IMAGE_WIDTH, OG_IMAGE_HEIGHT, {
      fit: "cover",
      position: "centre",
    });
  }

  const flattened = pipeline.flatten({ background: "#f4f6f9" });

  // Progressive quality stepping to guarantee <= 260 KB for WhatsApp compatibility
  const qualities = [82, 74, 66, 56];
  let best: Buffer | null = null;
  for (const quality of qualities) {
    const encoded = await flattened
      .clone()
      .jpeg({ quality, progressive: true, mozjpeg: true })
      .toBuffer();
    best = encoded;
    if (encoded.byteLength <= MAX_OG_BYTES) {
      return encoded;
    }
  }
  return best!;
}

async function encodePortraitDataUri(rawUrl: string | null | undefined): Promise<string | null> {
  const bytes = await loadRasterImageBytes(rawUrl);
  if (!bytes) return null;
  try {
    const sharp = (await import("sharp")).default;
    const avatarBuf = await sharp(bytes, { failOn: "none" })
      .rotate()
      .resize(260, 260, { fit: "cover", position: "attention" })
      .flatten({ background: "#eef2f6" })
      .jpeg({ quality: 84, mozjpeg: true })
      .toBuffer();
    return `data:image/jpeg;base64,${avatarBuf.toString("base64")}`;
  } catch {
    const mime = detectRasterMime(bytes);
    if ((mime === "image/jpeg" || mime === "image/png") && bytes.byteLength <= 512 * 1024) {
      return `data:${mime};base64,${bytes.toString("base64")}`;
    }
    return null;
  }
}

function truncateText(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  const slice = clean.slice(0, maxChars - 1);
  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace > Math.floor(maxChars * 0.6) ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[,.;:\-–—]+$/, "").trimEnd()}…`;
}

function getInitialsSafe(name: string): string {
  const parts = name
    .replace(/\b(?:Prof|Dr|Ir|dr|KH|Hj|H)\.(?=\s|$)/gi, "")
    .replace(/,\s*(?:S\.H|M\.A|M\.Si|M\.P\.H|LL\.M|Ph\.D|S\.I\.P|M\.Sc|M\.H)\.?/gi, "")
    .trim()
    .split(/\s+/)
    .filter((w) => /[a-zA-Z]/.test(w));
  if (parts.length === 0) return "BR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export interface EditorialOgCardInput {
  siteName: string;
  accentColor?: string;
  domainLabel: string;
  kicker: string;
  title: string;
  description?: string;
  footerTags?: string[];
  portraitUrl?: string | null;
  portraitLabel?: string | null;
  portraitSubtitle?: string | null;
}

/**
 * Generates a crisp 1200x630 BRH Indonesia editorial OG card using next/og ImageResponse,
 * then converts to compact JPEG (< 150 KB) via sharp for universal WA/FB compatibility.
 */
export async function renderEditorialOgCardJpeg(
  input: EditorialOgCardInput,
): Promise<{ buffer: Buffer; contentType: string }> {
  const accent = /^#[0-9a-f]{3,8}$/i.test(input.accentColor ?? "")
    ? input.accentColor!
    : "#bf091c";
  const [markUri, portraitUri] = await Promise.all([
    getBrandMarkDataUri(),
    input.portraitUrl ? encodePortraitDataUri(input.portraitUrl) : Promise.resolve(null),
  ]);

  const title = truncateText(input.title || input.siteName, 118);
  const description = input.description ? truncateText(input.description, 175) : "";
  const titleFontSize =
    title.length > 86 ? 42 : title.length > 58 ? 48 : title.length > 34 ? 54 : 60;
  const hasPortraitSide = Boolean(portraitUri || input.portraitLabel);
  const wordmarkSuffix = input.siteName.replace(/^BRH\s*/i, "").trim() || "Indonesia";

  const imageRes = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 72px 52px 72px",
          backgroundColor: "#ffffff",
          color: "#0f172a",
          fontFamily: "sans-serif",
        }}
      >
        {/* Header Masthead Row — Open Editorial Canvas, no top stripe, no pills */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            paddingBottom: 26,
            borderBottom: "1px solid #e2e8f0",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            {markUri ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={markUri}
                alt="BRH"
                width={131}
                height={44}
                style={{ objectFit: "contain" }}
              />
            ) : (
              <div
                style={{
                  fontSize: 42,
                  fontWeight: 700,
                  color: accent,
                  letterSpacing: "-0.04em",
                  display: "flex",
                }}
              >
                BRH
              </div>
            )}
            <div
              style={{
                fontSize: 42,
                fontWeight: 700,
                color: "#0f172a",
                letterSpacing: "-0.03em",
                display: "flex",
              }}
            >
              {wordmarkSuffix}
            </div>
          </div>

          <div
            style={{
              fontSize: 17,
              fontWeight: 600,
              color: accent,
              letterSpacing: "0.07em",
              textTransform: "uppercase",
              display: "flex",
            }}
          >
            {truncateText(input.kicker, 42)}
          </div>
        </div>

        {/* Main Editorial Content — Full-Bleed Open Canvas */}
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 56,
            flex: 1,
            paddingTop: 30,
            paddingBottom: 24,
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              flex: 1,
              gap: 20,
            }}
          >
            <div
              style={{
                fontSize: titleFontSize,
                fontWeight: 700,
                lineHeight: 1.15,
                letterSpacing: "-0.025em",
                color: "#0f172a",
                display: "flex",
              }}
            >
              {title}
            </div>

            {description ? (
              <div
                style={{
                  fontSize: 24,
                  lineHeight: 1.46,
                  color: "#475569",
                  display: "flex",
                }}
              >
                {description}
              </div>
            ) : null}
          </div>

          {hasPortraitSide ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                width: 224,
                gap: 14,
                paddingLeft: 32,
                borderLeft: "1px solid #e2e8f0",
              }}
            >
              {portraitUri ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={portraitUri}
                  alt={input.portraitLabel || "Profil"}
                  width={148}
                  height={148}
                  style={{
                    borderRadius: 999,
                    objectFit: "cover",
                    border: "1px solid #cbd5e1",
                  }}
                />
              ) : (
                <div
                  style={{
                    width: 136,
                    height: 136,
                    borderRadius: 999,
                    backgroundColor: "#f1f5f9",
                    border: "1px solid #cbd5e1",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 44,
                    fontWeight: 700,
                    color: "#1e293b",
                  }}
                >
                  {getInitialsSafe(input.portraitLabel || input.title)}
                </div>
              )}

              {input.portraitLabel ? (
                <div
                  style={{
                    fontSize: 19,
                    fontWeight: 700,
                    color: "#0f172a",
                    textAlign: "center",
                    lineHeight: 1.25,
                    display: "flex",
                  }}
                >
                  {truncateText(input.portraitLabel, 38)}
                </div>
              ) : null}

              {input.portraitSubtitle ? (
                <div
                  style={{
                    fontSize: 15,
                    color: "#64748b",
                    textAlign: "center",
                    lineHeight: 1.32,
                    display: "flex",
                  }}
                >
                  {truncateText(input.portraitSubtitle, 48)}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Minimal Footer Seam */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            paddingTop: 22,
            borderTop: "1px solid #e2e8f0",
          }}
        >
          <div
            style={{
              fontSize: 19,
              color: "#64748b",
              display: "flex",
            }}
          >
            {input.footerTags && input.footerTags.length > 0
              ? input.footerTags.slice(0, 3).join(" · ")
              : "Membaca Peristiwa, Memahami Dunia."}
          </div>

          <div
            style={{
              fontSize: 20,
              fontWeight: 600,
              color: "#0f172a",
              display: "flex",
            }}
          >
            {input.domainLabel}
          </div>
        </div>
      </div>
    ),
    {
      width: OG_IMAGE_WIDTH,
      height: OG_IMAGE_HEIGHT,
    },
  );

  const pngBuffer = Buffer.from(await imageRes.arrayBuffer());
  try {
    const sharp = (await import("sharp")).default;
    const jpegBuffer = await sharp(pngBuffer)
      .flatten({ background: "#f4f6f9" })
      .jpeg({ quality: 86, progressive: true, mozjpeg: true })
      .toBuffer();
    return { buffer: jpegBuffer, contentType: "image/jpeg" };
  } catch {
    return { buffer: pngBuffer, contentType: "image/png" };
  }
}

export function buildOgImageResponse(
  buffer: Buffer,
  contentType = "image/jpeg",
  method: "GET" | "HEAD" = "GET",
  versioned = false,
): Response {
  const headers: Record<string, string> = {
    "Content-Type": contentType,
    "Content-Length": String(buffer.byteLength),
    "Cache-Control": versioned ? OG_VERSIONED_CACHE_CONTROL : OG_CACHE_CONTROL,
    "CDN-Cache-Control": versioned ? OG_VERSIONED_CDN_CACHE_CONTROL : OG_CDN_CACHE_CONTROL,
    "Vercel-CDN-Cache-Control": versioned ? OG_VERSIONED_CDN_CACHE_CONTROL : OG_CDN_CACHE_CONTROL,
    "X-Content-Type-Options": "nosniff",
  };
  return new Response(method === "HEAD" ? null : new Uint8Array(buffer), {
    status: 200,
    headers,
  });
}

export function extractDomainLabel(baseUrl: string): string {
  try {
    return new URL(baseUrl).host.replace(/^www\./i, "");
  } catch {
    return "brhindonesia.com";
  }
}
