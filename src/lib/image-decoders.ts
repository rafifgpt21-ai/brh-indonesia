/**
 * Zero-dependency pure-TypeScript image decoders shared between Browser & Node.js server.
 * Produces straight 8-bit RGBA (`Uint8ClampedArray`) with strict bounds & pixel-count guards.
 *
 * Supported formats:
 * - BMP / DIB (1, 4, 8, 16, 24, 32-bit; BI_RGB, BI_BITFIELDS, BI_RLE8, BI_RLE4; top-down & bottom-up)
 * - ICO / CUR (extracts highest-resolution embedded PNG or DIB+AND-mask frame)
 * - TGA / Targa (uncompressed & RLE; color-mapped, true-color, grayscale; 8/15/16/24/32-bit)
 * - QOI (Quite OK Image, full spec)
 * - Netpbm (PBM/PGM/PPM — P1..P6 ASCII & binary, 8-bit & 16-bit)
 * - PSD (Photoshop flattened composite — Grayscale, Indexed, RGB/RGBA, CMYK; Raw & PackBits RLE)
 */

import { MAX_IMAGE_PIXELS } from "./image-formats";

export interface DecodedRgbaImage {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  hasAlpha: boolean;
}

export type DecodedIcoResult =
  | { kind: "png"; bytes: Uint8Array }
  | { kind: "rgba"; image: DecodedRgbaImage };

function assertDimensions(width: number, height: number, formatLabel: string): void {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new Error(`Dimensi gambar ${formatLabel} tidak valid.`);
  }
  if (width > 32768 || height > 32768 || width * height > MAX_IMAGE_PIXELS) {
    throw new Error(`Resolusi gambar ${formatLabel} melebihi batas 64 megapiksel.`);
  }
}

function u16LE(b: Uint8Array, o: number): number {
  return b[o] | (b[o + 1] << 8);
}

function u32LE(b: Uint8Array, o: number): number {
  return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
}

function i32LE(b: Uint8Array, o: number): number {
  return b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24);
}

function u16BE(b: Uint8Array, o: number): number {
  return (b[o] << 8) | b[o + 1];
}

function u32BE(b: Uint8Array, o: number): number {
  return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
}

function maskInfo(mask: number): { shift: number; max: number } {
  if (mask === 0) return { shift: 0, max: 0 };
  let shift = 0;
  let m = mask >>> 0;
  while ((m & 1) === 0) {
    m >>>= 1;
    shift += 1;
  }
  return { shift, max: m };
}

function extractMaskedChannel(value: number, info: { shift: number; max: number }): number {
  if (info.max === 0) return 0;
  const raw = (value >>> info.shift) & info.max;
  if (info.max === 255) return raw;
  return Math.round((raw * 255) / info.max);
}

/* ─────────────────────────────────────────────────────────────────────────── *
 * 1. BMP / DIB Decoder
 * ─────────────────────────────────────────────────────────────────────────── */

