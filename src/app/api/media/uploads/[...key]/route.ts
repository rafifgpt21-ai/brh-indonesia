import type { NextRequest } from "next/server";
import { isValidUploadKey, readUploadedMedia } from "@/lib/media-storage";

export async function GET(
  _req: NextRequest,
  ctx: RouteContext<"/api/media/uploads/[...key]">,
) {
  const { key: segments } = await ctx.params;
  const fullKey = segments.join("/");

  if (!isValidUploadKey(fullKey)) {
    return new Response("Not found", { status: 404 });
  }

  const found = await readUploadedMedia(fullKey);
  if (!found) {
    return new Response("Not found", { status: 404 });
  }

  const headers: Record<string, string> = {
    "Content-Type": found.contentType,
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  };

  if (found.contentType === "application/pdf") {
    headers["Content-Disposition"] = "inline";
  }

  return new Response(Buffer.from(found.bytes), {
    status: 200,
    headers,
  });
}
