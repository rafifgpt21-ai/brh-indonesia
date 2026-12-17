import { readFile } from "node:fs/promises";
import path from "node:path";
import { GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import type { NextRequest } from "next/server";
import { STATIC_PLACEHOLDER_FILES } from "@/lib/media-url";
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

const LONG_CDN_CACHE_HEADERS = {
  "Cache-Control": "public, max-age=2592000, s-maxage=31536000, immutable",
  "CDN-Cache-Control": "public, s-maxage=31536000, immutable",
  "Vercel-CDN-Cache-Control": "public, s-maxage=31536000, immutable",
  "X-Content-Type-Options": "nosniff",
} as const;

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

  // Permanently redirect bundled placeholders to static `/images/news/<file>` on Vercel CDN
  // (0 R2 Class B ops, 0 Origin Transfer on subsequent requests)
  const lower = filename.toLowerCase();
  if (STATIC_PLACEHOLDER_FILES.has(lower)) {
    return new Response(null, {
      status: 308,
      headers: {
        Location: `/images/news/${lower}`,
        ...LONG_CDN_CACHE_HEADERS,
      },
    });
  }

  // Prefer local static copy before touching R2
  const localBytes = await readLocalFallback(filename);
  if (localBytes) {
    const buf = new Uint8Array(localBytes);
    return new Response(method === "HEAD" ? null : buf, {
      status: 200,
      headers: {
        "Content-Type": getContentType(filename),
        "Content-Length": String(buf.byteLength),
        ...LONG_CDN_CACHE_HEADERS,
      },
    });
  }

  if (hasR2Config()) {
    try {
      const { client, bucket } = getR2();
      const key = `${R2_PLACEHOLDER_PREFIX}/${filename}`;

      if (method === "HEAD") {
        const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
        return new Response(null, {
          status: 200,
          headers: {
            "Content-Type": head.ContentType || getContentType(filename),
            ...(head.ContentLength !== undefined ? { "Content-Length": String(head.ContentLength) } : {}),
            ...LONG_CDN_CACHE_HEADERS,
          },
        });
      }

      const object = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      if (object.Body) {
        const stream =
          typeof object.Body.transformToWebStream === "function"
            ? (object.Body.transformToWebStream() as ReadableStream<Uint8Array>)
            : new Uint8Array(await object.Body.transformToByteArray());
        return new Response(stream, {
          status: 200,
          headers: {
            "Content-Type": object.ContentType || getContentType(filename),
            ...(object.ContentLength !== undefined ? { "Content-Length": String(object.ContentLength) } : {}),
            ...LONG_CDN_CACHE_HEADERS,
          },
        });
      }
    } catch {
      // Not found in R2
    }
  }

  return new Response(method === "HEAD" ? null : "Not found", {
    status: 404,
    headers: { "Cache-Control": "public, max-age=60, s-maxage=300" },
  });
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