export function decodeBmpFromDib(
  bytes: Uint8Array,
  options?: { pixelOffset?: number; isIco?: boolean },
): DecodedRgbaImage {
  if (bytes.length < 16) {
    throw new Error("Header BMP/DIB tidak lengkap.");
  }

  const dibSize = u32LE(bytes, 0);
  const isCore = dibSize === 12;
  if (!isCore && dibSize < 40) {
    throw new Error("Header BMP tidak dikenali.");
  }

  const width = isCore ? u16LE(bytes, 4) : i32LE(bytes, 4);
  const rawHeight = isCore ? u16LE(bytes, 6) : i32LE(bytes, 8);
  const topDown = !isCore && rawHeight < 0;
  const fullHeight = Math.abs(rawHeight);
  const height = options?.isIco ? Math.floor(fullHeight / 2) : fullHeight;
  const bitCount = isCore ? u16LE(bytes, 10) : u16LE(bytes, 14);
  const compression = isCore ? 0 : u32LE(bytes, 16);
  const colorsUsed = isCore ? 0 : u32LE(bytes, 32);

  assertDimensions(width, height, "BMP");
  if (![1, 4, 8, 16, 24, 32].includes(bitCount)) {
    throw new Error(`Kedalaman warna BMP (${bitCount}-bit) tidak didukung.`);
  }
  if (![0, 1, 2, 3, 6].includes(compression)) {
    throw new Error(`Kompresi BMP (${compression}) tidak didukung.`);
  }

  // Channel masks for 16-bit and 32-bit BI_BITFIELDS / BI_ALPHABITFIELDS
  let rMask = bitCount === 16 ? 0x7c00 : 0x00ff0000;
  let gMask = bitCount === 16 ? 0x03e0 : 0x0000ff00;
  let bMask = bitCount === 16 ? 0x001f : 0x000000ff;
  let aMask = bitCount === 32 ? 0xff000000 : 0;

  let extraMaskBytes = 0;
  if (!isCore && (compression === 3 || compression === 6)) {
    const maskOffset = dibSize >= 52 ? 40 : dibSize;
    if (maskOffset + 12 <= bytes.length) {
      rMask = u32LE(bytes, maskOffset);
      gMask = u32LE(bytes, maskOffset + 4);
      bMask = u32LE(bytes, maskOffset + 8);
      if (compression === 6 || dibSize >= 56) {
        aMask = maskOffset + 16 <= bytes.length ? u32LE(bytes, maskOffset + 12) : 0;
      } else {
        aMask = 0;
      }
      if (dibSize === 40) {
        extraMaskBytes = compression === 6 ? 16 : 12;
      }
    }
  }

  const rInfo = maskInfo(rMask);
  const gInfo = maskInfo(gMask);
  const bInfo = maskInfo(bMask);
  const aInfo = maskInfo(aMask);

  // Color palette for indexed modes (<= 8-bit)
  const paletteOffset = dibSize + extraMaskBytes;
  const paletteEntrySize = isCore ? 3 : 4;
  const paletteEntries = bitCount <= 8 ? (colorsUsed > 0 ? colorsUsed : 1 << bitCount) : 0;
  const palette = new Uint8Array(paletteEntries * 4);
  for (let i = 0; i < paletteEntries; i += 1) {
    const p = paletteOffset + i * paletteEntrySize;
    if (p + 2 >= bytes.length) break;
    palette[i * 4] = bytes[p + 2]; // R
    palette[i * 4 + 1] = bytes[p + 1]; // G
    palette[i * 4 + 2] = bytes[p]; // B
    palette[i * 4 + 3] = 255;
  }

  const pixelOffset =
    options?.pixelOffset !== undefined
      ? options.pixelOffset
      : paletteOffset + paletteEntries * paletteEntrySize;

  if (pixelOffset >= bytes.length) {
    throw new Error("Data piksel BMP tidak ditemukan.");
  }

  const out = new Uint8ClampedArray(width * height * 4);
  let anyNonZeroAlpha = false;
  let anyNonOpaqueAlpha = false;

  if (compression === 1 && bitCount === 8) {
    // BI_RLE8
    let x = 0;
    let y = 0;
    let p = pixelOffset;
    while (p + 1 < bytes.length && y < height) {
      const count = bytes[p++];
      const value = bytes[p++];
      if (count > 0) {
        const destY = topDown ? y : height - 1 - y;
        for (let i = 0; i < count && x < width; i += 1) {
          const dst = (destY * width + x) * 4;
          const idx = value * 4;
          out[dst] = palette[idx] ?? 0;
          out[dst + 1] = palette[idx + 1] ?? 0;
          out[dst + 2] = palette[idx + 2] ?? 0;
          out[dst + 3] = 255;
          x += 1;
        }
      } else if (value === 0) {
        x = 0;
        y += 1;
      } else if (value === 1) {
        break;
      } else if (value === 2) {
        if (p + 1 >= bytes.length) break;
        x += bytes[p++];
        y += bytes[p++];
      } else {
        const destY = topDown ? y : height - 1 - y;
        for (let i = 0; i < value && p < bytes.length; i += 1) {
          const ci = bytes[p++];
          if (x < width) {
            const dst = (destY * width + x) * 4;
            const idx = ci * 4;
            out[dst] = palette[idx] ?? 0;
            out[dst + 1] = palette[idx + 1] ?? 0;
            out[dst + 2] = palette[idx + 2] ?? 0;
            out[dst + 3] = 255;
            x += 1;
          }
        }
        if ((value & 1) !== 0) p += 1;
      }
    }
  } else if (compression === 2 && bitCount === 4) {
    // BI_RLE4
    let x = 0;
    let y = 0;
    let p = pixelOffset;
    while (p + 1 < bytes.length && y < height) {
      const count = bytes[p++];
      const value = bytes[p++];
      if (count > 0) {
        const destY = topDown ? y : height - 1 - y;
        const hi = (value >>> 4) & 0x0f;
        const lo = value & 0x0f;
        for (let i = 0; i < count && x < width; i += 1) {
          const ci = (i & 1) === 0 ? hi : lo;
          const dst = (destY * width + x) * 4;
          const idx = ci * 4;
          out[dst] = palette[idx] ?? 0;
          out[dst + 1] = palette[idx + 1] ?? 0;
          out[dst + 2] = palette[idx + 2] ?? 0;
          out[dst + 3] = 255;
          x += 1;
        }
      } else if (value === 0) {
        x = 0;
        y += 1;
      } else if (value === 1) {
        break;
      } else if (value === 2) {
        if (p + 1 >= bytes.length) break;
        x += bytes[p++];
        y += bytes[p++];
      } else {
        const destY = topDown ? y : height - 1 - y;
        const byteCount = Math.ceil(value / 2);
        for (let i = 0; i < value; i += 1) {
          const byteIdx = p + (i >>> 1);
          if (byteIdx >= bytes.length) break;
          const ci = (i & 1) === 0 ? (bytes[byteIdx] >>> 4) & 0x0f : bytes[byteIdx] & 0x0f;
          if (x < width) {
            const dst = (destY * width + x) * 4;
            const idx = ci * 4;
            out[dst] = palette[idx] ?? 0;
            out[dst + 1] = palette[idx + 1] ?? 0;
            out[dst + 2] = palette[idx + 2] ?? 0;
            out[dst + 3] = 255;
            x += 1;
          }
        }
        p += byteCount + (byteCount & 1);
      }
    }
  } else {
    // Uncompressed BI_RGB / BI_BITFIELDS
    const rowStride = Math.floor((bitCount * width + 31) / 32) * 4;
    for (let y = 0; y < height; y += 1) {
      const rowStart = pixelOffset + y * rowStride;
      if (rowStart >= bytes.length) break;
      const destY = topDown ? y : height - 1 - y;

      for (let x = 0; x < width; x += 1) {
        const dst = (destY * width + x) * 4;
        if (bitCount === 32) {
          const p = rowStart + x * 4;
          if (p + 3 >= bytes.length) break;
          if (compression === 3 || compression === 6) {
            const val = u32LE(bytes, p);
            const a = aInfo.max > 0 ? extractMaskedChannel(val, aInfo) : 255;
            out[dst] = extractMaskedChannel(val, rInfo);
            out[dst + 1] = extractMaskedChannel(val, gInfo);
            out[dst + 2] = extractMaskedChannel(val, bInfo);
            out[dst + 3] = a;
            if (a > 0) anyNonZeroAlpha = true;
            if (a < 255) anyNonOpaqueAlpha = true;
          } else {
            const a = bytes[p + 3];
            out[dst] = bytes[p + 2];
            out[dst + 1] = bytes[p + 1];
            out[dst + 2] = bytes[p];
            out[dst + 3] = a;
            if (a > 0) anyNonZeroAlpha = true;
            if (a < 255) anyNonOpaqueAlpha = true;
          }
        } else if (bitCount === 24) {
          const p = rowStart + x * 3;
          if (p + 2 >= bytes.length) break;
          out[dst] = bytes[p + 2];
          out[dst + 1] = bytes[p + 1];
          out[dst + 2] = bytes[p];
          out[dst + 3] = 255;
        } else if (bitCount === 16) {
          const p = rowStart + x * 2;
          if (p + 1 >= bytes.length) break;
          const val = u16LE(bytes, p);
          out[dst] = extractMaskedChannel(val, rInfo);
          out[dst + 1] = extractMaskedChannel(val, gInfo);
          out[dst + 2] = extractMaskedChannel(val, bInfo);
          out[dst + 3] = aInfo.max > 0 ? extractMaskedChannel(val, aInfo) : 255;
          if (out[dst + 3] < 255) anyNonOpaqueAlpha = true;
          if (out[dst + 3] > 0) anyNonZeroAlpha = true;
        } else if (bitCount === 8) {
          const p = rowStart + x;
          if (p >= bytes.length) break;
          const idx = bytes[p] * 4;
          out[dst] = palette[idx] ?? 0;
          out[dst + 1] = palette[idx + 1] ?? 0;
          out[dst + 2] = palette[idx + 2] ?? 0;
          out[dst + 3] = 255;
        } else if (bitCount === 4) {
          const p = rowStart + (x >>> 1);
          if (p >= bytes.length) break;
          const ci = (x & 1) === 0 ? (bytes[p] >>> 4) & 0x0f : bytes[p] & 0x0f;
          const idx = ci * 4;
          out[dst] = palette[idx] ?? 0;
          out[dst + 1] = palette[idx + 1] ?? 0;
          out[dst + 2] = palette[idx + 2] ?? 0;
          out[dst + 3] = 255;
        } else {
          // 1-bit
          const p = rowStart + (x >>> 3);
          if (p >= bytes.length) break;
          const ci = (bytes[p] >>> (7 - (x & 7))) & 1;
          const idx = ci * 4;
          out[dst] = palette[idx] ?? 0;
          out[dst + 1] = palette[idx + 1] ?? 0;
          out[dst + 2] = palette[idx + 2] ?? 0;
          out[dst + 3] = 255;
        }
      }
    }

    // Legacy 32-bit BGRX BMPs leave the alpha channel all zeros -> treat as opaque
    if (bitCount === 32 && !anyNonZeroAlpha) {
      for (let i = 3; i < out.length; i += 4) {
        out[i] = 255;
      }
      anyNonOpaqueAlpha = false;
    }

    // ICO DIBs without a real alpha channel carry a trailing 1-bit AND transparency mask
    if (options?.isIco && !anyNonOpaqueAlpha) {
      const xorBytes = rowStride * height;
      const andOffset = pixelOffset + xorBytes;
      const andStride = Math.floor((width + 31) / 32) * 4;
      if (andOffset + andStride * height <= bytes.length) {
        for (let y = 0; y < height; y += 1) {
          const destY = topDown ? y : height - 1 - y;
          const rowStart = andOffset + y * andStride;
          for (let x = 0; x < width; x += 1) {
            const bit = (bytes[rowStart + (x >>> 3)] >>> (7 - (x & 7))) & 1;
            if (bit === 1) {
              out[(destY * width + x) * 4 + 3] = 0;
              anyNonOpaqueAlpha = true;
            }
          }
        }
      }
    }
  }

  return { width, height, data: out, hasAlpha: anyNonOpaqueAlpha };
}

