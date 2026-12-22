"use client";

import type { DecodedRgbaImage } from "./image-decoders";
import {
  CLIENT_DIRECT_PASSTHROUGH_MAX_BYTES,
  CLIENT_LOSSLESS_STAGE_MAX_BYTES,
  IMAGE_FORMATS,
  MAX_CLIENT_UPLOAD_BYTES,
  MAX_IMAGE_PIXELS,
  MAX_IMAGE_SOURCE_BYTES,
  SUPPORTED_IMAGE_FORMATS_ERROR,
  detectImageFormatFromBytes,
  formatFileSize,
  isAnimatedImageBytes,
  type ImageFormatId,
} from "./image-formats";

export {
  IMAGE_FILE_ACCEPT,
  MEDIA_LIBRARY_FILE_ACCEPT,
  SUPPORTED_IMAGE_FORMATS_HINT,
  formatFileSize,
  isLikelyImageFile,
} from "./image-formats";

export type ImageCompressionProfile = "avatar" | "thumbnail" | "content";

export interface ImageCompressionResult {
  file: File;
  originalBytes: number;
  finalBytes: number;
  width: number;
  height: number;
  format: string;
  sourceFormat: ImageFormatId;
  sourceFormatLabel: string;
  savedPercent: number;
  /** True when the client already ran single-pass WebP optimization within profile bounds. */
  clientOptimized: boolean;
  /** True when the original/lossless file is passed for single-pass Sharp WebP encoding on the server. */
  deferredToServer: boolean;
  /** True when an animated GIF/WebP is preserved for animated WebP encoding on the server. */
  animated: boolean;
}

export interface CompressImageOptions {
  onProgress?: (stageLabel: string) => void;
}

interface ClientProfileConfig {
  maxLongestEdge: number;
  minLongestEdge: number;
  softTargetBytes: number;
  hardTargetBytes: number;
  maxUploadBytes: number;
  qualities: readonly number[];
}

const PROFILES: Record<ImageCompressionProfile, ClientProfileConfig> = {
  avatar: {
    maxLongestEdge: 512,
    minLongestEdge: 320,
    softTargetBytes: 70 * 1024,
    hardTargetBytes: 135 * 1024,
    maxUploadBytes: MAX_CLIENT_UPLOAD_BYTES,
    qualities: [0.86, 0.8, 0.74, 0.7],
  },
  thumbnail: {
    maxLongestEdge: 1600,
    minLongestEdge: 1200,
    softTargetBytes: 190 * 1024,
    hardTargetBytes: 330 * 1024,
    maxUploadBytes: MAX_CLIENT_UPLOAD_BYTES,
    qualities: [0.86, 0.81, 0.76, 0.71],
  },
  content: {
    maxLongestEdge: 1920,
    minLongestEdge: 1280,
    softTargetBytes: 260 * 1024,
    hardTargetBytes: 450 * 1024,
    maxUploadBytes: MAX_CLIENT_UPLOAD_BYTES,
    qualities: [0.86, 0.81, 0.76, 0.71],
  },
};

const DIMENSION_STEP = 0.85;

function outputFileName(name: string, ext: ".webp" | ".png" | ".jpg"): string {
  const base =
    name
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "image";
  return `${base}${ext}`;
}

function scaledDimensions(width: number, height: number, longestEdge: number) {
  const currentLongest = Math.max(width, height);
  if (currentLongest <= longestEdge) return { width, height };
  const scale = longestEdge / currentLongest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function isSlowMeteredConnection(): boolean {
  if (typeof navigator === "undefined") return false;
  const conn = (navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  }).connection;
  if (!conn) return false;
  return Boolean(
    conn.saveData || conn.effectiveType === "slow-2g" || conn.effectiveType === "2g",
  );
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: "image/webp" | "image/png" | "image/jpeg",
  quality?: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mime, quality);
  });
}

/**
 * Progressive multi-step downscaling (halving when scale < 0.5) prevents aliasing/blur
 * compared to single-step bilinear canvas resizing.
 */
