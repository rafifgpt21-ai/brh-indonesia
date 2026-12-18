import { NextResponse, type NextRequest } from "next/server";
import { unstable_cache } from "next/cache";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import { getPermissions, hasAnyTokenScope, hasTokenScope } from "@/lib/permissions";
import { getPrisma } from "@/lib/prisma";
import { AUTHOR_SELECT } from "@/lib/public-data";
import { serializeLiveEntry } from "@/lib/serializers";

const createEntrySchema = z.object({
  title: z.string().trim().max(180).optional().default(""),
  content: z.string().trim().min(4, "Isi pembaruan minimal 4 karakter.").max(3000),
  imageUrl: z.string().trim().optional(),
  imageCaption: z.string().trim().max(240).optional(),
  isPinned: z.boolean().optional().default(false),
});

const patchEntrySchema = z.object({
  entryId: z.string().min(1),
  status: z.enum(["PENDING", "PUBLISHED"]).optional(),
  isPinned: z.boolean().optional(),
  title: z.string().trim().max(180).optional(),
  content: z.string().trim().min(4).max(3000).optional(),
});

const loadPublicLiveBlogCached = unstable_cache(
  async (idOrSlug: string) => {
    const prisma = getPrisma();
    const article = await prisma.article.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
      select: { id: true, title: true, slug: true, liveBlogStatus: true, isLiveBlog: true, updatedAt: true },
    });
    if (!article) return null;

    const rows = await prisma.liveBlogEntry.findMany({
      where: { articleId: article.id, status: "PUBLISHED" },
      include: { author: { select: AUTHOR_SELECT } },
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
      take: 100,
    });
    const entries = rows.map(serializeLiveEntry);
    const version = `${article.liveBlogStatus}:${article.updatedAt.getTime()}:${entries.length}:${entries[0]?.id ?? ""}`;
    return {
      article: {
        id: article.id,
        title: article.title,
        slug: article.slug,
        liveBlogStatus: article.liveBlogStatus,
        isLiveBlog: article.isLiveBlog,
      },
      entries,
      etag: `"live-${version}"`,
    };
  },
  ["public-live-blog-entries"],
  { revalidate: 30, tags: [CACHE_TAGS.ARTICLES] },
);

export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/api/articles/[id]/live">,
) {
  const { id } = await ctx.params;
  const scope = request.nextUrl.searchParams.get("scope");

  // Studio scope requires auth and returns unpublished PENDING entries too
  if (scope === "studio") {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
    }
    if (!hasTokenScope(session.account, "studio:read")) {
      return NextResponse.json({ ok: false, error: "Token tidak memiliki izin membaca liputan studio (studio:read)." }, { status: 403 });
    }
    const prisma = getPrisma();
    const article = await prisma.article.findFirst({
      where: { OR: [{ id }, { slug: id }] },
      select: { id: true, title: true, slug: true, liveBlogStatus: true, isLiveBlog: true },
    });
    if (!article) return NextResponse.json({ ok: false, error: "Liputan langsung tidak ditemukan." }, { status: 404 });

    const rows = await prisma.liveBlogEntry.findMany({
      where: { articleId: article.id },
      include: { author: { select: AUTHOR_SELECT } },
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
      take: 100,
    });

    return NextResponse.json(
      { ok: true, article, entries: rows.map(serializeLiveEntry) },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }

  // Public readers share a single Edge CDN + unstable_cache snapshot (eliminates N-reader fan-out DB load!)
  const data = await loadPublicLiveBlogCached(id);
  if (!data) {
    return NextResponse.json({ ok: false, error: "Liputan langsung tidak ditemukan." }, { status: 404 });
  }

  const cacheHeaders = {
    ETag: data.etag,
    "Cache-Control": "public, max-age=15, s-maxage=30, stale-while-revalidate=120",
    "CDN-Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
    "Vercel-CDN-Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
  };

  const ifNoneMatch = request.headers.get("if-none-match");
  if (ifNoneMatch && ifNoneMatch.includes(data.etag)) {
    return new NextResponse(null, { status: 304, headers: cacheHeaders });
  }

  return NextResponse.json(
    {
      ok: true,
      article: data.article,
      entries: data.entries,
    },
    { headers: cacheHeaders },
  );
}