export function decodeBmp(bytes: Uint8Array): DecodedRgbaImage {
  if (bytes.length < 26 || bytes[0] !== 0x42 || bytes[1] !== 0x4d) {
    throw new Error("Berkas BMP tidak valid.");
  }
  const rawPixelOffset = u32LE(bytes, 10);
  const dibBytes = bytes.subarray(14);
  const adjustedOffset = rawPixelOffset >= 14 ? rawPixelOffset - 14 : undefined;
  return decodeBmpFromDib(dibBytes, { pixelOffset: adjustedOffset, isIco: false });
}

/* ─────────────────────────────────────────────────────────────────────────── *
 * 2. ICO / CUR Decoder (picks highest-resolution frame)
 * ─────────────────────────────────────────────────────────────────────────── */

export function decodeIco(bytes: Uint8Array): DecodedIcoResult {
  if (bytes.length < 22 || bytes[0] !== 0 || bytes[1] !== 0 || (bytes[2] !== 1 && bytes[2] !== 2) || bytes[3] !== 0) {
    throw new Error("Berkas ICO tidak valid.");
  }
  const count = u16LE(bytes, 4);
  if (count === 0) {
    throw new Error("Berkas ICO tidak memiliki gambar.");
  }

  let bestScore = -1;
  let bestOffset = 0;
  let bestSize = 0;

  for (let i = 0; i < count; i += 1) {
    const base = 6 + i * 16;
    if (base + 16 > bytes.length) break;
    const w = bytes[base] === 0 ? 256 : bytes[base];
    const h = bytes[base + 1] === 0 ? 256 : bytes[base + 1];
    const bpp = u16LE(bytes, base + 6) || 32;
    const size = u32LE(bytes, base + 8);
    const offset = u32LE(bytes, base + 12);
    if (size === 0 || offset + size > bytes.length) continue;

    const isPng =
      size >= 8 &&
      bytes[offset] === 0x89 &&
      bytes[offset + 1] === 0x50 &&
      bytes[offset + 2] === 0x4e &&
      bytes[offset + 3] === 0x47;
    const score = w * h * 100 + bpp + (isPng ? 10 : 0);
    if (score > bestScore) {
      bestScore = score;
      bestOffset = offset;
      bestSize = size;
    }
  }

  if (bestScore < 0 || bestSize === 0) {
    throw new Error("Tidak ada frame valid di dalam berkas ICO.");
  }

  const slice = bytes.subarray(bestOffset, bestOffset + bestSize);
  if (
    slice.length >= 8 &&
    slice[0] === 0x89 &&
    slice[1] === 0x50 &&
    slice[2] === 0x4e &&
    slice[3] === 0x47
  ) {
    return { kind: "png", bytes: slice };
  }

  return { kind: "rgba", image: decodeBmpFromDib(slice, { isIco: true }) };
}

