import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getClientMetadata, getCurrentSession } from "@/lib/auth";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import { slugify } from "@/lib/format";
import { deleteUploadedMediaUrls } from "@/lib/media-storage";
import { getPermissions } from "@/lib/permissions";
import { getPrisma } from "@/lib/prisma";
import { serializeExpertColumnist } from "@/lib/serializers";

const updateExpertSchema = z.object({
  name: z.string().trim().min(2, "Nama pakar minimal 2 karakter.").max(100).optional(),
  slug: z.string().trim().max(120).optional(),
  title: z.string().trim().max(120).optional(),
  organization: z.string().trim().max(120).optional(),
  expertise: z.string().trim().max(120).optional(),
  avatarUrl: z
    .string()
    .trim()
    .max(500)
    .optional()
    .nullable()
    .transform((v) => (v === undefined ? undefined : v || null)),
  bio: z.string().trim().max(1200).optional(),
  clearanceMode: z.enum(["RESTRICTED", "ALL_CLEARED"]).optional(),
  active: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  clearedEditorIds: z.array(z.string().trim().min(1)).optional(),
});

export async function GET(
  _request: NextRequest,
  ctx: RouteContext<"/api/experts/[id]">,
) {
  const { id } = await ctx.params;
  const prisma = getPrisma();
  const session = await getCurrentSession();
  const perms = session ? getPermissions(session.account) : null;

  const row = await prisma.expertColumnist.findFirst({
    where: { OR: [{ id }, { slug: id }] },
    include: {
      clearances: perms?.canManageExperts
        ? {
            include: {
              editor: {
                select: { id: true, name: true, username: true, role: true, avatarUrl: true },
              },
            },
          }
        : false,
      _count: {
        select: {
          articles: {
            where: session ? { deletedAt: null } : { status: "PUBLISHED", deletedAt: null },
          },
        },
      },
    },
  });

  if (!row || (!session && !row.active)) {
    return NextResponse.json({ ok: false, error: "Profil pakar tidak ditemukan." }, { status: 404 });
  }

  if (perms?.canManageExperts) {
    return NextResponse.json({ ok: true, expert: serializeExpertColumnist(row) });
  }

  return NextResponse.json({
    ok: true,
    expert: {
      id: row.id,
      slug: row.slug,
      name: row.name,
      title: row.title,
      organization: row.organization,
      expertise: row.expertise,
      avatarUrl: row.avatarUrl,
      bio: row.bio,
      articleCount: row._count.articles,
    },
  });
}