function drawScaledHighQuality(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  destW: number,
  destH: number,
): HTMLCanvasElement {
  let curSource: CanvasImageSource = source;
  let curW = srcW;
  let curH = srcH;
  const tempCanvases: HTMLCanvasElement[] = [];

  try {
    while (curW * 0.5 > destW && curH * 0.5 > destH) {
      const nextW = Math.max(destW, Math.round(curW * 0.5));
      const nextH = Math.max(destH, Math.round(curH * 0.5));
      const stepCanvas = document.createElement("canvas");
      stepCanvas.width = nextW;
      stepCanvas.height = nextH;
      const stepCtx = stepCanvas.getContext("2d", { alpha: true });
      if (!stepCtx) break;
      stepCtx.imageSmoothingEnabled = true;
      stepCtx.imageSmoothingQuality = "high";
      stepCtx.drawImage(curSource, 0, 0, nextW, nextH);
      tempCanvases.push(stepCanvas);
      curSource = stepCanvas;
      curW = nextW;
      curH = nextH;
    }

    const out = document.createElement("canvas");
    out.width = destW;
    out.height = destH;
    const ctx = out.getContext("2d", { alpha: true });
    if (!ctx) {
      throw new Error("Canvas browser tidak tersedia.");
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(curSource, 0, 0, destW, destH);
    return out;
  } finally {
    for (const c of tempCanvases) {
      c.width = 0;
      c.height = 0;
    }
  }
}

function rgbaToCanvas(decoded: DecodedRgbaImage): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = decoded.width;
  canvas.height = decoded.height;
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) throw new Error("Canvas browser tidak tersedia.");
  const clamped =
    decoded.data.buffer instanceof ArrayBuffer
      ? new Uint8ClampedArray(decoded.data.buffer, decoded.data.byteOffset, decoded.data.byteLength)
      : new Uint8ClampedArray(decoded.data);
  const imageData = new ImageData(clamped, decoded.width, decoded.height);
  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

function loadBlobViaHtmlImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Gambar tidak dapat dibaca oleh browser."));
    };
    img.src = url;
  });
}

async function gunzipBlobToSvgBlob(source: File): Promise<Blob> {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("Browser belum mendukung dekompresi SVGZ secara lokal.");
  }
  const stream = source.stream().pipeThrough(new DecompressionStream("gzip"));
  const text = await new Response(stream).text();
  return new Blob([text], { type: "image/svg+xml" });
}

async function renderSvgBlobToCanvas(
  svgBlob: Blob,
  maxLongestEdge: number,
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  const img = await loadBlobViaHtmlImage(svgBlob);
  const natW = img.naturalWidth || 1200;
  const natH = img.naturalHeight || 800;
  const ratio = natW / Math.max(1, natH);
  let targetW = natW;
  let targetH = natH;
  const longest = Math.max(natW, natH);
  // Render small vector icons/diagrams crisply up to target edge (max 2x upscale or maxLongestEdge)
  const desiredLongest = Math.min(maxLongestEdge, Math.max(longest, Math.min(maxLongestEdge, 1280)));
  if (longest !== desiredLongest) {
    if (natW >= natH) {
      targetW = desiredLongest;
      targetH = Math.max(1, Math.round(desiredLongest / ratio));
    } else {
      targetH = desiredLongest;
      targetW = Math.max(1, Math.round(desiredLongest * ratio));
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) throw new Error("Canvas browser tidak tersedia.");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, targetW, targetH);
  return { canvas, width: targetW, height: targetH };
}

async function decodeTiffInBrowser(bytes: Uint8Array): Promise<DecodedRgbaImage> {
  const utifMod = await import("utif2");
  const UTIF = utifMod.default ?? utifMod;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const arrayBuf: ArrayBuffer = copy.buffer;
  const ifds = UTIF.decode(arrayBuf);
  if (!ifds || ifds.length === 0) {
    throw new Error("Berkas TIFF tidak memiliki gambar.");
  }
  // Pick the largest IFD page (skip embedded thumbnails)
  let best = ifds[0];
  let bestArea = (best.width || 0) * (best.height || 0);
  for (const ifd of ifds) {
    const area = (ifd.width || 0) * (ifd.height || 0);
    if (area > bestArea) {
      bestArea = area;
      best = ifd;
    }
  }
  UTIF.decodeImage(arrayBuf, best);
  const width = best.width;
  const height = best.height;
  if (!width || !height || width * height > MAX_IMAGE_PIXELS) {
    throw new Error("Resolusi gambar TIFF tidak valid atau melebihi batas 64 megapiksel.");
  }
  const rgbaBytes = UTIF.toRGBA8(best);
  const data = new Uint8ClampedArray(rgbaBytes.buffer, rgbaBytes.byteOffset, rgbaBytes.byteLength);
  let hasAlpha = false;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 255) {
      hasAlpha = true;
      break;
    }
  }
  return { width, height, data, hasAlpha };
}