/* ─────────────────────────────────────────────────────────────────────────── *
 * 3. QOI (Quite OK Image) Decoder
 * ─────────────────────────────────────────────────────────────────────────── */

export function decodeQoi(bytes: Uint8Array): DecodedRgbaImage {
  if (
    bytes.length < 22 ||
    bytes[0] !== 0x71 ||
    bytes[1] !== 0x6f ||
    bytes[2] !== 0x69 ||
    bytes[3] !== 0x66
  ) {
    throw new Error("Berkas QOI tidak valid.");
  }

  const width = u32BE(bytes, 4);
  const height = u32BE(bytes, 8);
  const channels = bytes[12];
  assertDimensions(width, height, "QOI");
  if (channels !== 3 && channels !== 4) {
    throw new Error("Jumlah kanal QOI tidak valid.");
  }

  const pixelCount = width * height;
  const out = new Uint8ClampedArray(pixelCount * 4);
  const index = new Uint8Array(64 * 4);

  let r = 0;
  let g = 0;
  let b = 0;
  let a = 255;
  let run = 0;
  let p = 14;
  const chunksLimit = bytes.length - 8;
  let hasAlpha = false;

  for (let px = 0; px < pixelCount; px += 1) {
    if (run > 0) {
      run -= 1;
    } else if (p < chunksLimit) {
      const b1 = bytes[p++];
      if (b1 === 0xfe) {
        r = bytes[p++];
        g = bytes[p++];
        b = bytes[p++];
      } else if (b1 === 0xff) {
        r = bytes[p++];
        g = bytes[p++];
        b = bytes[p++];
        a = bytes[p++];
      } else if ((b1 & 0xc0) === 0x00) {
        const idx = (b1 & 0x3f) * 4;
        r = index[idx];
        g = index[idx + 1];
        b = index[idx + 2];
        a = index[idx + 3];
      } else if ((b1 & 0xc0) === 0x40) {
        r = (r + ((b1 >>> 4) & 0x03) - 2) & 0xff;
        g = (g + ((b1 >>> 2) & 0x03) - 2) & 0xff;
        b = (b + (b1 & 0x03) - 2) & 0xff;
      } else if ((b1 & 0xc0) === 0x80) {
        const b2 = bytes[p++];
        const vg = (b1 & 0x3f) - 32;
        r = (r + vg - 8 + ((b2 >>> 4) & 0x0f)) & 0xff;
        g = (g + vg) & 0xff;
        b = (b + vg - 8 + (b2 & 0x0f)) & 0xff;
      } else {
        run = b1 & 0x3f;
      }
      const hash = ((r * 3 + g * 5 + b * 7 + a * 11) & 63) * 4;
      index[hash] = r;
      index[hash + 1] = g;
      index[hash + 2] = b;
      index[hash + 3] = a;
    }

    const dst = px * 4;
    out[dst] = r;
    out[dst + 1] = g;
    out[dst + 2] = b;
    out[dst + 3] = a;
    if (a < 255) hasAlpha = true;
  }

  return { width, height, data: out, hasAlpha: channels === 4 && hasAlpha };
}

