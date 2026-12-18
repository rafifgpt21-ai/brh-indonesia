import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getClientMetadata, getCurrentSession } from "@/lib/auth";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import { getPermissions, hasExpertClearance, hasTokenScope } from "@/lib/permissions";
import { getPrisma } from "@/lib/prisma";

const createCorrectionSchema = z.object({
  type: z.enum(["UPDATE", "CORRECTION", "RIGHT_OF_REPLY"]).default("CORRECTION"),
  summary: z.string().trim().min(10, "Isi keterangan ralat/pembaruan minimal 10 karakter.").max(600),
  linkedArticleId: z.string().optional().nullable(),
});

export async function GET(
  _request: NextRequest,
  ctx: RouteContext<"/api/articles/[id]/corrections">,
) {
  const { id } = await ctx.params;
  const prisma = getPrisma();
  const rows = await prisma.articleCorrection.findMany({
    where: { articleId: id },
    orderBy: { createdAt: "desc" },
    include: {
      linkedArticle: { select: { slug: true, title: true } },
      createdBy: { select: { name: true } },
    },
  });
  return NextResponse.json({
    ok: true,
    corrections: rows.map((r) => ({
      id: r.id,
      articleId: r.articleId,
      type: r.type,
      summary: r.summary,
      linkedArticleId: r.linkedArticleId,
      linkedArticleSlug: r.linkedArticle?.slug ?? null,
      linkedArticleTitle: r.linkedArticle?.title ?? null,
      createdByName: r.createdBy?.name ?? null,
      createdAt: r.createdAt.toISOString(),
    })),
  });
}

export async function POST(
  request: NextRequest,
  ctx: RouteContext<"/api/articles/[id]/corrections">,
) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  const perms = getPermissions(session.account);
  if ((!perms.canEditAnyArticle && !perms.canPublish) || !hasTokenScope(session.account, "articles:corrections")) {
    return NextResponse.json({ ok: false, error: "Hanya editor yang dapat menambahkan catatan ralat atau hak jawab." }, { status: 403 });
  }

  const { id } = await ctx.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }

  const parsed = createCorrectionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Data ralat tidak valid." }, { status: 400 });
  }

  const prisma = getPrisma();
  const article = await prisma.article.findUnique({
    where: { id },
    include: { expert: { select: { id: true, clearanceMode: true } } },
  });
  if (!article) return NextResponse.json({ ok: false, error: "Artikel tidak ditemukan." }, { status: 404 });

  if (
    article.expertId &&
    !hasExpertClearance(session.account, {
      id: article.expertId,
      clearanceMode: article.expert?.clearanceMode ?? "RESTRICTED",
    })
  ) {
    return NextResponse.json(
      { ok: false, error: "Anda tidak memiliki clearance untuk menambahkan catatan pada artikel Kolom Pakar ini." },
      { status: 403 },
    );
  }

  const created = await prisma.articleCorrection.create({
    data: {
      articleId: article.id,
      type: parsed.data.type,
      summary: parsed.data.summary,
      linkedArticleId: parsed.data.linkedArticleId || null,
      createdById: session.account.id,
    },
    include: {
      linkedArticle: { select: { slug: true, title: true } },
      createdBy: { select: { name: true } },
    },
  });

  const { ipAddress } = await getClientMetadata();
  await recordAuditLog({
    actorId: session.account.id,
    actorName: session.account.name,
    action: "ADD_CORRECTION",
    entityType: "Article",
    entityId: article.id,
    summary: `Menambahkan catatan ${parsed.data.type} pada berita "${article.title.slice(0, 60)}"`,
    ipAddress,
  });

  invalidateCacheTags([CACHE_TAGS.ARTICLES], [`/berita/${article.slug}`]);
  return NextResponse.json(
    {
      ok: true,
      correction: {
        id: created.id,
        articleId: created.articleId,
        type: created.type,
        summary: created.summary,
        linkedArticleId: created.linkedArticleId,
        linkedArticleSlug: created.linkedArticle?.slug ?? null,
        linkedArticleTitle: created.linkedArticle?.title ?? null,
        createdByName: created.createdBy?.name ?? null,
        createdAt: created.createdAt.toISOString(),
      },
    },
    { status: 201 },
  );
}

export async function DELETE(
  request: NextRequest,
  ctx: RouteContext<"/api/articles/[id]/corrections">,
) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!getPermissions(session.account).canEditAnyArticle || !hasTokenScope(session.account, "articles:corrections")) {
    return NextResponse.json({ ok: false, error: "Tidak memiliki izin." }, { status: 403 });
  }
  const { id } = await ctx.params;
  const correctionId = request.nextUrl.searchParams.get("correctionId");
  if (!correctionId) return NextResponse.json({ ok: false, error: "ID catatan wajib diisi." }, { status: 400 });

  const prisma = getPrisma();
  const article = await prisma.article.findUnique({
    where: { id },
    include: { expert: { select: { id: true, clearanceMode: true } } },
  });
  if (
    article?.expertId &&
    !hasExpertClearance(session.account, {
      id: article.expertId,
      clearanceMode: article.expert?.clearanceMode ?? "RESTRICTED",
    })
  ) {
    return NextResponse.json(
      { ok: false, error: "Anda tidak memiliki clearance untuk menghapus catatan artikel Kolom Pakar ini." },
      { status: 403 },
    );
  }
  await prisma.articleCorrection.deleteMany({ where: { id: correctionId, articleId: id } });
  invalidateCacheTags([CACHE_TAGS.ARTICLES]);
  return NextResponse.json({ ok: true });
}
