import type { NextRequest } from "next/server";
import {
  getServerR2PublicBase,
  headUploadedMedia,
  isValidUploadKey,
  readUploadedMediaStream,
} from "@/lib/media-storage";

const IMMUTABLE_CACHE_HEADERS = {
  "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
  "CDN-Cache-Control": "public, s-maxage=31536000, immutable",
  "Vercel-CDN-Cache-Control": "public, s-maxage=31536000, immutable",
  "X-Content-Type-Options": "nosniff",
} as const;

async function handleUploadRequest(
  req: NextRequest,
  ctx: RouteContext<"/api/media/uploads/[...key]">,
  method: "GET" | "HEAD",
) {
  const { key: segments } = await ctx.params;
  const fullKey = segments.join("/");

  if (!isValidUploadKey(fullKey)) {
    return new Response(method === "HEAD" ? null : "Not found", {
      status: 404,
      headers: { "Cache-Control": "public, max-age=60, s-maxage=300" },
    });
  }

  // If a public Cloudflare R2 CDN domain is configured, permanently redirect at edge
  // so media bytes bypass Vercel Functions & Vercel Origin/Data Transfer completely.
  const r2PublicBase = getServerR2PublicBase();
  if (r2PublicBase) {
    return new Response(null, {
      status: 308,
      headers: {
        Location: `${r2PublicBase}/${fullKey}`,
        ...IMMUTABLE_CACHE_HEADERS,
      },
    });
  }

  // HEAD uses lightweight R2 HeadObjectCommand (0 bytes downloaded from R2!)
  if (method === "HEAD") {
    const meta = await headUploadedMedia(fullKey);
    if (!meta) {
      return new Response(null, {
        status: 404,
        headers: { "Cache-Control": "public, max-age=60, s-maxage=300" },
      });
    }
    const headers: Record<string, string> = {
      "Content-Type": meta.contentType,
      ...IMMUTABLE_CACHE_HEADERS,
    };
    if (meta.contentLength !== undefined) {
      headers["Content-Length"] = String(meta.contentLength);
    }
    if (meta.etag) {
      headers.ETag = meta.etag;
    }
    if (meta.contentType === "application/pdf") {
      headers["Content-Disposition"] = "inline";
    }
    return new Response(null, { status: 200, headers });
  }

  const found = await readUploadedMediaStream(fullKey);
  if (!found) {
    return new Response("Not found", {
      status: 404,
      headers: { "Cache-Control": "public, max-age=60, s-maxage=300" },
    });
  }

  const ifNoneMatch = req.headers.get("if-none-match");
  if (found.etag && ifNoneMatch && ifNoneMatch.includes(found.etag)) {
    if (found.body instanceof ReadableStream) {
      void found.body.cancel().catch(() => {});
    }
    return new Response(null, {
      status: 304,
      headers: {
        ETag: found.etag,
        ...IMMUTABLE_CACHE_HEADERS,
      },
    });
  }

  const headers: Record<string, string> = {
    "Content-Type": found.contentType,
    ...IMMUTABLE_CACHE_HEADERS,
  };
  if (found.contentLength !== undefined) {
    headers["Content-Length"] = String(found.contentLength);
  }
  if (found.etag) {
    headers.ETag = found.etag;
  }
  if (found.contentType === "application/pdf") {
    headers["Content-Disposition"] = "inline";
  }

  const body =
    found.body instanceof Uint8Array
      ? new Uint8Array(found.body)
      : found.body;

  return new Response(body, {
    status: 200,
    headers,
  });
}

export async function GET(
  req: NextRequest,
  ctx: RouteContext<"/api/media/uploads/[...key]">,
) {
  return handleUploadRequest(req, ctx, "GET");
}

export async function HEAD(
  req: NextRequest,
  ctx: RouteContext<"/api/media/uploads/[...key]">,
) {
  return handleUploadRequest(req, ctx, "HEAD");
}
