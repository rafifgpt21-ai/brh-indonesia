import type { NextRequest } from "next/server";
import { isValidUploadKey, readUploadedMedia } from "@/lib/media-storage";

async function handleUploadRequest(
  ctx: RouteContext<"/api/media/uploads/[...key]">,
  method: "GET" | "HEAD",
) {
  const { key: segments } = await ctx.params;
  const fullKey = segments.join("/");

  if (!isValidUploadKey(fullKey)) {
    return new Response(method === "HEAD" ? null : "Not found", { status: 404 });
  }

  const found = await readUploadedMedia(fullKey);
  if (!found) {
    return new Response(method === "HEAD" ? null : "Not found", { status: 404 });
  }

  const buf = Buffer.from(found.bytes);
  const headers: Record<string, string> = {
    "Content-Type": found.contentType,
    "Content-Length": String(buf.byteLength),
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  };

  if (found.contentType === "application/pdf") {
    headers["Content-Disposition"] = "inline";
  }

  return new Response(method === "HEAD" ? null : buf, {
    status: 200,
    headers,
  });
}

export async function GET(
  _req: NextRequest,
  ctx: RouteContext<"/api/media/uploads/[...key]">,
) {
  return handleUploadRequest(ctx, "GET");
}

export async function HEAD(
  _req: NextRequest,
  ctx: RouteContext<"/api/media/uploads/[...key]">,
) {
  return handleUploadRequest(ctx, "HEAD");
}
