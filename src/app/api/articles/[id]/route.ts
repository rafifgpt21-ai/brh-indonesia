import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { parseBlocksJson } from "@/lib/article-blocks";
import { getCurrentSession } from "@/lib/auth";
import { deleteUploadedMediaUrls } from "@/lib/media-storage";
import type { ArticleStatus } from "@/lib/news-types";
import {
  canDeleteSpecificArticle,
  canEditArticle,
  getPermissions,
} from "@/lib/permissions";
import { getPrisma } from "@/lib/prisma";
import { serializeArticle, serializeNote } from "@/lib/serializers";

const AUTHOR_SELECT = {
  id: true,
  name: true,
  desk: true,
  jobTitle: true,
  avatarUrl: true,
  bio: true,
} as const;

const patchSchema = z.object({
  status: z.enum(["DRAFT", "IN_REVIEW", "PUBLISHED", "ARCHIVED"]).optional(),
  isLead: z.boolean().optional(),
  isBreaking: z.boolean().optional(),
});

export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/api/articles/[id]">,
) {
  const { id } = await ctx.params;
  const prisma = getPrisma();
  const session = await getCurrentSession();

  const row = await prisma.article.findFirst({
    where: {
      OR: [{ id }, { slug: id }],
    },
    include: {
      author: { select: AUTHOR_SELECT },
      reviewedBy: { select: AUTHOR_SELECT },
      notes: session
        ? {
            include: { author: { select: AUTHOR_SELECT } },
            orderBy: { createdAt: "desc" },
          }
        : false,
    },
  });

  if (!row) {
    return NextResponse.json({ ok: false, error: "Artikel tidak ditemukan." }, { status: 404 });
  }

  if (row.status !== "PUBLISHED" && !session) {
    return NextResponse.json({ ok: false, error: "Artikel tidak ditemukan." }, { status: 404 });
  }

  if (row.status === "PUBLISHED" && request.nextUrl.searchParams.get("trackView") === "1") {
    void prisma.article
      .update({
        where: { id: row.id },
        data: { views: { increment: 1 } },
      })
      .catch(() => {});
  }

  return NextResponse.json({
    ok: true,
    article: serializeArticle(row),
    notes: Array.isArray(row.notes) ? row.notes.map(serializeNote) : [],
  });
}

export async function PATCH(
  request: NextRequest,
  ctx: RouteContext<"/api/articles/[id]">,
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  }

  const { id } = await ctx.params;
  const prisma = getPrisma();
  const target = await prisma.article.findUnique({ where: { id } });

  if (!target) {
    return NextResponse.json({ ok: false, error: "Artikel tidak ditemukan." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Payload tidak valid." }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Data status tidak valid." }, { status: 400 });
  }

  const data = parsed.data;
  const account = session.account;
  const perms = getPermissions(account);

  const updateData: Record<string, unknown> = {};

  if (data.status !== undefined) {
    const nextStatus = data.status;
    if (nextStatus === "PUBLISHED" && !perms.canPublish) {
      return NextResponse.json(
        { ok: false, error: "Anda tidak memiliki izin menerbitkan berita." },
        { status: 403 },
      );
    }
    if (nextStatus === "ARCHIVED" && !perms.canArchive) {
      return NextResponse.json(
        { ok: false, error: "Anda tidak memiliki izin mengarsipkan berita." },
        { status: 403 },
      );
    }
    if (
      !canEditArticle(account, {
        authorId: target.authorId,
        status: target.status as ArticleStatus,
      }) &&
      !perms.canPublish
    ) {
      return NextResponse.json(
        { ok: false, error: "Akun Anda tidak memiliki izin mengubah status naskah ini." },
        { status: 403 },
      );
    }

    updateData.status = nextStatus;
    if (nextStatus !== "PUBLISHED") {
      updateData.isLead = false;
      updateData.isBreaking = false;
    } else {
      updateData.reviewedById = account.id;
      updateData.publishedAt = target.publishedAt ?? new Date();
    }
  }

  if (data.isLead !== undefined) {
    if (!perms.canSetPlacement) {
      return NextResponse.json(
        { ok: false, error: "Anda tidak memiliki izin mengatur Berita Utama." },
        { status: 403 },
      );
    }
    if (data.isLead) {
      await prisma.article.updateMany({
        where: { id: { not: target.id }, isLead: true },
        data: { isLead: false },
      });
    }
    updateData.isLead = data.isLead;
  }

  if (data.isBreaking !== undefined) {
    if (!perms.canSetPlacement) {
      return NextResponse.json(
        { ok: false, error: "Anda tidak memiliki izin mengatur Berita Kilas." },
        { status: 403 },
      );
    }
    if (data.isBreaking) {
      await prisma.article.updateMany({
        where: { id: { not: target.id }, isBreaking: true },
        data: { isBreaking: false },
      });
    }
    updateData.isBreaking = data.isBreaking;
  }

  const updated = await prisma.article.update({
    where: { id: target.id },
    data: updateData,
    include: {
      author: { select: AUTHOR_SELECT },
      reviewedBy: { select: AUTHOR_SELECT },
    },
  });

  return NextResponse.json({
    ok: true,
    article: serializeArticle(updated),
  });
}

export async function DELETE(
  _request: NextRequest,
  ctx: RouteContext<"/api/articles/[id]">,
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  }

  const { id } = await ctx.params;
  const prisma = getPrisma();
  const target = await prisma.article.findUnique({ where: { id } });

  if (!target) {
    return NextResponse.json({ ok: false, error: "Artikel tidak ditemukan." }, { status: 404 });
  }

  if (
    !canDeleteSpecificArticle(session.account, {
      authorId: target.authorId,
      status: target.status as ArticleStatus,
    })
  ) {
    return NextResponse.json(
      { ok: false, error: "Anda hanya dapat menghapus draf sendiri atau memerlukan izin hapus artikel." },
      { status: 403 },
    );
  }

  const blocks = parseBlocksJson(target.blocksJson, target.content);
  const mediaUrls: string[] = [];
  if (target.coverImage) mediaUrls.push(target.coverImage);
  for (const b of blocks) {
    if (b.url) mediaUrls.push(b.url);
  }

  await prisma.article.delete({ where: { id: target.id } });

  if (mediaUrls.length > 0) {
    void deleteUploadedMediaUrls(mediaUrls);
  }

  return NextResponse.json({ ok: true });
}
