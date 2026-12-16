import { readFile } from "node:fs/promises";
import path from "node:path";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import type { NextRequest } from "next/server";
import { getR2, hasR2Config } from "@/lib/r2";

const R2_PLACEHOLDER_PREFIX = "placeholders";
const SAFE_FILENAME_RE = /^[a-z0-9][a-z0-9-]*\.(jpg|jpeg|png|webp|avif)$/i;

const CONTENT_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
};

function getContentType(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  return CONTENT_TYPES[ext] ?? "application/octet-stream";
}

async function readLocalFallback(filename: string): Promise<Uint8Array | null> {
  const localPath = path.resolve(process.cwd(), "public/images/news", filename);
  try {
    return await readFile(localPath);
  } catch {
    return null;
  }
}

async function handlePlaceholderRequest(
  ctx: RouteContext<"/api/media/placeholders/[filename]">,
  method: "GET" | "HEAD",
) {
  const { filename } = await ctx.params;

  if (!SAFE_FILENAME_RE.test(filename)) {
    return new Response(method === "HEAD" ? null : "Not found", { status: 404 });
  }

  if (hasR2Config()) {
    try {
      const { client, bucket } = getR2();
      const object = await client.send(
        new GetObjectCommand({
          Bucket: bucket,
          Key: `${R2_PLACEHOLDER_PREFIX}/${filename}`,
        }),
      );

      if (object.Body) {
        const bytes = await object.Body.transformToByteArray();
        const buf = Buffer.from(bytes);
        return new Response(method === "HEAD" ? null : buf, {
          status: 200,
          headers: {
            "Content-Type": object.ContentType || getContentType(filename),
            "Content-Length": String(buf.byteLength),
            "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
          },
        });
      }
    } catch {
      // Fall back to local demo file during offline development if available
    }
  }

  const localBytes = await readLocalFallback(filename);
  if (localBytes) {
    const buf = Buffer.from(localBytes);
    return new Response(method === "HEAD" ? null : buf, {
      status: 200,
      headers: {
        "Content-Type": getContentType(filename),
        "Content-Length": String(buf.byteLength),
        "Cache-Control": "public, max-age=3600",
      },
    });
  }

  return new Response(method === "HEAD" ? null : "Not found", { status: 404 });
}

export async function GET(
  _req: NextRequest,
  ctx: RouteContext<"/api/media/placeholders/[filename]">,
) {
  return handlePlaceholderRequest(ctx, "GET");
}

export async function HEAD(
  _req: NextRequest,
  ctx: RouteContext<"/api/media/placeholders/[filename]">,
) {
  return handlePlaceholderRequest(ctx, "HEAD");
}