interface DecodedClientSource {
  source: CanvasImageSource;
  width: number;
  height: number;
  hasAlphaHint: boolean;
  cleanup: () => void;
}

async function decodeImageForClientCanvas(
  file: File,
  format: ImageFormatId,
  profile: ClientProfileConfig,
  onProgress?: (stage: string) => void,
): Promise<DecodedClientSource> {
  const formatDesc = IMAGE_FORMATS[format];

  // 1. SVG / SVGZ -> rasterize cleanly via sandboxed <img>
  if (format === "svg" || format === "svgz") {
    onProgress?.(`Merender ${formatDesc.label}...`);
    const svgBlob = format === "svgz" ? await gunzipBlobToSvgBlob(file) : file;
    const { canvas, width, height } = await renderSvgBlobToCanvas(svgBlob, profile.maxLongestEdge);
    return {
      source: canvas,
      width,
      height,
      hasAlphaHint: true,
      cleanup: () => {
        canvas.width = 0;
        canvas.height = 0;
      },
    };
  }

  // 2. Try native browser createImageBitmap FIRST (hardware-accelerated; also covers Safari HEIC/TIFF/JXL/JP2!)
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      if (bitmap.width > 0 && bitmap.height > 0) {
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          hasAlphaHint:
            format === "png" ||
            format === "webp" ||
            format === "avif" ||
            format === "gif" ||
            format === "ico",
          cleanup: () => bitmap.close(),
        };
      }
      bitmap.close();
    } catch {
      // Fall through to HTMLImageElement / lazy JS/WASM decoders
    }
  }

  // 3. Fallback native <img> for common formats (e.g. ICO/BMP/SVG in browsers where createImageBitmap rejects them)
  if (formatDesc.browserNativeCommon || format === "jp2" || format === "jxl") {
    try {
      const img = await loadBlobViaHtmlImage(file);
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        return {
          source: img,
          width: img.naturalWidth,
          height: img.naturalHeight,
          hasAlphaHint: format === "png" || format === "webp" || format === "gif" || format === "ico",
          cleanup: () => {},
        };
      }
    } catch {
      if (format === "jp2" || format === "jxl") {
        throw new Error(
          `Browser ini belum mendukung dekode ${formatDesc.label} secara langsung. Gunakan Safari/browser terbaru atau konversi ke JPG, PNG, WebP, atau HEIC.`,
        );
      }
    }
  }

  // 4. Lazy-loaded specialized decoders (0 KB loaded until actually needed!)
  onProgress?.(`Mengonversi ${formatDesc.label}...`);
  const fullBytes = new Uint8Array(await file.arrayBuffer());

  if (format === "heic") {
    const { decodeHeicBytes } = await import("./heic-decoder");
    const decoded = await decodeHeicBytes(fullBytes);
    const canvas = rgbaToCanvas(decoded);
    return {
      source: canvas,
      width: decoded.width,
      height: decoded.height,
      hasAlphaHint: decoded.hasAlpha,
      cleanup: () => {
        canvas.width = 0;
        canvas.height = 0;
      },
    };
  }

  if (format === "tiff") {
    const decoded = await decodeTiffInBrowser(fullBytes);
    const canvas = rgbaToCanvas(decoded);
    return {
      source: canvas,
      width: decoded.width,
      height: decoded.height,
      hasAlphaHint: decoded.hasAlpha,
      cleanup: () => {
        canvas.width = 0;
        canvas.height = 0;
      },
    };
  }

  const decoders = await import("./image-decoders");
  if (format === "bmp") {
    const decoded = decoders.decodeBmp(fullBytes);
    const canvas = rgbaToCanvas(decoded);
    return {
      source: canvas,
      width: decoded.width,
      height: decoded.height,
      hasAlphaHint: decoded.hasAlpha,
      cleanup: () => {
        canvas.width = 0;
        canvas.height = 0;
      },
    };
  }

  if (format === "ico") {
    const ico = decoders.decodeIco(fullBytes);
    if (ico.kind === "png") {
      const pngCopy = new Uint8Array(ico.bytes.byteLength);
      pngCopy.set(ico.bytes);
      const pngBlob = new Blob([pngCopy], { type: "image/png" });
      const img = await loadBlobViaHtmlImage(pngBlob);
      return {
        source: img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        hasAlphaHint: true,
        cleanup: () => {},
      };
    }
    const canvas = rgbaToCanvas(ico.image);
    return {
      source: canvas,
      width: ico.image.width,
      height: ico.image.height,
      hasAlphaHint: ico.image.hasAlpha,
      cleanup: () => {
        canvas.width = 0;
        canvas.height = 0;
      },
    };
  }

  if (format === "psd" || format === "tga" || format === "qoi" || format === "pnm") {
    const decoded =
      format === "psd"
        ? decoders.decodePsd(fullBytes)
        : format === "tga"
          ? decoders.decodeTga(fullBytes)
          : format === "qoi"
            ? decoders.decodeQoi(fullBytes)
            : decoders.decodePnm(fullBytes);
    const canvas = rgbaToCanvas(decoded);
    return {
      source: canvas,
      width: decoded.width,
      height: decoded.height,
      hasAlphaHint: decoded.hasAlpha,
      cleanup: () => {
        canvas.width = 0;
        canvas.height = 0;
      },
    };
  }

  throw new Error(`Gambar ${formatDesc.label} tidak dapat dibaca oleh browser.`);
}

