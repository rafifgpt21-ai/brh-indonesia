import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getClientMetadata, getCurrentSession } from "@/lib/auth";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import { slugify } from "@/lib/format";
import { getPermissions } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { serializeTag } from "@/lib/serializers";

const tagCreateSchema = z.object({
  name: z.string().trim().min(2, "Nama topik minimal 2 karakter.").max(50),
  description: z.string().trim().max(320).optional().default(""),
  bannerImage: z.string().trim().optional().nullable(),
  isTrending: z.boolean().optional().default(false),
});

const tagPatchSchema = z.object({
  id: z.string().min(1).optional(),
  mergeFromId: z.string().min(1).optional(),
  mergeIntoId: z.string().min(1).optional(),
  name: z.string().trim().min(2).max(50).optional(),
  description: z.string().trim().max(320).optional(),
  bannerImage: z.string().trim().optional().nullable(),
  isTrending: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

export async function GET() {
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: true, tags: [] });
  const prisma = getPrisma();
  const rows = await prisma.tag.findMany({
    orderBy: [{ isTrending: "desc" }, { sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { articles: true } } },
  });
  return NextResponse.json({ ok: true, tags: rows.map(serializeTag) });
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!getPermissions(session.account).canManageRubrics) {
    return NextResponse.json({ ok: false, error: "Anda tidak memiliki izin mengelola topik." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }

  const parsed = tagCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Data topik tidak valid." }, { status: 400 });
  }

  const slug = slugify(parsed.data.name) || `topik-${Date.now()}`;
  const prisma = getPrisma();
  const existing = await prisma.tag.findUnique({ where: { slug } });
  if (existing) {
    return NextResponse.json({ ok: false, error: `Topik "${existing.name}" sudah ada.` }, { status: 409 });
  }

  const created = await prisma.tag.create({
    data: {
      slug,
      name: parsed.data.name,
      description: parsed.data.description,
      bannerImage: parsed.data.bannerImage || null,
      isTrending: parsed.data.isTrending,
    },
    include: { _count: { select: { articles: true } } },
  });

  invalidateCacheTags([CACHE_TAGS.TAGS, CACHE_TAGS.HOMEPAGE], ["/"]);
  return NextResponse.json({ ok: true, tag: serializeTag(created) }, { status: 201 });
}

export async function PATCH(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!getPermissions(session.account).canManageRubrics) {
    return NextResponse.json({ ok: false, error: "Anda tidak memiliki izin mengelola topik." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }

  const parsed = tagPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Data pembaruan topik tidak valid." }, { status: 400 });
  }

  const data = parsed.data;
  const prisma = getPrisma();

  // Merge duplicate tags cleanly!
  if (data.mergeFromId && data.mergeIntoId) {
    if (data.mergeFromId === data.mergeIntoId) {
      return NextResponse.json({ ok: false, error: "Pilih dua topik yang berbeda untuk digabungkan." }, { status: 400 });
    }
    const [fromTag, intoTag] = await Promise.all([
      prisma.tag.findUnique({ where: { id: data.mergeFromId }, include: { articles: true } }),
      prisma.tag.findUnique({ where: { id: data.mergeIntoId } }),
    ]);
    if (!fromTag || !intoTag) {
      return NextResponse.json({ ok: false, error: "Topik tidak ditemukan." }, { status: 404 });
    }

    for (const link of fromTag.articles) {
      await prisma.articleTag.upsert({
        where: { articleId_tagId: { articleId: link.articleId, tagId: intoTag.id } },
        create: { articleId: link.articleId, tagId: intoTag.id },
        update: {},
      });
      const art = await prisma.article.findUnique({
        where: { id: link.articleId },
        select: { tagsJson: true },
      });
      if (art) {
        let tags: string[] = [];
        try {
          const parsedTags = JSON.parse(art.tagsJson);
          if (Array.isArray(parsedTags)) tags = parsedTags;
        } catch {}
        const merged = Array.from(
          new Set(tags.map((t) => (slugify(t) === fromTag.slug ? intoTag.name : t))),
        );
        await prisma.article.update({
          where: { id: link.articleId },
          data: { tagsJson: JSON.stringify(merged) },
        });
      }
    }

    await prisma.urlRedirect.upsert({
      where: { fromPath: `/topik/${fromTag.slug}` },
      create: {
        fromPath: `/topik/${fromTag.slug}`,
        toPath: `/topik/${intoTag.slug}`,
        statusCode: 301,
        isAutoGenerated: true,
        note: `Penggabungan topik "${fromTag.name}" ke "${intoTag.name}"`,
      },
      update: { toPath: `/topik/${intoTag.slug}` },
    }).catch(() => {});

    await prisma.tag.delete({ where: { id: fromTag.id } });

    const { ipAddress } = await getClientMetadata();
    await recordAuditLog({
      actorId: session.account.id,
      actorName: session.account.name,
      action: "MERGE_TAGS",
      entityType: "Tag",
      entityId: intoTag.id,
      summary: `Menggabungkan topik "${fromTag.name}" ke "${intoTag.name}"`,
      ipAddress,
    });

    invalidateCacheTags([CACHE_TAGS.TAGS, CACHE_TAGS.ARTICLES, CACHE_TAGS.REDIRECTS], ["/"]);
    return NextResponse.json({ ok: true });
  }

  if (!data.id) {
    return NextResponse.json({ ok: false, error: "ID topik wajib diisi." }, { status: 400 });
  }

  const existing = await prisma.tag.findUnique({ where: { id: data.id } });
  if (!existing) {
    return NextResponse.json({ ok: false, error: "Topik tidak ditemukan." }, { status: 404 });
  }

  const updated = await prisma.tag.update({
    where: { id: existing.id },
    data: {
      name: data.name ?? existing.name,
      description: data.description ?? existing.description,
      bannerImage: data.bannerImage === undefined ? existing.bannerImage : data.bannerImage,
      isTrending: data.isTrending ?? existing.isTrending,
      sortOrder: data.sortOrder ?? existing.sortOrder,
    },
    include: { _count: { select: { articles: true } } },
  });

  invalidateCacheTags([CACHE_TAGS.TAGS, CACHE_TAGS.HOMEPAGE], ["/", `/topik/${updated.slug}`]);
  return NextResponse.json({ ok: true, tag: serializeTag(updated) });
}

export async function DELETE(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!getPermissions(session.account).canManageRubrics) {
    return NextResponse.json({ ok: false, error: "Anda tidak memiliki izin menghapus topik." }, { status: 403 });
  }

  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ ok: false, error: "ID topik wajib diisi." }, { status: 400 });

  const prisma = getPrisma();
  await prisma.tag.delete({ where: { id } }).catch(() => {});
  invalidateCacheTags([CACHE_TAGS.TAGS, CACHE_TAGS.HOMEPAGE], ["/"]);
  return NextResponse.json({ ok: true });
}
