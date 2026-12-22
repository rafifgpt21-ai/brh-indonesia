"use client";

import { compressImageCompactFallback } from "./image-compression";

export interface SafeJsonResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
  isHtml: boolean;
}

function describeNonJsonHttpError(res: Response, fallbackError: string, bodySnippet: string): string {
  const status = res.status;
  const lower = bodySnippet.toLowerCase();

  if (status === 413 || lower.includes("413") || lower.includes("request entity too large")) {
    return "Ukuran berkas ditolak oleh batas unggahan server (HTTP 413). Perkecil ukuran berkas lalu coba lagi.";
  }
  if (
    status === 401 ||
    res.redirected && res.url.includes("/redaksi/masuk")
  ) {
    return "Sesi masuk berakhir. Silakan muat ulang halaman dan masuk kembali.";
  }
  if (status === 403) {
    return "Permintaan ditolak oleh server atau firewall (HTTP 403). Coba muat ulang halaman.";
  }
  if (status === 404) {
    return "Layanan API tidak ditemukan (HTTP 404). Muat ulang halaman lalu coba lagi.";
  }
  if (status === 502 || status === 503 || status === 504) {
    return `Server sedang sibuk atau memulai ulang (HTTP ${status}). Tunggu beberapa detik lalu coba lagi.`;
  }
  if (status >= 500) {
    return `Terjadi gangguan di server saat memproses permintaan (HTTP ${status}). Silakan coba lagi.`;
  }
  return `${fallbackError} (respons server tidak valid, HTTP ${status}).`;
}

/**
 * Safely parses JSON from a `fetch()` Response without ever throwing raw
 * `Unexpected token '<', "<!DOCTYPE "... is not valid JSON` syntax errors
 * when a server, reverse proxy, CDN, or auth redirect returns an HTML error page.
 */
export async function readJsonSafe<T extends { ok?: boolean; error?: string }>(
  res: Response,
  fallbackError = "Gagal memproses respons server.",
): Promise<SafeJsonResult<T>> {
  let rawText = "";
  try {
    rawText = await res.text();
  } catch {
    return {
      ok: false,
      status: res.status,
      data: null,
      error: "Koneksi terputus saat membaca respons server. Coba lagi.",
      isHtml: false,
    };
  }

  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      ok: false,
      status: res.status,
      data: null,
      error: res.ok
        ? fallbackError
        : describeNonJsonHttpError(res, fallbackError, ""),
      isHtml: false,
    };
  }

  const looksHtml =
    trimmed.startsWith("<!") ||
    trimmed.startsWith("<html") ||
    trimmed.startsWith("<HTML") ||
    trimmed.startsWith("<head") ||
    trimmed.startsWith("<body");

  if (!looksHtml) {
    try {
      const parsed = JSON.parse(trimmed) as T;
      const isOk = res.ok && parsed?.ok !== false;
      return {
        ok: isOk,
        status: res.status,
        data: parsed,
        error: isOk ? null : (parsed?.error ?? fallbackError),
        isHtml: false,
      };
    } catch {
      // Fall through to structured non-JSON error handling
    }
  }

  return {
    ok: false,
    status: res.status,
    data: null,
    error: describeNonJsonHttpError(res, fallbackError, trimmed.slice(0, 300)),
    isHtml: looksHtml,
  };
}

export interface UploadMediaResponsePayload {
  ok?: boolean;
  assetId?: string;
  url?: string;
  key?: string;
  size?: number;
  originalSize?: number;
  savedPercent?: number;
  width?: number | null;
  height?: number | null;
  contentType?: string;
  sourceFormat?: string;
  animated?: boolean;
  error?: string;
}

export interface UploadMediaSafeParams {
  file: File;
  kind: "cover" | "image" | "pdf" | "avatar" | "audio" | "banner";
  originalSize?: number;
  width?: number;
  height?: number;
  clientOptimized?: boolean;
  animated?: boolean;
  folder?: string;
  caption?: string;
  credit?: string;
}

function buildUploadFormData(params: UploadMediaSafeParams, fileOverride?: File, dimsOverride?: { width: number; height: number }): FormData {
  const fd = new FormData();
  const activeFile = fileOverride ?? params.file;
  fd.append("file", activeFile);
  fd.append("kind", params.kind);
  if (params.folder) fd.append("folder", params.folder);
  if (params.caption) fd.append("caption", params.caption);
  if (params.credit) fd.append("credit", params.credit);

  if (params.kind !== "pdf" && params.kind !== "audio") {
    const orig = params.originalSize ?? params.file.size;
    fd.append("originalSize", String(orig));
    const w = dimsOverride?.width ?? params.width;
    const h = dimsOverride?.height ?? params.height;
    if (w && w > 0) fd.append("width", String(w));
    if (h && h > 0) fd.append("height", String(h));
    if (fileOverride ? activeFile.type === "image/webp" : params.clientOptimized) {
      fd.append("clientOptimized", "1");
    }
  }
  return fd;
}

/**
 * Uploads a media file to `/api/media/upload` with safe JSON parsing and automatic
 * transparent compact-WebP retry if a strict reverse proxy returns HTTP 413.
 */
export async function uploadMediaFileSafe(
  params: UploadMediaSafeParams,
): Promise<SafeJsonResult<UploadMediaResponsePayload>> {
  const send = async (fd: FormData) => {
    const res = await fetch("/api/media/upload", {
      method: "POST",
      body: fd,
    });
    return readJsonSafe<UploadMediaResponsePayload>(res, "Gagal mengunggah berkas.");
  };

  let result = await send(buildUploadFormData(params));

  // If a strict reverse proxy (e.g. Nginx with small client_max_body_size) rejects with 413
  // on a static image, transparently re-compress smaller (< 320 KB WebP) and retry once.
  const isImageKind = params.kind !== "pdf" && params.kind !== "audio";
  if (!result.ok && result.status === 413 && isImageKind && !params.animated && params.file.size > 300 * 1024) {
    const compact = await compressImageCompactFallback(params.file, 320 * 1024);
    if (compact) {
      result = await send(
        buildUploadFormData(params, compact.file, { width: compact.width, height: compact.height }),
      );
    }
  }

  return result;
}
