import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getClientMetadata, getCurrentSession } from "@/lib/auth";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import { slugify } from "@/lib/format";
import { getPermissions } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { serializeCategory } from "@/lib/serializers";

const createCategorySchema = z.object({
  name: z.string().trim().min(2, "Nama rubrik minimal 2 karakter.").max(60),
  slug: z.string().trim().max(80).optional(),
  description: z.string().trim().max(320).optional().default(""),
  accentColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).optional().default("#bf091c"),
  coverImage: z.string().trim().optional().nullable(),
  layoutMode: z.enum(["BROADSHEET", "LIST", "GALLERY"]).optional().default("BROADSHEET"),
  parentId: z.string().optional().nullable(),
  leadEditorId: z.string().optional().nullable(),
  showInNav: z.boolean().optional().default(true),
  active: z.boolean().optional().default(true),
  seoTitle: z.string().trim().max(120).optional().nullable(),
  seoDescription: z.string().trim().max(240).optional().nullable(),
});

const patchCategorySchema = z.object({
  id: z.string().min(1).optional(),
  reorderIds: z.array(z.string().min(1)).optional(),
  name: z.string().trim().min(2).max(60).optional(),
  slug: z.string().trim().max(80).optional(),
  description: z.string().trim().max(320).optional(),
  accentColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  coverImage: z.string().trim().optional().nullable(),
  layoutMode: z.enum(["BROADSHEET", "LIST", "GALLERY"]).optional(),
  parentId: z.string().optional().nullable(),
  leadEditorId: z.string().optional().nullable(),
  showInNav: z.boolean().optional(),
  active: z.boolean().optional(),
  seoTitle: z.string().trim().max(120).optional().nullable(),
  seoDescription: z.string().trim().max(240).optional().nullable(),
});

export async function GET(request: NextRequest) {
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: true, categories: [] });
  const includeInactive = request.nextUrl.searchParams.get("all") === "1";
  const prisma = getPrisma();
  const rows = await prisma.category.findMany({
    where: includeInactive ? {} : { active: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      leadEditor: { select: { name: true } },
      _count: { select: { articles: true } },
    },
  });
  return NextResponse.json({ ok: true, categories: rows.map(serializeCategory) });
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!getPermissions(session.account).canManageRubrics) {
    return NextResponse.json({ ok: false, error: "Anda tidak memiliki izin mengelola rubrik." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }

  const parsed = createCategorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Data rubrik tidak valid." }, { status: 400 });
  }

  const data = parsed.data;
  const prisma = getPrisma();
  let slug = slugify(data.slug || data.name) || `rubrik-${Date.now()}`;
  const baseSlug = slug;
  let suffix = 2;
  while (await prisma.category.findUnique({ where: { slug }, select: { id: true } })) {
    slug = `${baseSlug}-${suffix++}`;
  }

  const maxSort = await prisma.category.aggregate({ _max: { sortOrder: true } });
  const created = await prisma.category.create({
    data: {
      slug,
      name: data.name,
      description: data.description,
      accentColor: data.accentColor,
      coverImage: data.coverImage || null,
      layoutMode: data.layoutMode,
      parentId: data.parentId || null,
      leadEditorId: data.leadEditorId || null,
      showInNav: data.showInNav,
      active: data.active,
      sortOrder: (maxSort._max.sortOrder ?? 0) + 1,
      seoTitle: data.seoTitle || null,
      seoDescription: data.seoDescription || null,
    },
    include: {
      leadEditor: { select: { name: true } },
      _count: { select: { articles: true } },
    },
  });

  // Automatically add to header navigation if showInNav & top-level
  if (created.showInNav && !created.parentId) {
    const navMax = await prisma.navigationItem.aggregate({
      where: { menuLocation: "HEADER" },
      _max: { sortOrder: true },
    });
    await prisma.navigationItem.create({
      data: {
        menuLocation: "HEADER",
        label: created.name,
        href: `/rubrik/${created.slug}`,
        targetType: "CATEGORY",
        targetSlug: created.slug,
        sortOrder: (navMax._max.sortOrder ?? 0) + 1,
        active: true,
      },
    }).catch(() => {});
  }

  const { ipAddress } = await getClientMetadata();
  await recordAuditLog({
    actorId: session.account.id,
    actorName: session.account.name,
    action: "CREATE_CATEGORY",
    entityType: "Category",
    entityId: created.id,
    summary: `Menambah rubrik baru "${created.name}" (/rubrik/${created.slug})`,
    ipAddress,
  });

  invalidateCacheTags([CACHE_TAGS.CATEGORIES, CACHE_TAGS.NAVIGATION, CACHE_TAGS.HOMEPAGE], ["/", `/rubrik/${created.slug}`]);
  return NextResponse.json({ ok: true, category: serializeCategory(created) }, { status: 201 });
}