async function probeBrowserNativeDimensions(
  file: File,
  format: ImageFormatId,
): Promise<{ width: number; height: number } | null> {
  if (format !== "svg" && typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
      const dims = { width: bmp.width, height: bmp.height };
      bmp.close();
      return dims;
    } catch {
      // Fall through
    }
  }
  try {
    const img = await loadBlobViaHtmlImage(file);
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      return { width: img.naturalWidth, height: img.naturalHeight };
    }
  } catch {
    // Ignore
  }
  return null;
}

/**
 * Prepares any supported image format (16+ format families / 30+ extensions) for fast preview
 * and optimal WebP upload to Cloudflare R2 with ZERO unnecessary double lossy compression.
 *
 * Strategy:
 * - Browser-native server-supported files <= 3.4 MB (on normal connections): pass straight through
 *   with 0 ms client lag so server Sharp (libvips Lanczos3 + effort=5 + smartSubsample) performs
 *   the single authoritative WebP encode with maximum perceptual quality.
 * - Animated GIF / WebP <= 3.4 MB for article body (`content`): pass straight through so server
 *   Sharp converts it directly into compact Animated WebP.
 * - Larger files (up to 35 MB), HEIC/TIFF/PSD/TGA/QOI/PNM/SVGZ/JXL/JP2, or slow metered 2G/Save-Data:
 *   decode lazily in browser (zero initial bundle overhead), downscale progressively, and emit
 *   either a lossless PNG (<= 3.1 MB for crisp graphics so Sharp does the only lossy encode) or a
 *   high-quality single-pass WebP (`clientOptimized: true` so the server validates & stores without re-encoding).
 */