/* ─────────────────────────────────────────────────────────────────────────── *
 * 4. TGA (Targa) Decoder
 * ─────────────────────────────────────────────────────────────────────────── */

export function decodeTga(bytes: Uint8Array): DecodedRgbaImage {
  if (bytes.length < 18) {
    throw new Error("Berkas TGA tidak valid.");
  }
  const idLength = bytes[0];
  const colorMapType = bytes[1];
  const imageType = bytes[2];
  const colorMapOrigin = u16LE(bytes, 3);
  const colorMapLength = u16LE(bytes, 5);
  const colorMapDepth = bytes[7];
  const width = u16LE(bytes, 12);
  const height = u16LE(bytes, 14);
  const pixelDepth = bytes[16];
  const descriptor = bytes[17];

  assertDimensions(width, height, "TGA");
  if (![1, 2, 3, 9, 10, 11].includes(imageType)) {
    throw new Error(`Tipe gambar TGA (${imageType}) tidak didukung.`);
  }
  if (![8, 15, 16, 24, 32].includes(pixelDepth)) {
    throw new Error(`Kedalaman warna TGA (${pixelDepth}-bit) tidak didukung.`);
  }

  const isRle = imageType >= 9;
  const baseType = isRle ? imageType - 8 : imageType;
  const topOrigin = (descriptor & 0x20) !== 0;
  const rightOrigin = (descriptor & 0x10) !== 0;

  let p = 18 + idLength;
  const colorMapBytesPerEntry = Math.ceil(colorMapDepth / 8);
  const colorMapOffset = p;
  if (colorMapType === 1) {
    p += colorMapLength * colorMapBytesPerEntry;
  }
  if (p >= bytes.length) {
    throw new Error("Data piksel TGA tidak lengkap.");
  }

  const readColorFromBytes = (
    buf: Uint8Array,
    offset: number,
    depth: number,
    isGray: boolean,
  ): [number, number, number, number] => {
    if (isGray) {
      const v = buf[offset] ?? 0;
      const alpha = depth === 16 ? (buf[offset + 1] ?? 255) : 255;
      return [v, v, v, alpha];
    }
    if (depth === 32) {
      return [buf[offset + 2] ?? 0, buf[offset + 1] ?? 0, buf[offset] ?? 0, buf[offset + 3] ?? 255];
    }
    if (depth === 24) {
      return [buf[offset + 2] ?? 0, buf[offset + 1] ?? 0, buf[offset] ?? 0, 255];
    }
    if (depth === 15 || depth === 16) {
      const v = u16LE(buf, offset);
      const r = Math.round((((v >>> 10) & 0x1f) * 255) / 31);
      const g = Math.round((((v >>> 5) & 0x1f) * 255) / 31);
      const b = Math.round(((v & 0x1f) * 255) / 31);
      const a = depth === 16 && (descriptor & 0x0f) > 0 ? ((v & 0x8000) !== 0 ? 255 : 0) : 255;
      return [r, g, b, a];
    }
    const g = buf[offset] ?? 0;
    return [g, g, g, 255];
  };

  const bpp = Math.ceil(pixelDepth / 8);
  const pixelCount = width * height;
  const rawRgba = new Uint8ClampedArray(pixelCount * 4);

  const decodePixel = (offset: number): [number, number, number, number] => {
    if (baseType === 1) {
      const idx = (bpp === 2 ? u16LE(bytes, offset) : bytes[offset]) - colorMapOrigin;
      const cmPos = colorMapOffset + idx * colorMapBytesPerEntry;
      if (idx < 0 || idx >= colorMapLength || cmPos + colorMapBytesPerEntry > bytes.length) {
        return [0, 0, 0, 255];
      }
      return readColorFromBytes(bytes, cmPos, colorMapDepth, false);
    }
    return readColorFromBytes(bytes, offset, pixelDepth, baseType === 3);
  };

  let written = 0;
  if (!isRle) {
    for (let i = 0; i < pixelCount && p + bpp <= bytes.length; i += 1) {
      const [r, g, b, a] = decodePixel(p);
      p += bpp;
      const dst = i * 4;
      rawRgba[dst] = r;
      rawRgba[dst + 1] = g;
      rawRgba[dst + 2] = b;
      rawRgba[dst + 3] = a;
      written += 1;
    }
  } else {
    while (written < pixelCount && p < bytes.length) {
      const header = bytes[p++];
      const count = (header & 0x7f) + 1;
      if ((header & 0x80) !== 0) {
        if (p + bpp > bytes.length) break;
        const [r, g, b, a] = decodePixel(p);
        p += bpp;
        for (let k = 0; k < count && written < pixelCount; k += 1) {
          const dst = written * 4;
          rawRgba[dst] = r;
          rawRgba[dst + 1] = g;
          rawRgba[dst + 2] = b;
          rawRgba[dst + 3] = a;
          written += 1;
        }
      } else {
        for (let k = 0; k < count && written < pixelCount && p + bpp <= bytes.length; k += 1) {
          const [r, g, b, a] = decodePixel(p);
          p += bpp;
          const dst = written * 4;
          rawRgba[dst] = r;
          rawRgba[dst + 1] = g;
          rawRgba[dst + 2] = b;
          rawRgba[dst + 3] = a;
          written += 1;
        }
      }
    }
  }

  // Reorder according to origin flags
  const out = new Uint8ClampedArray(pixelCount * 4);
  let anyNonZeroAlpha = false;
  let anyNonOpaqueAlpha = false;

  for (let y = 0; y < height; y += 1) {
    const destY = topOrigin ? y : height - 1 - y;
    for (let x = 0; x < width; x += 1) {
      const destX = rightOrigin ? width - 1 - x : x;
      const src = (y * width + x) * 4;
      const dst = (destY * width + destX) * 4;
      const a = rawRgba[src + 3];
      out[dst] = rawRgba[src];
      out[dst + 1] = rawRgba[src + 1];
      out[dst + 2] = rawRgba[src + 2];
      out[dst + 3] = a;
      if (a > 0) anyNonZeroAlpha = true;
      if (a < 255) anyNonOpaqueAlpha = true;
    }
  }

  if (pixelDepth === 32 && !anyNonZeroAlpha) {
    for (let i = 3; i < out.length; i += 4) out[i] = 255;
    anyNonOpaqueAlpha = false;
  }

  return { width, height, data: out, hasAlpha: anyNonOpaqueAlpha };
}

