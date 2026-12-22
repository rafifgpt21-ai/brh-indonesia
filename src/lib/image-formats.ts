/**
 * Shared image format registry, magic-byte sniffer, and upload constraints
 * used across Browser (client preview/prep), Server (Sharp WebP optimizer), and API routes.
 */

export type ImageFormatId =
  | "jpeg"
  | "png"
  | "webp"
  | "avif"
  | "heic"
  | "gif"
  | "tiff"
  | "bmp"
  | "svg"
  | "svgz"
  | "ico"
  | "psd"
  | "tga"
  | "qoi"
  | "pnm"
  | "jp2"
  | "jxl";

export interface ImageFormatDescriptor {
  id: ImageFormatId;
  label: string;
  extensions: readonly string[];
  mimes: readonly string[];
  /** Whether the Node.js server pipeline can decode this format directly. */
  serverSupported: boolean;
  /** Whether Chromium/Firefox/WebKit can reliably display this format directly in <img>. */
  browserNativeCommon: boolean;
  supportsAnimation: boolean;
  isVectorOrIcon: boolean;
}

export const MIB = 1024 * 1024;

/** Maximum raw source image file accepted in the browser before client/server optimization. */
export const MAX_IMAGE_SOURCE_BYTES = 35 * MIB;

/** Maximum raw image payload accepted directly by the server upload endpoint (CLI / direct API). */
export const MAX_SERVER_IMAGE_BYTES = 20 * MIB;

/**
 * Maximum payload sent untouched from the browser to `/api/media/upload` so it stays safely
 * below default reverse-proxy limits (e.g. Nginx default `client_max_body_size 1m` = 1024 KB)
 * as well as Vercel's 4.5 MB serverless limit. Larger images are cleanly single-pass optimized
 * to WebP in the browser before upload.
 */
export const CLIENT_DIRECT_PASSTHROUGH_MAX_BYTES = 750 * 1024;

/** Maximum client-side lossless PNG intermediate payload before switching to single-pass WebP. */
export const CLIENT_LOSSLESS_STAGE_MAX_BYTES = 750 * 1024;

/** Maximum final single image upload body from browser to remain safely under 1 MB reverse proxies. */
export const MAX_CLIENT_UPLOAD_BYTES = 850 * 1024;

/** Hard cap on decoded pixel count (64 MP covers 48 MP iPhone & 50 MP DSLR while preventing image bombs). */
export const MAX_IMAGE_PIXELS = 64_000_000;

