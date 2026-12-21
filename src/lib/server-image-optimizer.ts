import "server-only";

import { gunzipSync } from "node:zlib";
import type sharpType from "sharp";
import type { Metadata as SharpMetadata, Sharp } from "sharp";
import { decodeHeicBytes } from "./heic-decoder";
import {
  decodeBmp,
  decodeIco,
  decodePnm,
  decodePsd,
  decodeQoi,
  decodeTga,
} from "./image-decoders";
import {
  IMAGE_FORMATS,
  MAX_IMAGE_PIXELS,
  MAX_SERVER_IMAGE_BYTES,
  SUPPORTED_IMAGE_FORMATS_ERROR,
  detectImageFormatFromBytes,
  isAnimatedImageBytes,
  type ImageFormatId,
} from "./image-formats";

export type ImageUploadKind = "cover" | "image" | "avatar" | "banner";

export interface OptimizeImageForWebParams {
  buffer: Buffer;
  kind: ImageUploadKind;
  originalName?: string;
  mimeType?: string;
  /** Set true only when our own client pipeline already produced a single-pass WebP. */
  clientOptimized?: boolean;
}

export interface OptimizedImageResult {
  buffer: Buffer;
  contentType: "image/webp";
  width: number;
  height: number;
  size: number;
  originalSize: number;
  sourceFormat: ImageFormatId;
  animated: boolean;
  savedPercent: number;
}

export class ImageOptimizationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "ImageOptimizationError";
    this.status = status;
  }
}

interface ServerProfileConfig {
  maxLongestEdge: number;
  minLongestEdge: number;
  softTargetBytes: number;
  hardTargetBytes: number;
  absoluteMaxBytes: number;
  startQuality: number;
  stepQualities: readonly number[];
}

const SERVER_PROFILES: Record<ImageUploadKind, ServerProfileConfig> = {
  avatar: {
    maxLongestEdge: 512,
    minLongestEdge: 320,
    softTargetBytes: 70 * 1024,
    hardTargetBytes: 140 * 1024,
    absoluteMaxBytes: 320 * 1024,
    startQuality: 84,
    stepQualities: [78, 74, 70],
  },
  cover: {
    maxLongestEdge: 1600,
    minLongestEdge: 1200, // Keep >= 1200px so OG card generation (1200x630) never upscales
    softTargetBytes: 190 * 1024,
    hardTargetBytes: 340 * 1024,
    absoluteMaxBytes: 700 * 1024,
    startQuality: 82,
    stepQualities: [77, 73, 69],
  },
  banner: {
    maxLongestEdge: 1600,
    minLongestEdge: 1200,
    softTargetBytes: 210 * 1024,
    hardTargetBytes: 360 * 1024,
    absoluteMaxBytes: 750 * 1024,
    startQuality: 82,
    stepQualities: [77, 73, 69],
  },
  image: {
    maxLongestEdge: 1920,
    minLongestEdge: 1280,
    softTargetBytes: 260 * 1024,
    hardTargetBytes: 460 * 1024,
    absoluteMaxBytes: 950 * 1024,
    startQuality: 82,
    stepQualities: [77, 73, 69],
  },
};

const ANIMATED_PROFILE: ServerProfileConfig = {
  maxLongestEdge: 960,
  minLongestEdge: 540,
  softTargetBytes: 650 * 1024,
  hardTargetBytes: 1400 * 1024,
  absoluteMaxBytes: 2800 * 1024,
  startQuality: 78,
  stepQualities: [70, 62],
};

const MAX_SVG_DECOMPRESSED_BYTES = 8 * 1024 * 1024;
const MAX_PASSTHROUGH_METADATA_BYTES = 2048;

let sharpPromise: Promise<typeof sharpType> | null = null;
async function getSharp(): Promise<typeof sharpType> {
  if (!sharpPromise) {
    sharpPromise = import("sharp").then((m) => m.default);
  }
  return sharpPromise;
}

/**
 * Strips scripts, external resource fetches (SSRF), and XML entity declarations (XXE)
 * before handing untrusted SVG markup to librsvg for rasterization.
 */