/* ─────────────────────────────────────────────────────────────────────────── *
 * 5. Netpbm (PBM/PGM/PPM — P1..P6) Decoder
 * ─────────────────────────────────────────────────────────────────────────── */

export function decodePnm(bytes: Uint8Array): DecodedRgbaImage {
  if (bytes.length < 7 || bytes[0] !== 0x50 || bytes[1] < 0x31 || bytes[1] > 0x36) {
    throw new Error("Berkas PNM/PPM/PGM/PBM tidak valid.");
  }
  const magic = bytes[1] - 0x30; // 1..6
  let pos = 2;

  const isSpace = (c: number) => c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0d;

  const readToken = (): string => {
    while (pos < bytes.length) {
      if (isSpace(bytes[pos])) {
        pos += 1;
      } else if (bytes[pos] === 0x23) {
        // '#' comment until newline
        while (pos < bytes.length && bytes[pos] !== 0x0a) pos += 1;
      } else {
        break;
      }
    }
    const start = pos;
    while (pos < bytes.length && !isSpace(bytes[pos]) && bytes[pos] !== 0x23) {
      pos += 1;
    }
    let token = "";
    for (let i = start; i < pos; i += 1) token += String.fromCharCode(bytes[i]);
    return token;
  };

  const width = Number.parseInt(readToken(), 10);
  const height = Number.parseInt(readToken(), 10);
  assertDimensions(width, height, "PNM");

  const maxVal = magic === 1 || magic === 4 ? 1 : Number.parseInt(readToken(), 10);
  if (!Number.isInteger(maxVal) || maxVal <= 0 || maxVal > 65535) {
    throw new Error("Header nilai maksimum PNM tidak valid.");
  }

  // Binary PNM has exactly one whitespace character separating header from data
  if (magic >= 4 && pos < bytes.length && isSpace(bytes[pos])) {
    pos += 1;
  }

  const out = new Uint8ClampedArray(width * height * 4);
  const scale = (v: number) => (maxVal === 255 ? v : Math.round((v * 255) / maxVal));

  if (magic === 1) {
    // ASCII PBM (1 = black, 0 = white)
    for (let i = 0; i < width * height; i += 1) {
      while (pos < bytes.length && bytes[pos] !== 0x30 && bytes[pos] !== 0x31) {
        if (bytes[pos] === 0x23) {
          while (pos < bytes.length && bytes[pos] !== 0x0a) pos += 1;
        }
        pos += 1;
      }
      const v = bytes[pos++] === 0x31 ? 0 : 255;
      const dst = i * 4;
      out[dst] = v;
      out[dst + 1] = v;
      out[dst + 2] = v;
      out[dst + 3] = 255;
    }
  } else if (magic === 2) {
    // ASCII PGM
    for (let i = 0; i < width * height; i += 1) {
      const v = scale(Number.parseInt(readToken(), 10) || 0);
      const dst = i * 4;
      out[dst] = v;
      out[dst + 1] = v;
      out[dst + 2] = v;
      out[dst + 3] = 255;
    }
  } else if (magic === 3) {
    // ASCII PPM
    for (let i = 0; i < width * height; i += 1) {
      const dst = i * 4;
      out[dst] = scale(Number.parseInt(readToken(), 10) || 0);
      out[dst + 1] = scale(Number.parseInt(readToken(), 10) || 0);
      out[dst + 2] = scale(Number.parseInt(readToken(), 10) || 0);
      out[dst + 3] = 255;
    }
  } else if (magic === 4) {
    // Binary PBM
    const rowBytes = Math.ceil(width / 8);
    for (let y = 0; y < height; y += 1) {
      const rowStart = pos + y * rowBytes;
      for (let x = 0; x < width; x += 1) {
        const byte = bytes[rowStart + (x >>> 3)] ?? 0;
        const bit = (byte >>> (7 - (x & 7))) & 1;
        const v = bit === 1 ? 0 : 255;
        const dst = (y * width + x) * 4;
        out[dst] = v;
        out[dst + 1] = v;
        out[dst + 2] = v;
        out[dst + 3] = 255;
      }
    }
  } else if (magic === 5) {
    // Binary PGM
    const twoByte = maxVal > 255;
    for (let i = 0; i < width * height; i += 1) {
      const raw = twoByte ? u16BE(bytes, pos + i * 2) : (bytes[pos + i] ?? 0);
      const v = scale(raw);
      const dst = i * 4;
      out[dst] = v;
      out[dst + 1] = v;
      out[dst + 2] = v;
      out[dst + 3] = 255;
    }
  } else {
    // Binary PPM (P6)
    const twoByte = maxVal > 255;
    const stride = twoByte ? 6 : 3;
    for (let i = 0; i < width * height; i += 1) {
      const p = pos + i * stride;
      if (p + stride > bytes.length) break;
      const dst = i * 4;
      out[dst] = scale(twoByte ? u16BE(bytes, p) : bytes[p]);
      out[dst + 1] = scale(twoByte ? u16BE(bytes, p + 2) : bytes[p + 1]);
      out[dst + 2] = scale(twoByte ? u16BE(bytes, p + 4) : bytes[p + 2]);
      out[dst + 3] = 255;
    }
  }

  return { width, height, data: out, hasAlpha: false };
}

