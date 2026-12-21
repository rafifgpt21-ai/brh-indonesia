/**
 * Lazy-loaded HEIC / HEIF / HIF decoder backed by `libheif-js` inline WASM (with libde265 HEVC).
 * Works identically in both Browser (zero initial bundle cost) and Node.js Server.
 */

import type { DecodedRgbaImage } from "./image-decoders";
import { MAX_IMAGE_PIXELS } from "./image-formats";

type LibHeifModule = ReturnType<typeof import("libheif-js/libheif-wasm/libheif-bundle.mjs").default>;

let libheifSingletonPromise: Promise<LibHeifModule> | null = null;

async function getLibheif(): Promise<LibHeifModule> {
  if (!libheifSingletonPromise) {
    libheifSingletonPromise = (async () => {
      const mod = await import("libheif-js/libheif-wasm/libheif-bundle.mjs");
      const factory = typeof mod.default === "function" ? mod.default : (mod as unknown as () => LibHeifModule);
      const instance = factory();
      if (instance.ready) {
        await instance.ready;
      }
      return instance;
    })().catch((err) => {
      libheifSingletonPromise = null;
      throw err;
    });
  }
  return libheifSingletonPromise;
}

export async function decodeHeicBytes(bytes: Uint8Array): Promise<DecodedRgbaImage> {
  const libheif = await getLibheif();
  const decoder = new libheif.HeifDecoder();
  const images = decoder.decode(bytes);

  try {
    if (!images || images.length === 0) {
      throw new Error("Berkas HEIC/HEIF tidak memiliki gambar yang dapat dibaca.");
    }

    // Prefer the primary image; otherwise pick the highest-resolution frame (skip tiny thumbnails)
    let chosen = images[0];
    let bestArea = chosen.get_width() * chosen.get_height();
    for (const img of images) {
      if (typeof img.is_primary === "function" && img.is_primary()) {
        chosen = img;
        break;
      }
      const area = img.get_width() * img.get_height();
      if (area > bestArea) {
        bestArea = area;
        chosen = img;
      }
    }

    const width = chosen.get_width();
    const height = chosen.get_height();
    if (!width || !height || width > 32768 || height > 32768 || width * height > MAX_IMAGE_PIXELS) {
      throw new Error("Resolusi gambar HEIC/HEIF tidak valid atau melebihi batas 64 megapiksel.");
    }

    const rgba = new Uint8ClampedArray(width * height * 4);
    const displayed = await new Promise<{ data: Uint8ClampedArray; width: number; height: number }>(
      (resolve, reject) => {
        chosen.display({ data: rgba, width, height }, (result) => {
          if (!result) {
            reject(new Error("Gagal mendekode gambar HEIC/HEIF."));
            return;
          }
          resolve(result);
        });
      },
    );

    let hasAlpha = false;
    for (let i = 3; i < displayed.data.length; i += 4) {
      if (displayed.data[i] < 255) {
        hasAlpha = true;
        break;
      }
    }

    return {
      width: displayed.width,
      height: displayed.height,
      data: displayed.data,
      hasAlpha,
    };
  } finally {
    for (const img of images) {
      try {
        img.free();
      } catch {
        // Ignore cleanup errors
      }
    }
    try {
      decoder.decoder?.delete?.();
    } catch {
      // Ignore cleanup errors
    }
  }
}