export async function POST(
  request: NextRequest,
  ctx: RouteContext<"/api/articles/[id]/live">,
) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!hasAnyTokenScope(session.account, ["live:write", "live:moderate"])) {
    return NextResponse.json({ ok: false, error: "Token tidak memiliki izin mengirim pembaruan liputan langsung (live:write)." }, { status: 403 });
  }

  const { id } = await ctx.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }

  const parsed = createEntrySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Data pembaruan tidak valid." }, { status: 400 });
  }

  const prisma = getPrisma();
  const article = await prisma.article.findUnique({ where: { id } });
  if (!article) return NextResponse.json({ ok: false, error: "Liputan langsung tidak ditemukan." }, { status: 404 });

  const perms = getPermissions(session.account);
  const status = perms.canPublish ? "PUBLISHED" : "PENDING";
  const blocks = parsed.data.imageUrl
    ? [
        {
          id: `live-img-${Date.now()}`,
          type: "image",
          content: "",
          url: parsed.data.imageUrl,
          caption: parsed.data.imageCaption || "",
          credit: session.account.name,
        },
      ]
    : [];

  const created = await prisma.liveBlogEntry.create({
    data: {
      articleId: article.id,
      authorId: session.account.id,
      title: parsed.data.title,
      content: parsed.data.content,
      blocksJson: JSON.stringify(blocks),
      status,
      isPinned: perms.canPublish ? parsed.data.isPinned : false,
    },
    include: { author: { select: AUTHOR_SELECT } },
  });

  // Ensure article marked as live blog and touch updatedAt
  await prisma.article.update({
    where: { id: article.id },
    data: { isLiveBlog: true, updatedAt: new Date() },
  });

  invalidateCacheTags([CACHE_TAGS.ARTICLES, CACHE_TAGS.HOMEPAGE], [`/live/${article.slug}`, `/berita/${article.slug}`]);
  return NextResponse.json({ ok: true, entry: serializeLiveEntry(created) }, { status: 201 });
}

export async function PATCH(
  request: NextRequest,
  ctx: RouteContext<"/api/articles/[id]/live">,
) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!hasAnyTokenScope(session.account, ["live:write", "live:moderate"])) {
    return NextResponse.json({ ok: false, error: "Token tidak memiliki izin mengirim pembaruan liputan langsung (live:write)." }, { status: 403 });
  }
  const perms = getPermissions(session.account);
  if ((!perms.canPublish && !perms.canEditAnyArticle) || !hasTokenScope(session.account, "live:moderate")) {
    return NextResponse.json({ ok: false, error: "Hanya editor yang dapat menyetujui atau menyematkan pembaruan." }, { status: 403 });
  }

  const { id } = await ctx.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }
  const parsed = patchEntrySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Data pembaruan tidak valid." }, { status: 400 });

  const prisma = getPrisma();
  const existing = await prisma.liveBlogEntry.findFirst({
    where: { id: parsed.data.entryId, articleId: id },
    include: { article: { select: { slug: true } } },
  });
  if (!existing) return NextResponse.json({ ok: false, error: "Entri tidak ditemukan." }, { status: 404 });

  const updated = await prisma.liveBlogEntry.update({
    where: { id: existing.id },
    data: {
      status: parsed.data.status ?? existing.status,
      isPinned: parsed.data.isPinned ?? existing.isPinned,
      title: parsed.data.title ?? existing.title,
      content: parsed.data.content ?? existing.content,
    },
    include: { author: { select: AUTHOR_SELECT } },
  });

  invalidateCacheTags(
    [CACHE_TAGS.ARTICLES],
    existing.article?.slug ? [`/live/${existing.article.slug}`, `/berita/${existing.article.slug}`] : [],
  );
  return NextResponse.json({ ok: true, entry: serializeLiveEntry(updated) });
}

export async function DELETE(
  request: NextRequest,
  ctx: RouteContext<"/api/articles/[id]/live">,
) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!hasAnyTokenScope(session.account, ["live:write", "live:moderate"])) {
    return NextResponse.json({ ok: false, error: "Token tidak memiliki izin mengirim pembaruan liputan langsung (live:write)." }, { status: 403 });
  }
  const { id } = await ctx.params;
  const entryId = request.nextUrl.searchParams.get("entryId");
  if (!entryId) return NextResponse.json({ ok: false, error: "ID entri wajib diisi." }, { status: 400 });

  const prisma = getPrisma();
  const entry = await prisma.liveBlogEntry.findFirst({
    where: { id: entryId, articleId: id },
    include: { article: { select: { slug: true } } },
  });
  if (!entry) return NextResponse.json({ ok: false, error: "Entri tidak ditemukan." }, { status: 404 });

  if ((entry.authorId !== session.account.id && !getPermissions(session.account).canEditAnyArticle) || !hasTokenScope(session.account, "live:moderate")) {
    return NextResponse.json({ ok: false, error: "Tidak memiliki izin menghapus entri ini." }, { status: 403 });
  }

  await prisma.liveBlogEntry.delete({ where: { id: entry.id } });
  invalidateCacheTags(
    [CACHE_TAGS.ARTICLES],
    entry.article?.slug ? [`/live/${entry.article.slug}`, `/berita/${entry.article.slug}`] : [],
  );
  return NextResponse.json({ ok: true });
}