export async function PATCH(
  request: NextRequest,
  ctx: RouteContext<"/api/experts/[id]">,
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  }

  const perms = getPermissions(session.account);
  if (!perms.canManageExperts) {
    return NextResponse.json(
      { ok: false, error: "Anda tidak memiliki izin mengubah profil atau clearance pakar." },
      { status: 403 },
    );
  }

  const { id } = await ctx.params;
  const prisma = getPrisma();
  const existing = await prisma.expertColumnist.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ ok: false, error: "Profil pakar tidak ditemukan." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Payload tidak valid." }, { status: 400 });
  }

  const parsed = updateExpertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Data pembaruan tidak valid." },
      { status: 400 },
    );
  }

  const data = parsed.data;
  let nextSlug = existing.slug;
  if (data.slug !== undefined && data.slug.trim().length > 0) {
    const candidate = slugify(data.slug);
    if (!candidate) {
      return NextResponse.json({ ok: false, error: "Slug tautan pakar tidak valid." }, { status: 400 });
    }
    if (candidate !== existing.slug) {
      const conflict = await prisma.expertColumnist.findUnique({
        where: { slug: candidate },
        select: { id: true },
      });
      if (conflict && conflict.id !== existing.id) {
        return NextResponse.json(
          { ok: false, error: `Alamat "/kolom/${candidate}" sudah dipakai pakar lain.` },
          { status: 409 },
        );
      }
      nextSlug = candidate;
    }
  }

  const updatePayload: Record<string, unknown> = { slug: nextSlug };
  if (data.name !== undefined) updatePayload.name = data.name;
  if (data.title !== undefined) updatePayload.title = data.title;
  if (data.organization !== undefined) updatePayload.organization = data.organization;
  if (data.expertise !== undefined) updatePayload.expertise = data.expertise;
  if (data.avatarUrl !== undefined) updatePayload.avatarUrl = data.avatarUrl;
  if (data.bio !== undefined) updatePayload.bio = data.bio;
  if (data.clearanceMode !== undefined) updatePayload.clearanceMode = data.clearanceMode;
  if (data.active !== undefined) updatePayload.active = data.active;
  if (data.sortOrder !== undefined) updatePayload.sortOrder = data.sortOrder;

  let validEditorIds: string[] | undefined;
  if (data.clearedEditorIds !== undefined) {
    const uniqueIds = Array.from(new Set(data.clearedEditorIds));
    const validEditors =
      uniqueIds.length > 0
        ? await prisma.editorAccount.findMany({
            where: { id: { in: uniqueIds } },
            select: { id: true },
          })
        : [];
    validEditorIds = validEditors.map((e) => e.id);
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (validEditorIds !== undefined) {
      await tx.expertEditorClearance.deleteMany({ where: { expertId: existing.id } });
      if (validEditorIds.length > 0) {
        for (const editorId of validEditorIds) {
          await tx.expertEditorClearance
            .create({
              data: {
                expertId: existing.id,
                editorId,
                grantedBy: session.account.id,
              },
            })
            .catch(() => {});
        }
      }
    }

    return tx.expertColumnist.update({
      where: { id: existing.id },
      data: updatePayload,
      include: {
        clearances: {
          include: {
            editor: {
              select: { id: true, name: true, username: true, role: true, avatarUrl: true },
            },
          },
        },
        _count: {
          select: { articles: { where: { deletedAt: null } } },
        },
      },
    });
  });

  // Clean up replaced non-DAM uploaded avatar safely
  if (
    data.avatarUrl !== undefined &&
    existing.avatarUrl &&
    existing.avatarUrl !== data.avatarUrl
  ) {
    const inDam = await prisma.mediaAsset.findFirst({
      where: { url: existing.avatarUrl },
      select: { id: true },
    });
    if (!inDam) {
      void deleteUploadedMediaUrls([existing.avatarUrl]);
    }
  }

  const { ipAddress } = await getClientMetadata();
  await recordAuditLog({
    actorId: session.account.id,
    actorName: session.account.name,
    action: "UPDATE_EXPERT",
    entityType: "ExpertColumnist",
    entityId: updated.id,
    summary: `Memperbarui pakar "${updated.name}"${
      validEditorIds !== undefined
        ? ` (clearance: ${updated.clearanceMode === "RESTRICTED" ? `${validEditorIds.length} editor terpilih` : "semua editor berizin kolom"})`
        : ""
    }`,
    ipAddress,
  });

  invalidateCacheTags(
    [CACHE_TAGS.EXPERTS, CACHE_TAGS.ARTICLES, CACHE_TAGS.HOMEPAGE],
    ["/", "/kolom", `/kolom/${existing.slug}`, `/kolom/${updated.slug}`],
  );

  return NextResponse.json({ ok: true, expert: serializeExpertColumnist(updated) });
}

export async function DELETE(
  request: NextRequest,
  ctx: RouteContext<"/api/experts/[id]">,
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  }

  const perms = getPermissions(session.account);
  if (!perms.canManageExperts) {
    return NextResponse.json(
      { ok: false, error: "Anda tidak memiliki izin menghapus profil pakar." },
      { status: 403 },
    );
  }

  const { id } = await ctx.params;
  const prisma = getPrisma();
  const existing = await prisma.expertColumnist.findUnique({
    where: { id },
    include: {
      _count: { select: { articles: { where: { deletedAt: null } } } },
    },
  });

  if (!existing) {
    return NextResponse.json({ ok: false, error: "Profil pakar tidak ditemukan." }, { status: 404 });
  }

  const detach = request.nextUrl.searchParams.get("detach") === "1";
  if (existing._count.articles > 0 && !detach) {
    return NextResponse.json(
      {
        ok: false,
        error: `Pakar ini memiliki ${existing._count.articles} artikel. Nonaktifkan profil atau konfirmasi lepas atribusi untuk menghapus.`,
        articleCount: existing._count.articles,
      },
      { status: 409 },
    );
  }

  await prisma.$transaction([
    prisma.article.updateMany({
      where: { expertId: existing.id },
      data: { expertId: null },
    }),
    prisma.expertColumnist.delete({
      where: { id: existing.id },
    }),
  ]);

  if (existing.avatarUrl) {
    const inDam = await prisma.mediaAsset.findFirst({
      where: { url: existing.avatarUrl },
      select: { id: true },
    });
    if (!inDam) {
      void deleteUploadedMediaUrls([existing.avatarUrl]);
    }
  }

  const { ipAddress } = await getClientMetadata();
  await recordAuditLog({
    actorId: session.account.id,
    actorName: session.account.name,
    action: "DELETE_EXPERT",
    entityType: "ExpertColumnist",
    entityId: existing.id,
    summary: `Menghapus profil pakar "${existing.name}"`,
    ipAddress,
  });

  invalidateCacheTags(
    [CACHE_TAGS.EXPERTS, CACHE_TAGS.ARTICLES, CACHE_TAGS.HOMEPAGE],
    ["/", "/kolom", `/kolom/${existing.slug}`],
  );

  return NextResponse.json({ ok: true });
}
