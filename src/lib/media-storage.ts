import "server-only";

import crypto from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { getR2, hasR2Config } from "./r2";

const LOCAL_UPLOAD_DIR = path.resolve(process.cwd(), ".next/brhid-uploads");
const UPLOAD_URL_PREFIX = "/api/media/uploads/";
const SAFE_KEY_SEGMENT_RE = /^[a-zA-Z0-9._-]+$/;

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/avif": ".avif",
  "application/pdf": ".pdf",
  "audio/mpeg": ".mp3",
  "audio/mp3": ".mp3",
  "audio/mp4": ".m4a",
  "audio/wav": ".wav",
  "audio/ogg": ".ogg",
  "audio/webm": ".webm",
};

const EXT_TO_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".pdf": "application/pdf",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".webm": "audio/webm",
};

export type UploadKind = "cover" | "image" | "pdf" | "avatar" | "audio" | "banner";

export function isValidUploadKey(key: string): boolean {
  if (!key || !key.startsWith("uploads/")) return false;
  const segments = key.split("/");
  if (segments.length < 3 || segments.length > 6) return false;
  return segments.every((seg) => seg !== "." && seg !== ".." && SAFE_KEY_SEGMENT_RE.test(seg));
}

export function extractUploadKeyFromUrl(url: string | null | undefined): string | null {
  if (!url || !url.startsWith(UPLOAD_URL_PREFIX)) return null;
  const key = decodeURIComponent(url.slice(UPLOAD_URL_PREFIX.length));
  return isValidUploadKey(key) ? key : null;
}

export function getMimeFromKey(key: string): string {
  const ext = path.extname(key).toLowerCase();
  return EXT_TO_MIME[ext] ?? "application/octet-stream";
}

export async function storeUploadedMedia(params: {
  buffer: Buffer;
  contentType: string;
  kind: UploadKind;
  originalName?: string;
}): Promise<{ key: string; url: string; size: number; contentType: string }> {
  const ext = MIME_TO_EXT[params.contentType];
  if (!ext) {
    throw new Error("Tipe berkas tidak didukung.");
  }

  const now = new Date();
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const safeBase = (params.originalName ?? "media")
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32) || "media";
  const rand = crypto.randomBytes(6).toString("hex");
  const key = `uploads/${params.kind}/${yyyy}/${mm}/${safeBase}-${rand}${ext}`;

  if (hasR2Config()) {
    const { client, bucket } = getR2();
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: params.buffer,
        ContentLength: params.buffer.byteLength,
        ContentType: params.contentType,
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );
  } else {
    const targetPath = path.join(LOCAL_UPLOAD_DIR, key);
    await mkdir(path.dirname(targetPath), { recursive: true });
    await writeFile(targetPath, params.buffer);
  }

  return {
    key,
    url: `${UPLOAD_URL_PREFIX}${key}`,
    size: params.buffer.byteLength,
    contentType: params.contentType,
  };
}

export async function readUploadedMedia(
  key: string,
): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  if (!isValidUploadKey(key)) return null;

  if (hasR2Config()) {
    try {
      const { client, bucket } = getR2();
      const obj = await client.send(
        new GetObjectCommand({
          Bucket: bucket,
          Key: key,
        }),
      );
      if (obj.Body) {
        const bytes = await obj.Body.transformToByteArray();
        return {
          bytes,
          contentType: obj.ContentType || getMimeFromKey(key),
        };
      }
    } catch {
      // Fall through to local fallback
    }
  }

  try {
    const localPath = path.join(LOCAL_UPLOAD_DIR, key);
    const bytes = await readFile(localPath);
    return {
      bytes,
      contentType: getMimeFromKey(key),
    };
  } catch {
    return null;
  }
}

export async function deleteUploadedMediaUrls(urls: string[]): Promise<void> {
  const keys = Array.from(
    new Set(
      urls
        .map((u) => extractUploadKeyFromUrl(u))
        .filter((k): k is string => Boolean(k)),
    ),
  );
  if (keys.length === 0) return;

  for (const key of keys) {
    if (hasR2Config()) {
      try {
        const { client, bucket } = getR2();
        await client.send(
          new DeleteObjectCommand({
            Bucket: bucket,
            Key: key,
          }),
        );
      } catch {
        // Ignore
      }
    } else {
      try {
        await unlink(path.join(LOCAL_UPLOAD_DIR, key));
      } catch {
        // Ignore
      }
    }
  }
}