export async function compressImage(
  source: File,
  profileName: ImageCompressionProfile,
  options?: CompressImageOptions,
): Promise<ImageCompressionResult> {
  if (source.size === 0) {
    throw new Error("Berkas gambar kosong.");
  }
  if (source.size > MAX_IMAGE_SOURCE_BYTES) {
    throw new Error(
      `Ukuran gambar sumber maksimal ${Math.round(MAX_IMAGE_SOURCE_BYTES / (1024 * 1024))} MB.`,
    );
  }

  // Sniff magic bytes cleanly (read at most 64 KB head + optional TGA footer)
  const headSlice = new Uint8Array(await source.slice(0, Math.min(source.size, 65536)).arrayBuffer());
  let sniffBytes = headSlice;
  if (source.size > 65536 && source.name.toLowerCase().endsWith(".tga")) {
    const tail = new Uint8Array(await source.slice(source.size - 26).arrayBuffer());
    const combined = new Uint8Array(headSlice.length + tail.length);
    combined.set(headSlice, 0);
    combined.set(tail, headSlice.length);
    sniffBytes = combined;
  }

  const format = detectImageFormatFromBytes(sniffBytes, source.name, source.type);
  if (!format) {
    throw new Error(SUPPORTED_IMAGE_FORMATS_ERROR);
  }
  const formatDesc = IMAGE_FORMATS[format];
  const profile = PROFILES[profileName];

  // Detect animation accurately (scan full file for small GIFs so frame 2 isn't missed after 64 KB)
  let isAnimated = false;
  if (formatDesc.supportsAnimation) {
    const animProbe =
      format === "gif" && source.size > 65536 && source.size <= CLIENT_DIRECT_PASSTHROUGH_MAX_BYTES
        ? new Uint8Array(await source.arrayBuffer())
        : headSlice;
    isAnimated = isAnimatedImageBytes(animProbe, format);
  }

  // Animated GIF / WebP in article body (`content`): preserve full animation via server Sharp -> Animated WebP
  if (isAnimated && profileName === "content" && (format === "gif" || format === "webp")) {
    if (source.size <= MAX_CLIENT_UPLOAD_BYTES) {
      const dims = await probeBrowserNativeDimensions(source, format);
      if (dims && dims.width * dims.height > MAX_IMAGE_PIXELS) {
        throw new Error("Resolusi gambar maksimal 64 megapiksel.");
      }
      return {
        file: source,
        originalBytes: source.size,
        finalBytes: source.size,
        width: dims?.width ?? 0,
        height: dims?.height ?? 0,
        format: format === "webp" ? "image/webp" : "image/gif",
        sourceFormat: format,
        sourceFormatLabel: `${formatDesc.label} animasi`,
        savedPercent: 0,
        clientOptimized: false,
        deferredToServer: true,
        animated: true,
      };
    }
    throw new Error(
      "Ukuran GIF/WebP animasi maksimal 850 KB agar animasi tetap terjaga dan lolos batas unggahan server. Perkecil durasi atau dimensi animasi terlebih dahulu.",
    );
  }

  // Zero-lag, zero-double-loss fast path: browser can preview natively & file fits safely under 750 KB
  const slowConnection = isSlowMeteredConnection();
  const canPassDirectlyToServer =
    formatDesc.serverSupported &&
    formatDesc.browserNativeCommon &&
    source.size <= CLIENT_DIRECT_PASSTHROUGH_MAX_BYTES &&
    !(slowConnection && source.size > 400 * 1024) &&
    !(isAnimated && profileName !== "content");

  if (canPassDirectlyToServer) {
    const dims = await probeBrowserNativeDimensions(source, format);
    if (dims) {
      if (dims.width * dims.height > MAX_IMAGE_PIXELS) {
        throw new Error("Resolusi gambar maksimal 64 megapiksel.");
      }
      const alreadyCompactWebp =
        format === "webp" &&
        source.size <= profile.softTargetBytes &&
        Math.max(dims.width, dims.height) <= profile.maxLongestEdge;

      return {
        file: source,
        originalBytes: source.size,
        finalBytes: source.size,
        width: dims.width,
        height: dims.height,
        format: source.type || formatDesc.mimes[0] || "image/webp",
        sourceFormat: format,
        sourceFormatLabel: formatDesc.label,
        savedPercent: 0,
        clientOptimized: alreadyCompactWebp,
        deferredToServer: !alreadyCompactWebp,
        animated: false,
      };
    }
    // If browser failed to probe a supposed native format (e.g., odd BMP/ICO/AVIF variant),
    // fall through to our full decode pipeline below!
  }

  // Client decode + progressive high-quality resize + optimal single-pass encoding
  const decoded = await decodeImageForClientCanvas(source, format, profile, options?.onProgress);

  try {
    if (decoded.width * decoded.height > MAX_IMAGE_PIXELS) {
      throw new Error("Resolusi gambar maksimal 64 megapiksel.");
    }

    const originalLongest = Math.max(decoded.width, decoded.height);
    let longestEdge = Math.min(originalLongest, profile.maxLongestEdge);

    // For crisp vectors/icons/avatars/small transparent graphics, try lossless PNG intermediate first
    // so server Sharp performs the single authoritative nearLossless/effort=5 WebP encode.
    const preferServerSinglePassLossless =
      formatDesc.isVectorOrIcon ||
      profileName === "avatar" ||
      (decoded.hasAlphaHint && originalLongest <= 1400);

    if (preferServerSinglePassLossless && !slowConnection) {
      options?.onProgress?.("Menyiapkan gambar...");
      const dims = scaledDimensions(decoded.width, decoded.height, longestEdge);
      const canvas = drawScaledHighQuality(decoded.source, decoded.width, decoded.height, dims.width, dims.height);
      const pngBlob = await canvasToBlob(canvas, "image/png");
      canvas.width = 0;
      canvas.height = 0;
      if (pngBlob && pngBlob.size <= CLIENT_LOSSLESS_STAGE_MAX_BYTES) {
        const pngFile = new File([pngBlob], outputFileName(source.name, ".png"), {
          type: "image/png",
          lastModified: Date.now(),
        });
        return {
          file: pngFile,
          originalBytes: source.size,
          finalBytes: pngFile.size,
          width: dims.width,
          height: dims.height,
          format: "image/png",
          sourceFormat: format,
          sourceFormatLabel: formatDesc.label,
          savedPercent: Math.max(0, Math.round((1 - pngFile.size / source.size) * 100)),
          clientOptimized: false,
          deferredToServer: true,
          animated: false,
        };
      }
    }

    options?.onProgress?.("Mengoptimalkan ke WebP...");
    let bestBlob: Blob | null = null;
    let bestMime: "image/webp" | "image/jpeg" = "image/webp";
    let bestWidth = decoded.width;
    let bestHeight = decoded.height;

    while (true) {
      const dims = scaledDimensions(decoded.width, decoded.height, longestEdge);
      const canvas = drawScaledHighQuality(decoded.source, decoded.width, decoded.height, dims.width, dims.height);

      for (const q of profile.qualities) {
        let blob = await canvasToBlob(canvas, "image/webp", q);
        let usedMime: "image/webp" | "image/jpeg" = "image/webp";
        if (!blob || blob.type !== "image/webp") {
          blob = await canvasToBlob(canvas, "image/jpeg", q);
          usedMime = "image/jpeg";
        }

        if (blob && (!bestBlob || blob.size < bestBlob.size)) {
          bestBlob = blob;
          bestMime = usedMime;
          bestWidth = dims.width;
          bestHeight = dims.height;
        }
        if (blob && blob.size <= profile.softTargetBytes) break;
      }

      canvas.width = 0;
      canvas.height = 0;

      if (bestBlob && bestBlob.size <= profile.hardTargetBytes) break;
      if (longestEdge <= profile.minLongestEdge) break;
      longestEdge = Math.max(profile.minLongestEdge, Math.round(longestEdge * DIMENSION_STEP));
    }

    if (!bestBlob || bestBlob.size > profile.maxUploadBytes) {
      throw new Error("Gambar tidak dapat dikompresi ke batas unggah optimal (< 850 KB).");
    }

    const ext = bestMime === "image/webp" ? ".webp" : ".jpg";
    const outFile = new File([bestBlob], outputFileName(source.name, ext), {
      type: bestMime,
      lastModified: Date.now(),
    });

    return {
      file: outFile,
      originalBytes: source.size,
      finalBytes: outFile.size,
      width: bestWidth,
      height: bestHeight,
      format: outFile.type,
      sourceFormat: format,
      sourceFormatLabel: formatDesc.label,
      savedPercent: Math.max(0, Math.round((1 - outFile.size / source.size) * 100)),
      clientOptimized: bestMime === "image/webp",
      deferredToServer: bestMime !== "image/webp",
      animated: false,
    };
  } finally {
    decoded.cleanup();
  }
}