export const IMAGE_FORMATS: Record<ImageFormatId, ImageFormatDescriptor> = {
  jpeg: {
    id: "jpeg",
    label: "JPEG",
    extensions: [".jpg", ".jpeg", ".jpe", ".jfif", ".pjpeg", ".pjp"],
    mimes: ["image/jpeg", "image/pjpeg", "image/jpg"],
    serverSupported: true,
    browserNativeCommon: true,
    supportsAnimation: false,
    isVectorOrIcon: false,
  },
  png: {
    id: "png",
    label: "PNG",
    extensions: [".png", ".apng"],
    mimes: ["image/png", "image/apng", "image/x-png"],
    serverSupported: true,
    browserNativeCommon: true,
    supportsAnimation: true,
    isVectorOrIcon: false,
  },
  webp: {
    id: "webp",
    label: "WebP",
    extensions: [".webp"],
    mimes: ["image/webp"],
    serverSupported: true,
    browserNativeCommon: true,
    supportsAnimation: true,
    isVectorOrIcon: false,
  },
  avif: {
    id: "avif",
    label: "AVIF",
    extensions: [".avif", ".avifs"],
    mimes: ["image/avif", "image/avif-sequence"],
    serverSupported: true,
    browserNativeCommon: true,
    supportsAnimation: true,
    isVectorOrIcon: false,
  },
  heic: {
    id: "heic",
    label: "HEIC/HEIF",
    extensions: [".heic", ".heif", ".hif", ".heics", ".heifs"],
    mimes: [
      "image/heic",
      "image/heif",
      "image/heic-sequence",
      "image/heif-sequence",
    ],
    serverSupported: true,
    browserNativeCommon: false,
    supportsAnimation: false,
    isVectorOrIcon: false,
  },
  gif: {
    id: "gif",
    label: "GIF",
    extensions: [".gif"],
    mimes: ["image/gif"],
    serverSupported: true,
    browserNativeCommon: true,
    supportsAnimation: true,
    isVectorOrIcon: false,
  },
  tiff: {
    id: "tiff",
    label: "TIFF",
    extensions: [".tif", ".tiff"],
    mimes: ["image/tiff", "image/x-tiff"],
    serverSupported: true,
    browserNativeCommon: false,
    supportsAnimation: false,
    isVectorOrIcon: false,
  },
  bmp: {
    id: "bmp",
    label: "BMP",
    extensions: [".bmp", ".dib"],
    mimes: ["image/bmp", "image/x-ms-bmp", "image/x-windows-bmp"],
    serverSupported: true,
    browserNativeCommon: true,
    supportsAnimation: false,
    isVectorOrIcon: false,
  },
  svg: {
    id: "svg",
    label: "SVG",
    extensions: [".svg"],
    mimes: ["image/svg+xml"],
    serverSupported: true,
    browserNativeCommon: true,
    supportsAnimation: false,
    isVectorOrIcon: true,
  },
  svgz: {
    id: "svgz",
    label: "SVGZ",
    extensions: [".svgz"],
    mimes: ["image/svg+xml"],
    serverSupported: true,
    browserNativeCommon: false,
    supportsAnimation: false,
    isVectorOrIcon: true,
  },
  ico: {
    id: "ico",
    label: "ICO",
    extensions: [".ico", ".cur"],
    mimes: ["image/x-icon", "image/vnd.microsoft.icon", "image/ico", "image/icon"],
    serverSupported: true,
    browserNativeCommon: true,
    supportsAnimation: false,
    isVectorOrIcon: true,
  },
  psd: {
    id: "psd",
    label: "PSD",
    extensions: [".psd"],
    mimes: [
      "image/vnd.adobe.photoshop",
      "image/x-photoshop",
      "application/x-photoshop",
      "application/photoshop",
    ],
    serverSupported: true,
    browserNativeCommon: false,
    supportsAnimation: false,
    isVectorOrIcon: false,
  },
  tga: {
    id: "tga",
    label: "TGA",
    extensions: [".tga", ".icb", ".vda", ".vst"],
    mimes: ["image/x-tga", "image/tga", "image/x-targa"],
    serverSupported: true,
    browserNativeCommon: false,
    supportsAnimation: false,
    isVectorOrIcon: false,
  },
  qoi: {
    id: "qoi",
    label: "QOI",
    extensions: [".qoi"],
    mimes: ["image/qoi", "image/x-qoi"],
    serverSupported: true,
    browserNativeCommon: false,
    supportsAnimation: false,
    isVectorOrIcon: false,
  },
  pnm: {
    id: "pnm",
    label: "PNM",
    extensions: [".ppm", ".pgm", ".pbm", ".pnm"],
    mimes: [
      "image/x-portable-pixmap",
      "image/x-portable-graymap",
      "image/x-portable-bitmap",
      "image/x-portable-anymap",
    ],
    serverSupported: true,
    browserNativeCommon: false,
    supportsAnimation: false,
    isVectorOrIcon: false,
  },
  jp2: {
    id: "jp2",
    label: "JPEG 2000",
    extensions: [".jp2", ".j2k", ".jpf", ".jpx", ".j2c"],
    mimes: ["image/jp2", "image/jpx", "image/jpm"],
    serverSupported: false,
    browserNativeCommon: false,
    supportsAnimation: false,
    isVectorOrIcon: false,
  },
  jxl: {
    id: "jxl",
    label: "JPEG XL",
    extensions: [".jxl"],
    mimes: ["image/jxl"],
    serverSupported: false,
    browserNativeCommon: false,
    supportsAnimation: false,
    isVectorOrIcon: false,
  },
};

const EXT_TO_FORMAT = new Map<string, ImageFormatId>();
const MIME_TO_FORMAT = new Map<string, ImageFormatId>();

for (const desc of Object.values(IMAGE_FORMATS)) {
  for (const ext of desc.extensions) {
    EXT_TO_FORMAT.set(ext, desc.id);
  }
  for (const mime of desc.mimes) {
    if (!MIME_TO_FORMAT.has(mime)) {
      MIME_TO_FORMAT.set(mime, desc.id);
    }
  }
}

export const ALL_IMAGE_EXTENSIONS: readonly string[] = Array.from(EXT_TO_FORMAT.keys());

export const IMAGE_FILE_ACCEPT = [
  "image/*",
  ...ALL_IMAGE_EXTENSIONS,
].join(",");

export const MEDIA_LIBRARY_FILE_ACCEPT = [
  IMAGE_FILE_ACCEPT,
  "application/pdf",
  ".pdf",
  "audio/*",
  ".mp3",
  ".m4a",
  ".wav",
  ".ogg",
  ".webm",
].join(",");