/* ─────────────────────────────────────────────────────────────────────────── *
 * 6. PSD (Adobe Photoshop) Flattened Composite Image Decoder
 * ─────────────────────────────────────────────────────────────────────────── */

function decodePackBitsRow(
  src: Uint8Array,
  start: number,
  byteLength: number,
  dest: Uint8Array,
  destOffset: number,
  expectedBytes: number,
): void {
  let p = start;
  const end = Math.min(src.length, start + byteLength);
  let outPos = destOffset;
  const outEnd = destOffset + expectedBytes;

  while (p < end && outPos < outEnd) {
    const n = src[p++];
    if (n <= 127) {
      const count = n + 1;
      for (let i = 0; i < count && p < end && outPos < outEnd; i += 1) {
        dest[outPos++] = src[p++];
      }
    } else if (n >= 129) {
      const count = 257 - n;
      if (p >= end) break;
      const val = src[p++];
      for (let i = 0; i < count && outPos < outEnd; i += 1) {
        dest[outPos++] = val;
      }
    }
    // n === 128 is a PackBits no-op
  }
}

export function decodePsd(bytes: Uint8Array): DecodedRgbaImage {
  if (
    bytes.length < 26 ||
    bytes[0] !== 0x38 ||
    bytes[1] !== 0x42 ||
    bytes[2] !== 0x50 ||
    bytes[3] !== 0x53
  ) {
    throw new Error("Berkas PSD tidak valid.");
  }

  const version = u16BE(bytes, 4);
  if (version !== 1) {
    throw new Error("Hanya berkas PSD standar (bukan PSB) yang didukung.");
  }

  const channels = u16BE(bytes, 12);
  const height = u32BE(bytes, 14);
  const width = u32BE(bytes, 18);
  const depth = u16BE(bytes, 22);
  const colorMode = u16BE(bytes, 24); // 1=Grayscale, 2=Indexed, 3=RGB, 4=CMYK

  assertDimensions(width, height, "PSD");
  if (depth !== 8 && depth !== 16) {
    throw new Error(`Kedalaman warna PSD (${depth}-bit) belum didukung. Simpan sebagai 8-bit atau 16-bit.`);
  }
  if (![1, 2, 3, 4].includes(colorMode)) {
    throw new Error("Mode warna PSD belum didukung (gunakan RGB, CMYK, Grayscale, atau Indexed).");
  }
  if (channels < 1 || channels > 56) {
    throw new Error("Jumlah kanal PSD tidak valid.");
  }

  // Section 2: Color Mode Data
  let pos = 26;
  if (pos + 4 > bytes.length) throw new Error("Berkas PSD terpotong.");
  const colorModeLen = u32BE(bytes, pos);
  pos += 4;
  const colorModeData = bytes.subarray(pos, pos + colorModeLen);
  pos += colorModeLen;

  // Section 3: Image Resources
  if (pos + 4 > bytes.length) throw new Error("Berkas PSD terpotong.");
  const resourcesLen = u32BE(bytes, pos);
  pos += 4 + resourcesLen;

  // Section 4: Layer & Mask Information
  if (pos + 4 > bytes.length) throw new Error("Berkas PSD terpotong.");
  const layerMaskLen = u32BE(bytes, pos);
  pos += 4 + layerMaskLen;

  // Section 5: Flattened Composite Image Data
  if (pos + 2 > bytes.length) {
    throw new Error("Berkas PSD tidak menyertakan pratinjau komposit (aktifkan Maximize Compatibility saat menyimpan).");
  }
  const compression = u16BE(bytes, pos);
  pos += 2;
  if (compression !== 0 && compression !== 1) {
    throw new Error(`Kompresi data gambar PSD (${compression}) tidak didukung.`);
  }

  const neededChannels =
    colorMode === 3
      ? Math.min(channels, 4)
      : colorMode === 4
        ? Math.min(channels, 5)
        : colorMode === 1
          ? Math.min(channels, 2)
          : 1;

  const bytesPerSample = depth === 16 ? 2 : 1;
  const rowByteWidth = width * bytesPerSample;
  const planeByteLength = height * rowByteWidth;
  const planes: Uint8Array[] = [];

  if (compression === 0) {
    for (let c = 0; c < neededChannels; c += 1) {
      const start = pos + c * planeByteLength;
      if (start + planeByteLength > bytes.length) {
        throw new Error("Data gambar komposit PSD tidak lengkap.");
      }
      planes.push(bytes.subarray(start, start + planeByteLength));
    }
  } else {
    // PackBits RLE: scanline byte counts table (2 bytes * height * totalChannels)
    const totalRows = height * channels;
    const tableOffset = pos;
    pos += totalRows * 2;
    if (pos > bytes.length) {
      throw new Error("Tabel RLE PSD terpotong.");
    }
    let dataPos = pos;
    for (let c = 0; c < channels; c += 1) {
      const want = c < neededChannels;
      const plane = want ? new Uint8Array(planeByteLength) : null;
      for (let y = 0; y < height; y += 1) {
        const rowLen = u16BE(bytes, tableOffset + (c * height + y) * 2);
        if (plane) {
          decodePackBitsRow(bytes, dataPos, rowLen, plane, y * rowByteWidth, rowByteWidth);
        }
        dataPos += rowLen;
      }
      if (plane) planes.push(plane);
    }
  }

  const sample8 = (plane: Uint8Array, idx: number): number =>
    depth === 16 ? plane[idx * 2] : plane[idx];

  const pixelCount = width * height;
  const out = new Uint8ClampedArray(pixelCount * 4);
  let hasAlpha = false;

  if (colorMode === 3) {
    // RGB / RGBA
    const hasAlphaPlane = planes.length >= 4;
    for (let i = 0; i < pixelCount; i += 1) {
      const dst = i * 4;
      out[dst] = sample8(planes[0], i);
      out[dst + 1] = sample8(planes[1] ?? planes[0], i);
      out[dst + 2] = sample8(planes[2] ?? planes[0], i);
      const a = hasAlphaPlane ? sample8(planes[3], i) : 255;
      out[dst + 3] = a;
      if (a < 255) hasAlpha = true;
    }
  } else if (colorMode === 4) {
    // CMYK (Photoshop stores inverted CMYK values: 255 = 0% ink, 0 = 100% ink)
    const hasAlphaPlane = planes.length >= 5;
    for (let i = 0; i < pixelCount; i += 1) {
      const c = 1 - sample8(planes[0], i) / 255;
      const m = 1 - sample8(planes[1] ?? planes[0], i) / 255;
      const y = 1 - sample8(planes[2] ?? planes[0], i) / 255;
      const k = 1 - sample8(planes[3] ?? planes[0], i) / 255;
      const dst = i * 4;
      out[dst] = Math.round(255 * (1 - c) * (1 - k));
      out[dst + 1] = Math.round(255 * (1 - m) * (1 - k));
      out[dst + 2] = Math.round(255 * (1 - y) * (1 - k));
      const a = hasAlphaPlane ? sample8(planes[4], i) : 255;
      out[dst + 3] = a;
      if (a < 255) hasAlpha = true;
    }
  } else if (colorMode === 1) {
    // Grayscale
    const hasAlphaPlane = planes.length >= 2;
    for (let i = 0; i < pixelCount; i += 1) {
      const g = sample8(planes[0], i);
      const a = hasAlphaPlane ? sample8(planes[1], i) : 255;
      const dst = i * 4;
      out[dst] = g;
      out[dst + 1] = g;
      out[dst + 2] = g;
      out[dst + 3] = a;
      if (a < 255) hasAlpha = true;
    }
  } else if (colorMode === 2) {
    // Indexed (non-interleaved 256 R, 256 G, 256 B table)
    if (colorModeData.length < 768) {
      throw new Error("Palet warna PSD Indexed tidak lengkap.");
    }
    for (let i = 0; i < pixelCount; i += 1) {
      const idx = sample8(planes[0], i);
      const dst = i * 4;
      out[dst] = colorModeData[idx];
      out[dst + 1] = colorModeData[256 + idx];
      out[dst + 2] = colorModeData[512 + idx];
      out[dst + 3] = 255;
    }
  }

  return { width, height, data: out, hasAlpha };
}
