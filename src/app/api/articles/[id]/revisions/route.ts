import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { blocksToPlainText, parseBlocksJson } from "@/lib/article-blocks";
import { recordAuditLog } from "@/lib/audit";
import { extractRequestAuthCredential, getClientMetadata, getCurrentSession } from "@/lib/auth";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import { canEditArticle, hasAnyTokenScope, hasTokenScope } from "@/lib/permissions";
import { getPrisma } from "@/lib/prisma";
import { ARTICLE_PUBLIC_INCLUDE } from "@/lib/public-data";
import { serializeArticle, serializeRevision } from "@/lib/serializers";
import { loadArticleRevisionsFast } from "@/lib/studio-fast-queries";
import type { ArticleStatus } from "@/lib/news-types";

const restoreSchema = z.object({
  revisionId: z.string().min(1),
});

export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/api/articles/[id]/revisions">,
) {
  const { id } = await ctx.params;
  const lite = request.nextUrl.searchParams.get("lite") === "1";
  const limit = lite ? 12 : 30;

  // Fast path: 1 single HTTP round-trip (auth + revisions, omitting heavy blocksJson when ?lite=1)
  const credential = await extractRequestAuthCredential();
  try {
    const fast = await loadArticleRevisionsFast({
      articleId: id,
      credential,
      includeBlocks: !lite,
      limit,
    });
    if (fast) {
      if (!fast.session) {
        return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
      }
      if (!hasAnyTokenScope(fast.session.account, ["articles:revisions", "studio:read"])) {
        return NextResponse.json({ ok: false, error: "Token tidak memiliki izin membaca revisi naskah." }, { status: 403 });
      }
      return NextResponse.json(
        { ok: true, revisions: fast.revisions },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
  } catch {
    // Fall back to Prisma below
  }

  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!hasAnyTokenScope(session.account, ["articles:revisions", "studio:read"])) {
    return NextResponse.json({ ok: false, error: "Token tidak memiliki izin membaca revisi naskah." }, { status: 403 });
  }
  const prisma = getPrisma();
  const rows = await prisma.articleRevision.findMany({
    where: { articleId: id },
    select: {
      id: true,
      articleId: true,
      versionNumber: true,
      title: true,
      summary: true,
      ...(lite ? {} : { blocksJson: true }),
      category: true,
      status: true,
      changeNote: true,
      createdAt: true,
      editor: { select: { name: true } },
    },
    orderBy: { versionNumber: "desc" },
    take: limit,
  });
  return NextResponse.json(
    { ok: true, revisions: rows.map(serializeRevision) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function POST(
  request: NextRequest,
  ctx: RouteContext<"/api/articles/[id]/revisions">,
) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!hasTokenScope(session.account, "articles:revisions")) {
    return NextResponse.json({ ok: false, error: "Token tidak memiliki izin memulihkan revisi (articles:revisions)." }, { status: 403 });
  }
  const { id } = await ctx.params;
  const prisma = getPrisma();

  const article = await prisma.article.findUnique({
    where: { id },
    include: { expert: { select: { id: true, clearanceMode: true } } },
  });
  if (!article) return NextResponse.json({ ok: false, error: "Artikel tidak ditemukan." }, { status: 404 });

  if (
    !canEditArticle(session.account, {
      authorId: article.authorId,
      status: article.status as ArticleStatus,
      expertId: article.expertId,
      expert: article.expert
        ? {
            id: article.expert.id,
            clearanceMode:
              article.expert.clearanceMode === "ALL_CLEARED" ? "ALL_CLEARED" : "RESTRICTED",
          }
        : null,
    })
  ) {
    return NextResponse.json({ ok: false, error: "Anda tidak memiliki izin memulihkan versi naskah ini." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }
  const parsed = restoreSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ ok: false, error: "ID versi wajib diisi." }, { status: 400 });

  const rev = await prisma.articleRevision.findFirst({
    where: { id: parsed.data.revisionId, articleId: id },
  });
  if (!rev) return NextResponse.json({ ok: false, error: "Versi tidak ditemukan." }, { status: 404 });

  const blocks = parseBlocksJson(rev.blocksJson);
  const plain = blocksToPlainText(blocks);

  const updated = await prisma.article.update({
    where: { id: article.id },
    data: {
      title: rev.title,
      summary: rev.summary,
      blocksJson: rev.blocksJson,
      content: plain || article.content,
      category: rev.category,
    },
    include: ARTICLE_PUBLIC_INCLUDE,
  });

  const latest = await prisma.articleRevision.aggregate({
    where: { articleId: article.id },
    _max: { versionNumber: true },
  });
  const nextVersion = (latest._max.versionNumber ?? 0) + 1;
  await prisma.articleRevision.create({
    data: {
      articleId: article.id,
      editorId: session.account.id,
      versionNumber: nextVersion,
      title: updated.title,
      summary: updated.summary,
      blocksJson: updated.blocksJson,
      category: updated.category,
      status: updated.status,
      changeNote: `Dipulihkan dari Versi #${rev.versionNumber}`,
    },
  });
  if (nextVersion > 25) {
    void prisma.articleRevision
      .deleteMany({
        where: { articleId: article.id, versionNumber: { lte: nextVersion - 25 } },
      })
      .catch(() => {});
  }

  const { ipAddress } = await getClientMetadata();
  await recordAuditLog({
    actorId: session.account.id,
    actorName: session.account.name,
    action: "RESTORE_REVISION",
    entityType: "Article",
    entityId: article.id,
    summary: `Memulihkan berita "${article.title.slice(0, 60)}" ke Versi #${rev.versionNumber}`,
    ipAddress,
  });

  invalidateCacheTags([CACHE_TAGS.ARTICLES, CACHE_TAGS.HOMEPAGE], [`/berita/${updated.slug}`]);
  return NextResponse.json({ ok: true, article: serializeArticle(updated) });
}