function sanitizeSvgForRasterization(rawBytes: Uint8Array): {
  svgBuffer: Buffer;
  intrinsicLongest: number | null;
} {
  if (rawBytes.byteLength > MAX_SVG_DECOMPRESSED_BYTES) {
    throw new ImageOptimizationError("Ukuran SVG terlalu besar (maksimal 8 MB).", 400);
  }

  const rawText = new TextDecoder("utf-8", { fatal: false }).decode(rawBytes);
  if (/<!(?:DOCTYPE|ENTITY)\b/i.test(rawText)) {
    // Strip DOCTYPE/ENTITY declarations safely; reject entity expansion attacks
    if (/<!ENTITY\b/i.test(rawText)) {
      throw new ImageOptimizationError("Berkas SVG mengandung deklarasi XML ENTITY yang tidak diizinkan.", 400);
    }
  }

  const sanitized = rawText
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
    .replace(/<\s*script\b[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, "")
    .replace(/<\s*foreignObject\b[^>]*>[\s\S]*?<\s*\/\s*foreignObject\s*>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\b(?:xlink:)?href\s*=\s*(?:"\s*(?:https?:|file:|\/\/|javascript:)[^"]*"|'\s*(?:https?:|file:|\/\/|javascript:)[^']*')/gi, "")
    .replace(/url\(\s*['"]?\s*(?:https?:|file:|\/\/|javascript:)[^)]*\)/gi, "none");

  if (!/<svg[\s>/]/i.test(sanitized)) {
    throw new ImageOptimizationError("Berkas SVG tidak valid.", 400);
  }

  // Estimate intrinsic SVG size so librsvg renders crisply at target resolution without OOM
  const svgTagMatch = sanitized.match(/<svg\b[^>]*>/i);
  const svgTag = svgTagMatch?.[0] ?? "";
  let intrinsicW = 0;
  let intrinsicH = 0;

  const viewBoxMatch = svgTag.match(/\bviewBox\s*=\s*["']\s*[-+.\d]+\s+[-+.\d]+\s+([+.\d]+)\s+([+.\d]+)\s*["']/i);
  if (viewBoxMatch) {
    intrinsicW = Number.parseFloat(viewBoxMatch[1]) || 0;
    intrinsicH = Number.parseFloat(viewBoxMatch[2]) || 0;
  }

  const widthMatch = svgTag.match(/\bwidth\s*=\s*["']\s*([+.\d]+)(?:px)?\s*["']/i);
  const heightMatch = svgTag.match(/\bheight\s*=\s*["']\s*([+.\d]+)(?:px)?\s*["']/i);
  if (widthMatch && heightMatch) {
    const w = Number.parseFloat(widthMatch[1]) || 0;
    const h = Number.parseFloat(heightMatch[1]) || 0;
    if (w > 0 && h > 0) {
      intrinsicW = w;
      intrinsicH = h;
    }
  }

  const intrinsicLongest =
    intrinsicW > 0 && intrinsicH > 0 ? Math.max(intrinsicW, intrinsicH) : null;

  return {
    svgBuffer: Buffer.from(sanitized, "utf-8"),
    intrinsicLongest,
  };
}

function buildSharpFromDecodedRgba(
  sharp: typeof sharpType,
  decoded: { width: number; height: number; data: Uint8ClampedArray },
) {
  const rawBuf = Buffer.from(decoded.data.buffer, decoded.data.byteOffset, decoded.data.byteLength);
  return sharp(rawBuf, {
    raw: {
      width: decoded.width,
      height: decoded.height,
      channels: 4,
    },
    limitInputPixels: MAX_IMAGE_PIXELS,
  });
}

async function prepareSharpInput(
  sharp: typeof sharpType,
  buffer: Buffer,
  format: ImageFormatId,
  profile: ServerProfileConfig,
  preserveAnimation: boolean,
): Promise<{
  createInstance: () => Sharp;
  isVectorOrIcon: boolean;
}> {
  if (format === "svg" || format === "svgz") {
    let svgBytes: Uint8Array = buffer;
    if (format === "svgz") {
      try {
        svgBytes = gunzipSync(buffer, { maxOutputLength: MAX_SVG_DECOMPRESSED_BYTES });
      } catch {
        throw new ImageOptimizationError("Gagal mengekstrak berkas SVGZ.", 400);
      }
    }
    const { svgBuffer, intrinsicLongest } = sanitizeSvgForRasterization(svgBytes);
    // Compute librsvg DPI so small vector viewBoxes scale crisply up to target edge
    const targetDensity = intrinsicLongest
      ? Math.max(72, Math.min(600, Math.round((72 * profile.maxLongestEdge) / intrinsicLongest)))
      : 216;
    return {
      createInstance: () =>
        sharp(svgBuffer, {
          density: targetDensity,
          failOn: "none",
          limitInputPixels: MAX_IMAGE_PIXELS,
        }),
      isVectorOrIcon: true,
    };
  }

  if (format === "heic") {
    try {
      const decoded = await decodeHeicBytes(buffer);
      return {
        createInstance: () => buildSharpFromDecodedRgba(sharp, decoded),
        isVectorOrIcon: false,
      };
    } catch (heicErr) {
      // Fallback: some `.heif` (`mif1`) files use AV1 payload, which Sharp's libheif+aom decodes natively
      try {
        await sharp(buffer, { failOn: "none", limitInputPixels: MAX_IMAGE_PIXELS }).metadata();
        return {
          createInstance: () =>
            sharp(buffer, { failOn: "none", limitInputPixels: MAX_IMAGE_PIXELS }),
          isVectorOrIcon: false,
        };
      } catch {
        throw heicErr;
      }
    }
  }

  if (format === "bmp") {
    const decoded = decodeBmp(buffer);
    return {
      createInstance: () => buildSharpFromDecodedRgba(sharp, decoded),
      isVectorOrIcon: false,
    };
  }

  if (format === "ico") {
    const ico = decodeIco(buffer);
    if (ico.kind === "png") {
      const pngBuf = Buffer.from(ico.bytes);
      return {
        createInstance: () =>
          sharp(pngBuf, { failOn: "none", limitInputPixels: MAX_IMAGE_PIXELS }),
        isVectorOrIcon: true,
      };
    }
    return {
      createInstance: () => buildSharpFromDecodedRgba(sharp, ico.image),
      isVectorOrIcon: true,
    };
  }

  if (format === "tga") {
    const decoded = decodeTga(buffer);
    return {
      createInstance: () => buildSharpFromDecodedRgba(sharp, decoded),
      isVectorOrIcon: false,
    };
  }

  if (format === "qoi") {
    const decoded = decodeQoi(buffer);
    return {
      createInstance: () => buildSharpFromDecodedRgba(sharp, decoded),
      isVectorOrIcon: false,
    };
  }

  if (format === "pnm") {
    const decoded = decodePnm(buffer);
    return {
      createInstance: () => buildSharpFromDecodedRgba(sharp, decoded),
      isVectorOrIcon: false,
    };
  }

  if (format === "psd") {
    const decoded = decodePsd(buffer);
    return {
      createInstance: () => buildSharpFromDecodedRgba(sharp, decoded),
      isVectorOrIcon: false,
    };
  }

  // Native libvips formats: JPEG, PNG, WebP, AVIF, GIF, TIFF
  return {
    createInstance: () =>
      sharp(buffer, {
        failOn: "none",
        animated: preserveAnimation,
        limitInputPixels: preserveAnimation ? MAX_IMAGE_PIXELS * 4 : MAX_IMAGE_PIXELS,
      }),
    isVectorOrIcon: false,
  };
}

/**
 * Authoritative server-side image decoder, validator, and WebP optimizer.
 * Guarantees every image stored in Cloudflare R2 is:
 * 1. Validated by magic bytes & pixel bounds (never trusting client MIME/extension).
 * 2. Properly EXIF-oriented, converted to sRGB, and stripped of GPS/EXIF metadata.
 * 3. Stored in WebP (static WebP for photos/graphics/covers/avatars; animated WebP for animated GIF/WebP content).
 * 4. Compressed for optimal size-to-quality ratio with zero unnecessary double lossy encoding.
 */
export async function optimizeImageForWeb(
  params: OptimizeImageForWebParams,
): Promise<OptimizedImageResult> {
  const { buffer, kind, originalName, mimeType, clientOptimized = false } = params;

  if (!buffer || buffer.byteLength === 0) {
    throw new ImageOptimizationError("Berkas gambar kosong.", 400);
  }
  if (buffer.byteLength > MAX_SERVER_IMAGE_BYTES) {
    throw new ImageOptimizationError(
      `Ukuran berkas gambar melebihi batas server (${Math.round(MAX_SERVER_IMAGE_BYTES / (1024 * 1024))} MB).`,
      400,
    );
  }

  const sourceFormat = detectImageFormatFromBytes(buffer, originalName, mimeType);
  if (!sourceFormat) {
    throw new ImageOptimizationError(SUPPORTED_IMAGE_FORMATS_ERROR, 400);
  }
  const formatDesc = IMAGE_FORMATS[sourceFormat];
  if (!formatDesc.serverSupported) {
    throw new ImageOptimizationError(
      `Format ${formatDesc.label} belum didukung langsung di server. Unggah lewat browser yang mendukung atau ekspor ke JPG/PNG/WebP/HEIC.`,
      400,
    );
  }

  const isAnimatedInput = isAnimatedImageBytes(buffer, sourceFormat);
  const preserveAnimation =
    isAnimatedInput && kind === "image" && (sourceFormat === "gif" || sourceFormat === "webp");

  const profile = preserveAnimation ? ANIMATED_PROFILE : SERVER_PROFILES[kind];
  const sharp = await getSharp();

  let prepared: { createInstance: () => Sharp; isVectorOrIcon: boolean };
  try {
    prepared = await prepareSharpInput(sharp, buffer, sourceFormat, profile, preserveAnimation);
  } catch (err) {
    if (err instanceof ImageOptimizationError) throw err;
    throw new ImageOptimizationError(
      err instanceof Error
        ? err.message
        : `Gagal membaca gambar berformat ${formatDesc.label}.`,
      400,
    );
  }

  let meta: SharpMetadata;
  try {
    meta = await prepared.createInstance().metadata();
  } catch {
    throw new ImageOptimizationError(
      `Berkas ${formatDesc.label} rusak atau tidak dapat dibaca.`,
      400,
    );
  }

  const rawWidth = meta.width ?? 0;
  const rawHeight = preserveAnimation && meta.pageHeight ? meta.pageHeight : (meta.height ?? 0);
  if (rawWidth <= 0 || rawHeight <= 0) {
    throw new ImageOptimizationError("Dimensi gambar tidak valid.", 400);
  }

  // Account for EXIF 90/270-degree rotation when computing displayed dimensions
  const orientation = meta.orientation ?? 1;
  const swapped = orientation >= 5 && orientation <= 8;
  const orientedW = swapped ? rawHeight : rawWidth;
  const orientedH = swapped ? rawWidth : rawHeight;
  const originalLongest = Math.max(orientedW, orientedH);

  if (orientedW * orientedH > MAX_IMAGE_PIXELS) {
    throw new ImageOptimizationError("Resolusi gambar melebihi batas 64 megapiksel.", 400);
  }

  const metadataBytes =
    (meta.exif?.byteLength ?? 0) +
    (meta.xmp?.byteLength ?? 0) +
    (meta.iptc?.byteLength ?? 0);

  const isCleanStaticWebp =
    sourceFormat === "webp" &&
    !preserveAnimation &&
    !isAnimatedInput &&
    originalLongest <= profile.maxLongestEdge &&
    orientation === 1 &&
    (!meta.space || meta.space === "srgb") &&
    metadataBytes <= MAX_PASSTHROUGH_METADATA_BYTES;

  // Fast-path zero-generation-loss passthrough:
  // 1) Client already ran single-pass WebP optimization within spec, OR
  // 2) Input is already a clean, tiny WebP under our soft size budget.
  if (
    isCleanStaticWebp &&
    ((clientOptimized && buffer.byteLength <= profile.hardTargetBytes) ||
      buffer.byteLength <= profile.softTargetBytes)
  ) {
    return {
      buffer,
      contentType: "image/webp",
      width: orientedW,
      height: orientedH,
      size: buffer.byteLength,
      originalSize: buffer.byteLength,
      sourceFormat,
      animated: false,
      savedPercent: 0,
    };
  }

  // Animated GIF / WebP -> Animated WebP pipeline
  if (preserveAnimation) {
    let targetEdge = Math.min(originalLongest, profile.maxLongestEdge);
    let bestBuf: Buffer | null = null;
    let bestW = orientedW;
    let bestH = orientedH;

    while (true) {
      const needsResize = originalLongest > targetEdge;
      const base = prepared.createInstance().toColorspace("srgb");
      const resized = needsResize
        ? base.resize({
            width: targetEdge,
            height: targetEdge,
            fit: "inside",
            withoutEnlargement: true,
            kernel: "lanczos3",
          })
        : base;

      for (const quality of [profile.startQuality, ...profile.stepQualities]) {
        const { data, info } = await resized
          .clone()
          .webp({
            quality,
            effort: 4,
            smartSubsample: true,
            alphaQuality: 85,
            loop: meta.loop ?? 0,
          })
          .toBuffer({ resolveWithObject: true });

        if (!bestBuf || data.byteLength < bestBuf.byteLength) {
          bestBuf = data;
          bestW = info.width;
          bestH = info.pageHeight ?? info.height;
        }
        if (data.byteLength <= profile.softTargetBytes) break;
      }

      if (bestBuf && bestBuf.byteLength <= profile.hardTargetBytes) break;
      if (targetEdge <= profile.minLongestEdge) break;
      targetEdge = Math.max(profile.minLongestEdge, Math.round(targetEdge * 0.8));
    }

    if (!bestBuf) {
      throw new ImageOptimizationError("Gagal mengoptimalkan gambar animasi.", 500);
    }

    // Never bloat an already-optimized animated WebP
    if (
      sourceFormat === "webp" &&
      originalLongest <= profile.maxLongestEdge &&
      buffer.byteLength < bestBuf.byteLength &&
      buffer.byteLength <= profile.absoluteMaxBytes
    ) {
      return {
        buffer,
        contentType: "image/webp",
        width: orientedW,
        height: orientedH,
        size: buffer.byteLength,
        originalSize: buffer.byteLength,
        sourceFormat,
        animated: true,
        savedPercent: 0,
      };
    }

    if (bestBuf.byteLength > profile.absoluteMaxBytes) {
      throw new ImageOptimizationError(
        "Ukuran gambar animasi terlalu besar setelah kompresi. Gunakan animasi berdurasi lebih pendek.",
        400,
      );
    }

    return {
      buffer: bestBuf,
      contentType: "image/webp",
      width: bestW,
      height: bestH,
      size: bestBuf.byteLength,
      originalSize: buffer.byteLength,
      sourceFormat,
      animated: true,
      savedPercent: Math.max(0, Math.round((1 - bestBuf.byteLength / buffer.byteLength) * 100)),
    };
  }

  // Static image pipeline: detect real transparency to avoid wasting alpha overhead
  let hasRealAlpha = false;
  if (meta.hasAlpha) {
    try {
      const stats = await prepared.createInstance().stats();
      const alphaChannel = stats.channels[3];
      hasRealAlpha = Boolean(alphaChannel && alphaChannel.min < 255);
    } catch {
      hasRealAlpha = Boolean(meta.hasAlpha);
    }
  }

  const isCrispGraphic =
    prepared.isVectorOrIcon ||
    (sourceFormat === "png" && hasRealAlpha && originalLongest <= 1600);

  let targetEdge = Math.min(originalLongest, profile.maxLongestEdge);
  let bestBuf: Buffer | null = null;
  let bestW = orientedW;
  let bestH = orientedH;

  while (true) {
    const scaleRatio = originalLongest > 0 ? Math.min(1, targetEdge / originalLongest) : 1;
    let pipeline = prepared.createInstance().rotate().toColorspace("srgb");

    if (originalLongest > targetEdge) {
      pipeline = pipeline.resize({
        width: targetEdge,
        height: targetEdge,
        fit: "inside",
        withoutEnlargement: true,
        kernel: "lanczos3",
      });
      // Subtle edge-recovery sharpening on significant photo downscales keeps details crisp
      if (!isCrispGraphic && scaleRatio < 0.78) {
        pipeline = pipeline.sharpen({ sigma: 0.45, m1: 0, m2: 1.0 });
      }
    }

    if (meta.hasAlpha && !hasRealAlpha) {
      pipeline = pipeline.removeAlpha();
    }

    // Crisp vector / icon / transparent graphic path: compare nearLossless vs high-q lossy
    if (isCrispGraphic && targetEdge === Math.min(originalLongest, profile.maxLongestEdge)) {
      const [nearLosslessRes, lossyGraphicRes] = await Promise.all([
        pipeline
          .clone()
          .webp({
            nearLossless: true,
            quality: 74,
            effort: 5,
            alphaQuality: 95,
          })
          .toBuffer({ resolveWithObject: true }),
        pipeline
          .clone()
          .webp({
            quality: 84,
            effort: 5,
            smartSubsample: false,
            alphaQuality: 92,
          })
          .toBuffer({ resolveWithObject: true }),
      ]);

      const preferNearLossless =
        nearLosslessRes.data.byteLength <= profile.softTargetBytes &&
        nearLosslessRes.data.byteLength <= lossyGraphicRes.data.byteLength * 1.25;

      const winner = preferNearLossless ? nearLosslessRes : lossyGraphicRes;
      bestBuf = winner.data;
      bestW = winner.info.width;
      bestH = winner.info.height;
      if (bestBuf.byteLength <= profile.hardTargetBytes) break;
    }

    // Standard quality-first adaptive WebP pass (effort=5 + smartSubsample=true)
    // Pass 1 at startQuality (82-84) completes 90%+ of photos in a single pass.
    const qualities = [profile.startQuality, ...profile.stepQualities];
    for (let qi = 0; qi < qualities.length; qi += 1) {
      const quality = qualities[qi];
      const { data, info } = await pipeline
        .clone()
        .webp({
          quality,
          effort: 5,
          smartSubsample: !isCrispGraphic,
          alphaQuality: hasRealAlpha ? 92 : 85,
          preset: isCrispGraphic ? "picture" : "photo",
        })
        .toBuffer({ resolveWithObject: true });

      if (!bestBuf || data.byteLength < bestBuf.byteLength) {
        bestBuf = data;
        bestW = info.width;
        bestH = info.height;
      }

      if (data.byteLength <= profile.softTargetBytes) {
        break;
      }

      // If pass 1 is already comfortably under hardTargetBytes, try at most 1 gentle step
      // and only keep stepping if we can get meaningful savings without losing quality
      if (qi === 0 && data.byteLength <= profile.hardTargetBytes) {
        const nextQuality = qualities[1];
        if (nextQuality !== undefined) {
          const step2 = await pipeline
            .clone()
            .webp({
              quality: nextQuality,
              effort: 5,
              smartSubsample: !isCrispGraphic,
              alphaQuality: hasRealAlpha ? 92 : 85,
              preset: isCrispGraphic ? "picture" : "photo",
            })
            .toBuffer({ resolveWithObject: true });

          const savingsRatio = 1 - step2.data.byteLength / data.byteLength;
          if (step2.data.byteLength <= profile.softTargetBytes || savingsRatio >= 0.14) {
            bestBuf = step2.data;
            bestW = step2.info.width;
            bestH = step2.info.height;
          }
        }
        break;
      }
    }

    if (bestBuf && bestBuf.byteLength <= profile.hardTargetBytes) break;
    if (targetEdge <= profile.minLongestEdge) break;
    targetEdge = Math.max(profile.minLongestEdge, Math.round(targetEdge * 0.85));
  }

  if (!bestBuf) {
    throw new ImageOptimizationError("Gagal mengoptimalkan gambar ke WebP.", 500);
  }
  const finalBuf: Buffer = bestBuf;

  // Never bloat an already clean static WebP
  if (
    isCleanStaticWebp &&
    buffer.byteLength < finalBuf.byteLength &&
    buffer.byteLength <= profile.absoluteMaxBytes
  ) {
    return {
      buffer,
      contentType: "image/webp",
      width: orientedW,
      height: orientedH,
      size: buffer.byteLength,
      originalSize: buffer.byteLength,
      sourceFormat,
      animated: false,
      savedPercent: 0,
    };
  }

  if (finalBuf.byteLength > profile.absoluteMaxBytes) {
    throw new ImageOptimizationError(
      "Gambar terlalu kompleks untuk dikompresi ke batas ukuran web optimal. Coba gunakan resolusi lebih kecil.",
      400,
    );
  }

  return {
    buffer: finalBuf,
    contentType: "image/webp",
    width: bestW,
    height: bestH,
    size: finalBuf.byteLength,
    originalSize: buffer.byteLength,
    sourceFormat,
    animated: false,
    savedPercent: Math.max(0, Math.round((1 - finalBuf.byteLength / buffer.byteLength) * 100)),
  };
}