export const SUPPORTED_IMAGE_FORMATS_HINT =
  "JPG, PNG, WebP, AVIF, HEIC, GIF, TIFF, BMP, SVG, PSD & lainnya · maks. 35 MB · otomatis WebP";

export const SUPPORTED_IMAGE_FORMATS_ERROR =
  "Format gambar tidak didukung. Gunakan JPG, PNG, WebP, AVIF, HEIC/HEIF, GIF, TIFF, BMP, SVG, ICO, PSD, TGA, QOI, PNM, JXL, atau JP2.";

function getLowerExtension(fileName?: string): string {
  if (!fileName) return "";
  const clean = fileName.trim().toLowerCase();
  const dot = clean.lastIndexOf(".");
  return dot >= 0 ? clean.slice(dot) : "";
}

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  if (start < 0 || start + length > bytes.length) return "";
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += String.fromCharCode(bytes[start + i]);
  }
  return out;
}

function readU16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readU32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function readU32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

export function detectImageFormatFromMeta(
  fileName?: string,
  mimeType?: string,
): ImageFormatId | null {
  const ext = getLowerExtension(fileName);
  if (ext === ".svgz") return "svgz";
  if (ext && EXT_TO_FORMAT.has(ext)) {
    return EXT_TO_FORMAT.get(ext)!;
  }
  const normalizedMime = (mimeType ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  if (normalizedMime && MIME_TO_FORMAT.has(normalizedMime)) {
    return MIME_TO_FORMAT.get(normalizedMime)!;
  }
  return null;
}

export function isLikelyImageFile(file: { name?: string; type?: string }): boolean {
  const normalizedMime = (file.type ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  if (normalizedMime.startsWith("image/")) return true;
  return detectImageFormatFromMeta(file.name, normalizedMime) !== null;
}

function looksLikeSvgText(bytes: Uint8Array): boolean {
  const sampleLen = Math.min(bytes.length, 4096);
  if (sampleLen < 4) return false;
  // Reject binary payloads containing NUL bytes
  for (let i = 0; i < sampleLen; i += 1) {
    if (bytes[i] === 0) return false;
  }
  const text = new TextDecoder("utf-8", { fatal: false })
    .decode(bytes.subarray(0, sampleLen))
    .replace(/^\uFEFF/, "")
    .trimStart();
  if (!text.startsWith("<")) return false;
  return /<svg[\s>/]/i.test(text);
}

function looksLikeTgaHeader(bytes: Uint8Array): boolean {
  if (bytes.length < 18) return false;
  const colorMapType = bytes[1];
  const imageType = bytes[2];
  const width = readU16LE(bytes, 12);
  const height = readU16LE(bytes, 14);
  const depth = bytes[16];
  if (colorMapType !== 0 && colorMapType !== 1) return false;
  if (![1, 2, 3, 9, 10, 11].includes(imageType)) return false;
  if (![8, 15, 16, 24, 32].includes(depth)) return false;
  if (width === 0 || height === 0 || width > 32768 || height > 32768) return false;
  return true;
}

/**
 * Inspects file magic bytes first (reliable even with broken/empty MIME or mismatched extension),
 * falling back to extension/MIME hints only for headerless/ambiguous formats like TGA and SVGZ.
 */
export function detectImageFormatFromBytes(
  bytes: Uint8Array,
  fileName?: string,
  mimeType?: string,
): ImageFormatId | null {
  if (bytes.length < 4) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "jpeg";
  }

  // PNG / APNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "png";
  }

  // GIF: GIF87a / GIF89a
  if (bytes.length >= 6) {
    const gifSig = readAscii(bytes, 0, 6);
    if (gifSig === "GIF87a" || gifSig === "GIF89a") {
      return "gif";
    }
  }

  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    readAscii(bytes, 0, 4) === "RIFF" &&
    readAscii(bytes, 8, 4) === "WEBP"
  ) {
    return "webp";
  }

  // TIFF (classic LE/BE and BigTIFF LE/BE)
  if (
    (bytes[0] === 0x49 && bytes[1] === 0x49 && (bytes[2] === 0x2a || bytes[2] === 0x2b) && bytes[3] === 0x00) ||
    (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && (bytes[3] === 0x2a || bytes[3] === 0x2b))
  ) {
    return "tiff";
  }

  // PSD: 8BPS + version 1
  if (
    bytes.length >= 26 &&
    readAscii(bytes, 0, 4) === "8BPS" &&
    bytes[4] === 0x00 &&
    bytes[5] === 0x01
  ) {
    return "psd";
  }

  // QOI: qoif
  if (bytes.length >= 14 && readAscii(bytes, 0, 4) === "qoif") {
    return "qoi";
  }

  // JPEG XL: codestream FF 0A or container 00 00 00 0C 4A 58 4C 20 0D 0A 87 0A
  if (
    (bytes[0] === 0xff && bytes[1] === 0x0a) ||
    (bytes.length >= 12 &&
      bytes[0] === 0x00 &&
      bytes[1] === 0x00 &&
      bytes[2] === 0x00 &&
      bytes[3] === 0x0c &&
      bytes[4] === 0x4a &&
      bytes[5] === 0x58 &&
      bytes[6] === 0x4c &&
      bytes[7] === 0x20 &&
      bytes[8] === 0x0d &&
      bytes[9] === 0x0a &&
      bytes[10] === 0x87 &&
      bytes[11] === 0x0a)
  ) {
    return "jxl";
  }

  // JPEG 2000: JP2 signature box or J2K codestream FF 4F FF 51
  if (
    (bytes[0] === 0xff && bytes[1] === 0x4f && bytes[2] === 0xff && bytes[3] === 0x51) ||
    (bytes.length >= 12 &&
      bytes[0] === 0x00 &&
      bytes[1] === 0x00 &&
      bytes[2] === 0x00 &&
      bytes[3] === 0x0c &&
      bytes[4] === 0x6a &&
      bytes[5] === 0x50 &&
      bytes[6] === 0x20 &&
      bytes[7] === 0x20 &&
      bytes[8] === 0x0d &&
      bytes[9] === 0x0a &&
      bytes[10] === 0x87 &&
      bytes[11] === 0x0a)
  ) {
    return "jp2";
  }

  // ISOBMFF (ftyp box): AVIF / HEIC / HEIF / JP2
  if (bytes.length >= 12 && readAscii(bytes, 4, 4) === "ftyp") {
    const boxSize = Math.min(bytes.length, Math.max(16, readU32BE(bytes, 0) || 64), 256);
    const brands: string[] = [readAscii(bytes, 8, 4).toLowerCase()];
    for (let pos = 16; pos + 4 <= boxSize; pos += 4) {
      brands.push(readAscii(bytes, pos, 4).toLowerCase());
    }
    const hasAvif = brands.some((b) => b === "avif" || b === "avis");
    const hasHeicExplicit = brands.some((b) =>
      ["heic", "heix", "hevc", "hevx", "heim", "heis", "hevm", "hevs"].includes(b),
    );
    const hasMif = brands.some((b) => b === "mif1" || b === "msf1");
    const hasJp2 = brands.some((b) => b === "jp2 " || b === "jpx " || b === "jpm ");
    if (hasAvif && !hasHeicExplicit) return "avif";
    if (hasHeicExplicit || hasMif) return "heic";
    if (hasJp2) return "jp2";
  }

  // BMP: "BM" + valid DIB header size
  if (bytes.length >= 18 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
    const dibSize = readU32LE(bytes, 14);
    if ([12, 40, 52, 56, 108, 124].includes(dibSize)) {
      return "bmp";
    }
  }

  // ICO / CUR: 00 00 (01|02) 00 + non-zero image count
  if (
    bytes.length >= 22 &&
    bytes[0] === 0x00 &&
    bytes[1] === 0x00 &&
    (bytes[2] === 0x01 || bytes[2] === 0x02) &&
    bytes[3] === 0x00
  ) {
    const count = readU16LE(bytes, 4);
    if (count >= 1 && count <= 512) {
      return "ico";
    }
  }

  // Netpbm (PBM/PGM/PPM): P1..P6 followed by whitespace
  if (
    bytes.length >= 7 &&
    bytes[0] === 0x50 &&
    bytes[1] >= 0x31 &&
    bytes[1] <= 0x36 &&
    (bytes[2] === 0x20 || bytes[2] === 0x09 || bytes[2] === 0x0a || bytes[2] === 0x0d)
  ) {
    return "pnm";
  }

  // Gzipped SVG (.svgz)
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const metaFmt = detectImageFormatFromMeta(fileName, mimeType);
    if (metaFmt === "svgz" || metaFmt === "svg") {
      return "svgz";
    }
  }

  // Plain SVG XML
  if (looksLikeSvgText(bytes)) {
    return "svg";
  }

  // TGA (check TGA 2.0 footer OR extension/MIME + valid TGA header)
  if (bytes.length >= 26) {
    const footerSig = readAscii(bytes, bytes.length - 18, 16);
    if (footerSig === "TRUEVISION-XFILE" && looksLikeTgaHeader(bytes)) {
      return "tga";
    }
  }
  const metaFormat = detectImageFormatFromMeta(fileName, mimeType);
  if (metaFormat === "tga" && looksLikeTgaHeader(bytes)) {
    return "tga";
  }

  return null;
}