export async function PATCH(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!getPermissions(session.account).canManageRubrics) {
    return NextResponse.json({ ok: false, error: "Anda tidak memiliki izin mengelola rubrik." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }

  const parsed = patchCategorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Data pembaruan tidak valid." }, { status: 400 });
  }

  const data = parsed.data;
  const prisma = getPrisma();

  if (data.reorderIds && data.reorderIds.length > 0) {
    await Promise.all(
      data.reorderIds.map((id, idx) =>
        prisma.category.update({ where: { id }, data: { sortOrder: idx + 1 } }),
      ),
    );
    invalidateCacheTags([CACHE_TAGS.CATEGORIES, CACHE_TAGS.NAVIGATION, CACHE_TAGS.HOMEPAGE], ["/"]);
    return NextResponse.json({ ok: true });
  }

  if (!data.id) {
    return NextResponse.json({ ok: false, error: "ID rubrik wajib disertakan." }, { status: 400 });
  }

  const existing = await prisma.category.findUnique({ where: { id: data.id } });
  if (!existing) {
    return NextResponse.json({ ok: false, error: "Rubrik tidak ditemukan." }, { status: 404 });
  }

  let nextSlug = existing.slug;
  if (data.slug && slugify(data.slug) && slugify(data.slug) !== existing.slug) {
    const candidate = slugify(data.slug);
    const conflict = await prisma.category.findUnique({ where: { slug: candidate } });
    if (conflict && conflict.id !== existing.id) {
      return NextResponse.json({ ok: false, error: "Alamat tautan rubrik tersebut sudah dipakai." }, { status: 409 });
    }
    nextSlug = candidate;
    // Create automatic 301 redirect from old rubric URL!
    await prisma.urlRedirect.upsert({
      where: { fromPath: `/rubrik/${existing.slug}` },
      create: {
        fromPath: `/rubrik/${existing.slug}`,
        toPath: `/rubrik/${nextSlug}`,
        statusCode: 301,
        isAutoGenerated: true,
        note: `Otomatis saat alamat rubrik ${existing.name} diubah`,
      },
      update: { toPath: `/rubrik/${nextSlug}` },
    }).catch(() => {});
  }

  const updated = await prisma.category.update({
    where: { id: existing.id },
    data: {
      name: data.name ?? existing.name,
      slug: nextSlug,
      description: data.description ?? existing.description,
      accentColor: data.accentColor ?? existing.accentColor,
      coverImage: data.coverImage === undefined ? existing.coverImage : data.coverImage,
      layoutMode: data.layoutMode ?? existing.layoutMode,
      parentId: data.parentId === undefined ? existing.parentId : data.parentId === existing.id ? null : data.parentId,
      leadEditorId: data.leadEditorId === undefined ? existing.leadEditorId : data.leadEditorId,
      showInNav: data.showInNav ?? existing.showInNav,
      active: data.active ?? existing.active,
      seoTitle: data.seoTitle === undefined ? existing.seoTitle : data.seoTitle,
      seoDescription: data.seoDescription === undefined ? existing.seoDescription : data.seoDescription,
    },
    include: {
      leadEditor: { select: { name: true } },
      _count: { select: { articles: true } },
    },
  });

  // Sync article.category string if renamed
  if (data.name && data.name !== existing.name) {
    await prisma.article.updateMany({
      where: { OR: [{ categoryId: existing.id }, { category: existing.name }] },
      data: { category: data.name, categoryId: existing.id },
    });
  }

  // Sync header nav label/href if linked
  await prisma.navigationItem.updateMany({
    where: { targetType: "CATEGORY", targetSlug: existing.slug },
    data: {
      label: updated.name,
      href: `/rubrik/${updated.slug}`,
      targetSlug: updated.slug,
      active: updated.active && updated.showInNav,
    },
  }).catch(() => {});

  const { ipAddress } = await getClientMetadata();
  await recordAuditLog({
    actorId: session.account.id,
    actorName: session.account.name,
    action: "UPDATE_CATEGORY",
    entityType: "Category",
    entityId: updated.id,
    summary: `Memperbarui rubrik "${updated.name}"`,
    ipAddress,
  });

  invalidateCacheTags(
    [CACHE_TAGS.CATEGORIES, CACHE_TAGS.NAVIGATION, CACHE_TAGS.ARTICLES, CACHE_TAGS.HOMEPAGE, CACHE_TAGS.REDIRECTS],
    ["/", `/rubrik/${updated.slug}`],
  );
  return NextResponse.json({ ok: true, category: serializeCategory(updated) });
}

