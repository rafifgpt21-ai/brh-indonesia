import { NextResponse, type NextRequest } from "next/server";
import { unstable_cache } from "next/cache";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import { getPermissions } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { getCurrentReader } from "@/lib/reader-auth";
import { serializeComment } from "@/lib/serializers";
import { getSiteSettingsServer } from "@/lib/site-config";

const BLOCKED_WORDS = ["judi", "slot gacor", "bokep", "anjing", "bangsat", "kontol", "memek"];

const createCommentSchema = z.object({
  articleId: z.string().min(1),
  authorName: z.string().trim().min(2, "Nama minimal 2 karakter.").max(80),
  authorEmail: z.string().trim().email("Email tidak valid.").optional().or(z.literal("")),
  body: z.string().trim().min(4, "Komentar minimal 4 karakter.").max(1200),
  parentId: z.string().optional().nullable(),
});

const patchCommentSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["PENDING", "APPROVED", "HIDDEN", "SPAM"]),
});

const loadApprovedCommentsCached = unstable_cache(
  async (articleId: string) => {
    const prisma = getPrisma();
    const rows = await prisma.articleComment.findMany({
      where: { articleId, status: "APPROVED" },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return rows.map(serializeComment);
  },
  ["public-approved-comments"],
  { revalidate: 300, tags: [CACHE_TAGS.COMMENTS] },
);

export async function GET(request: NextRequest) {
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: true, comments: [] });
  const scope = request.nextUrl.searchParams.get("scope") ?? "public";
  const articleId = request.nextUrl.searchParams.get("articleId");
  const prisma = getPrisma();

  if (scope === "studio") {
    const session = await getCurrentSession();
    if (!session || !getPermissions(session.account).canModerateCommunity) {
      return NextResponse.json({ ok: false, error: "Tidak memiliki izin moderasi komentar." }, { status: 403 });
    }
    const rows = await prisma.articleComment.findMany({
      include: { article: { select: { title: true, slug: true } } },
      orderBy: { createdAt: "desc" },
      take: 150,
    });
    return NextResponse.json(
      { ok: true, comments: rows.map(serializeComment) },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }

  if (!articleId) return NextResponse.json({ ok: true, comments: [] });
  const comments = await loadApprovedCommentsCached(articleId);
  return NextResponse.json(
    { ok: true, comments },
    {
      headers: {
        "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=3600",
        "CDN-Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
        "Vercel-CDN-Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
      },
    },
  );
}

export async function POST(request: Request) {
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: false, error: "Layanan belum tersedia." }, { status: 503 });
  const settings = await getSiteSettingsServer();
  if (!settings.features.commentsEnabled) {
    return NextResponse.json({ ok: false, error: "Komentar sedang dinonaktifkan oleh redaksi." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }
  const parsed = createCommentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Komentar tidak valid." }, { status: 400 });
  }

  const prisma = getPrisma();
  const article = await prisma.article.findUnique({
    where: { id: parsed.data.articleId },
    select: { id: true, slug: true, allowComments: true, status: true },
  });
  if (!article || article.status !== "PUBLISHED" || !article.allowComments) {
    return NextResponse.json({ ok: false, error: "Komentar ditutup untuk berita ini." }, { status: 403 });
  }

  const reader = await getCurrentReader();
  const lowerBody = parsed.data.body.toLowerCase();
  const hasBlocked = BLOCKED_WORDS.some((w) => lowerBody.includes(w));
  const initialStatus = hasBlocked
    ? "SPAM"
    : settings.features.commentsAutoApprove
      ? "APPROVED"
      : "PENDING";

  const created = await prisma.articleComment.create({
    data: {
      articleId: article.id,
      readerId: reader?.id ?? null,
      authorName: reader?.name || parsed.data.authorName,
      authorEmail: reader?.email || parsed.data.authorEmail || "",
      body: parsed.data.body,
      status: initialStatus,
      parentId: parsed.data.parentId || null,
    },
  });

  if (initialStatus === "APPROVED") {
    invalidateCacheTags(
      [CACHE_TAGS.COMMENTS, CACHE_TAGS.ARTICLES],
      [`/berita/${article.slug}`, `/live/${article.slug}`],
    );
  }

  return NextResponse.json(
    {
      ok: true,
      comment: serializeComment(created),
      pendingModeration: initialStatus !== "APPROVED",
    },
    { status: 201 },
  );
}

export async function PATCH(request: Request) {
  const session = await getCurrentSession();
  if (!session || !getPermissions(session.account).canModerateCommunity) {
    return NextResponse.json({ ok: false, error: "Tidak memiliki izin moderasi." }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }
  const parsed = patchCommentSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Status tidak valid." }, { status: 400 });

  const prisma = getPrisma();
  const updated = await prisma.articleComment.update({
    where: { id: parsed.data.id },
    data: { status: parsed.data.status },
    include: { article: { select: { title: true, slug: true } } },
  });
  invalidateCacheTags(
    [CACHE_TAGS.COMMENTS, CACHE_TAGS.ARTICLES],
    updated.article?.slug ? [`/berita/${updated.article.slug}`, `/live/${updated.article.slug}`] : [],
  );
  return NextResponse.json({ ok: true, comment: serializeComment(updated) });
}

export async function DELETE(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session || !getPermissions(session.account).canModerateCommunity) {
    return NextResponse.json({ ok: false, error: "Tidak memiliki izin." }, { status: 403 });
  }
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ ok: false, error: "ID wajib diisi." }, { status: 400 });
  const prisma = getPrisma();
  const existing = await prisma.articleComment
    .findUnique({ where: { id }, include: { article: { select: { slug: true } } } })
    .catch(() => null);
  await prisma.articleComment.delete({ where: { id } }).catch(() => {});
  invalidateCacheTags(
    [CACHE_TAGS.COMMENTS, CACHE_TAGS.ARTICLES],
    existing?.article?.slug ? [`/berita/${existing.article.slug}`, `/live/${existing.article.slug}`] : [],
  );
  return NextResponse.json({ ok: true });
}