/**
 * Checks whether a GIF file contains 2+ image frames by walking GIF blocks accurately.
 */
function isAnimatedGif(bytes: Uint8Array): boolean {
  if (bytes.length < 14) return false;
  let pos = 10;
  const packed = bytes[pos];
  pos += 3; // packed + bgColor + pixelAspect
  if ((packed & 0x80) !== 0) {
    const gctSize = 3 * (1 << ((packed & 0x07) + 1));
    pos += gctSize;
  }

  let frames = 0;
  while (pos < bytes.length) {
    const intro = bytes[pos++];
    if (intro === 0x3b) break; // Trailer
    if (intro === 0x2c) {
      // Image Descriptor
      frames += 1;
      if (frames >= 2) return true;
      if (pos + 9 > bytes.length) break;
      const imgPacked = bytes[pos + 8];
      pos += 9;
      if ((imgPacked & 0x80) !== 0) {
        pos += 3 * (1 << ((imgPacked & 0x07) + 1));
      }
      if (pos >= bytes.length) break;
      pos += 1; // LZW minimum code size
      while (pos < bytes.length) {
        const subLen = bytes[pos++];
        if (subLen === 0) break;
        pos += subLen;
      }
    } else if (intro === 0x21) {
      // Extension block
      if (pos >= bytes.length) break;
      pos += 1; // extension label
      while (pos < bytes.length) {
        const subLen = bytes[pos++];
        if (subLen === 0) break;
        pos += subLen;
      }
    } else {
      break;
    }
  }
  return false;
}