/**
 * Compact fallback re-compression used ONLY if a strict reverse proxy rejects an upload with HTTP 413.
 */
export async function compressImageCompactFallback(
  source: File,
  maxBytes = 320 * 1024,
): Promise<{ file: File; width: number; height: number } | null> {
  try {
    let sourceNode: CanvasImageSource;
    let srcW = 0;
    let srcH = 0;
    let cleanup = () => {};

    if (typeof createImageBitmap === "function") {
      try {
        const bmp = await createImageBitmap(source, { imageOrientation: "from-image" });
        sourceNode = bmp;
        srcW = bmp.width;
        srcH = bmp.height;
        cleanup = () => bmp.close();
      } catch {
        const img = await loadBlobViaHtmlImage(source);
        sourceNode = img;
        srcW = img.naturalWidth;
        srcH = img.naturalHeight;
      }
    } else {
      const img = await loadBlobViaHtmlImage(source);
      sourceNode = img;
      srcW = img.naturalWidth;
      srcH = img.naturalHeight;
    }

    try {
      if (srcW <= 0 || srcH <= 0) return null;
      let edge = Math.min(Math.max(srcW, srcH), 1280);
      let bestBlob: Blob | null = null;
      let bestW = srcW;
      let bestH = srcH;

      while (edge >= 640) {
        const dims = scaledDimensions(srcW, srcH, edge);
        const canvas = drawScaledHighQuality(sourceNode, srcW, srcH, dims.width, dims.height);
        for (const q of [0.76, 0.68, 0.6, 0.54]) {
          let blob = await canvasToBlob(canvas, "image/webp", q);
          if (!blob || blob.type !== "image/webp") {
            blob = await canvasToBlob(canvas, "image/jpeg", q);
          }
          if (blob && (!bestBlob || blob.size < bestBlob.size)) {
            bestBlob = blob;
            bestW = dims.width;
            bestH = dims.height;
          }
          if (blob && blob.size <= maxBytes) break;
        }
        canvas.width = 0;
        canvas.height = 0;
        if (bestBlob && bestBlob.size <= maxBytes) break;
        edge = Math.round(edge * 0.8);
      }

      if (!bestBlob || bestBlob.size >= source.size) return null;
      const ext = bestBlob.type === "image/webp" ? ".webp" : ".jpg";
      return {
        file: new File([bestBlob], outputFileName(source.name, ext), {
          type: bestBlob.type || "image/webp",
          lastModified: Date.now(),
        }),
        width: bestW,
        height: bestH,
      };
    } finally {
      cleanup();
    }
  } catch {
    return null;
  }
}