export async function DELETE(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!getPermissions(session.account).canManageRubrics) {
    return NextResponse.json({ ok: false, error: "Anda tidak memiliki izin menghapus rubrik." }, { status: 403 });
  }

  const id = request.nextUrl.searchParams.get("id");
  const moveToId = request.nextUrl.searchParams.get("moveToId");
  if (!id) return NextResponse.json({ ok: false, error: "ID rubrik wajib diisi." }, { status: 400 });

  const prisma = getPrisma();
  const target = await prisma.category.findUnique({ where: { id } });
  if (!target) return NextResponse.json({ ok: false, error: "Rubrik tidak ditemukan." }, { status: 404 });

  const articleCount = await prisma.article.count({
    where: { OR: [{ categoryId: target.id }, { category: target.name }] },
  });

  if (articleCount > 0) {
    if (!moveToId || moveToId === target.id) {
      return NextResponse.json(
        {
          ok: false,
          error: `Rubrik "${target.name}" masih memiliki ${articleCount} berita. Pilih rubrik tujuan pemindahan terlebih dahulu atau cukup sembunyikan rubrik.`,
        },
        { status: 400 },
      );
    }
    const dest = await prisma.category.findUnique({ where: { id: moveToId } });
    if (!dest) {
      return NextResponse.json({ ok: false, error: "Rubrik tujuan tidak ditemukan." }, { status: 404 });
    }
    await prisma.article.updateMany({
      where: { OR: [{ categoryId: target.id }, { category: target.name }] },
      data: { categoryId: dest.id, category: dest.name },
    });
    await prisma.urlRedirect.upsert({
      where: { fromPath: `/rubrik/${target.slug}` },
      create: {
        fromPath: `/rubrik/${target.slug}`,
        toPath: `/rubrik/${dest.slug}`,
        statusCode: 301,
        isAutoGenerated: true,
        note: `Pemindahan rubrik ${target.name} ke ${dest.name}`,
      },
      update: { toPath: `/rubrik/${dest.slug}` },
    }).catch(() => {});
  }

  await prisma.navigationItem.deleteMany({ where: { targetType: "CATEGORY", targetSlug: target.slug } }).catch(() => {});
  await prisma.category.delete({ where: { id: target.id } });

  const { ipAddress } = await getClientMetadata();
  await recordAuditLog({
    actorId: session.account.id,
    actorName: session.account.name,
    action: "DELETE_CATEGORY",
    entityType: "Category",
    entityId: target.id,
    summary: `Menghapus rubrik "${target.name}"`,
    ipAddress,
  });

  invalidateCacheTags([CACHE_TAGS.CATEGORIES, CACHE_TAGS.NAVIGATION, CACHE_TAGS.HOMEPAGE, CACHE_TAGS.ARTICLES], ["/"]);
  return NextResponse.json({ ok: true });
}