/**
 * Checks whether a WebP file has the animation flag (`VP8X` bit 1) or `ANIM`/`ANMF` chunks.
 */
function isAnimatedWebp(bytes: Uint8Array): boolean {
  if (bytes.length < 21) return false;
  let pos = 12;
  const limit = Math.min(bytes.length, 65536);
  while (pos + 8 <= limit) {
    const fourcc = readAscii(bytes, pos, 4);
    const chunkSize = readU32LE(bytes, pos + 4);
    if (fourcc === "VP8X" && pos + 9 <= bytes.length) {
      if ((bytes[pos + 8] & 0x02) !== 0) return true;
    }
    if (fourcc === "ANIM" || fourcc === "ANMF") return true;
    pos += 8 + chunkSize + (chunkSize & 1);
  }
  return false;
}

/**
 * Checks whether a PNG file is an APNG (has an `acTL` chunk with num_frames > 1 before `IDAT`).
 */
function isAnimatedPng(bytes: Uint8Array): boolean {
  if (bytes.length < 33) return false;
  let pos = 8;
  const limit = Math.min(bytes.length, 65536);
  while (pos + 12 <= limit) {
    const length = readU32BE(bytes, pos);
    const type = readAscii(bytes, pos + 4, 4);
    if (type === "acTL" && pos + 12 <= bytes.length) {
      const numFrames = readU32BE(bytes, pos + 8);
      return numFrames > 1;
    }
    if (type === "IDAT") return false;
    pos += 12 + length;
  }
  return false;
}

function isAnimatedAvif(bytes: Uint8Array): boolean {
  if (bytes.length < 16 || readAscii(bytes, 4, 4) !== "ftyp") return false;
  const boxSize = Math.min(bytes.length, Math.max(16, readU32BE(bytes, 0) || 64), 256);
  if (readAscii(bytes, 8, 4).toLowerCase() === "avis") return true;
  for (let pos = 16; pos + 4 <= boxSize; pos += 4) {
    if (readAscii(bytes, pos, 4).toLowerCase() === "avis") return true;
  }
  return false;
}

export function isAnimatedImageBytes(bytes: Uint8Array, format: ImageFormatId): boolean {
  switch (format) {
    case "gif":
      return isAnimatedGif(bytes);
    case "webp":
      return isAnimatedWebp(bytes);
    case "png":
      return isAnimatedPng(bytes);
    case "avif":
      return isAnimatedAvif(bytes);
    default:
      return false;
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < MIB) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / MIB).toFixed(2)} MB`;
}