/**
 * Bounded parallel runner for multi-file uploads (concurrency = 3 maximizes throughput
 * without saturating mobile uplinks or serverless functions).
 */
export async function runWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workerCount = Math.max(1, Math.min(concurrency, items.length));

  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (cursor < items.length) {
        const idx = cursor;
        cursor += 1;
        results[idx] = await worker(items[idx], idx);
      }
    }),
  );

  return results;
}

/**
 * Formats a concise Indonesian optimization summary badge for the studio UI.
 */
export function formatCompressionBadge(info: ImageCompressionResult): string {
  const dims = info.width > 0 && info.height > 0 ? ` · ${info.width}×${info.height}` : "";
  if (info.animated) {
    return `${formatFileSize(info.originalBytes)} · ${info.sourceFormatLabel} → WebP animasi saat simpan`;
  }
  if (info.deferredToServer) {
    const label = info.sourceFormatLabel;
    if (info.finalBytes < info.originalBytes && info.savedPercent > 0) {
      return `${formatFileSize(info.originalBytes)} → ${formatFileSize(info.finalBytes)}${dims} · WebP otomatis saat simpan`;
    }
    return `${formatFileSize(info.originalBytes)}${dims} · ${label} → WebP saat simpan`;
  }
  const savings = info.savedPercent > 0 ? ` · hemat ${info.savedPercent}%` : "";
  return `${formatFileSize(info.originalBytes)} → ${formatFileSize(info.finalBytes)} · WebP${savings}`;
}
