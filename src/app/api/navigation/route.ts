import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getClientMetadata, getCurrentSession } from "@/lib/auth";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import { getPermissions, hasTokenScope } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { serializeNavigationItem } from "@/lib/serializers";

const navSchema = z.object({
  id: z.string().optional(),
  menuLocation: z.enum(["HEADER", "FOOTER_RUBRIK", "FOOTER_INFO", "FOOTER_LAYANAN"]).default("HEADER"),
  label: z.string().trim().min(1, "Label menu wajib diisi.").max(60),
  href: z.string().trim().min(1, "Tautan tujuan wajib diisi.").max(300),
  targetType: z.enum(["CATEGORY", "SERIES", "PAGE", "EXTERNAL", "ROUTE"]).default("ROUTE"),
  targetSlug: z.string().trim().optional().nullable(),
  parentId: z.string().optional().nullable(),
  openInNewTab: z.boolean().optional().default(false),
  active: z.boolean().optional().default(true),
});

const patchSchema = z.object({
  reorderIds: z.array(z.string().min(1)).optional(),
  id: z.string().optional(),
  label: z.string().trim().min(1).max(60).optional(),
  href: z.string().trim().min(1).max(300).optional(),
  openInNewTab: z.boolean().optional(),
  active: z.boolean().optional(),
});

export async function GET() {
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: true, items: [] });
  const prisma = getPrisma();
  const rows = await prisma.navigationItem.findMany({
    orderBy: [{ menuLocation: "asc" }, { sortOrder: "asc" }],
  });
  return NextResponse.json({ ok: true, items: rows.map(serializeNavigationItem) });
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!getPermissions(session.account).canManagePages || !hasTokenScope(session.account, "nav:write")) {
    return NextResponse.json({ ok: false, error: "Anda tidak memiliki izin mengatur menu situs." }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }
  const parsed = navSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Data menu tidak valid." }, { status: 400 });
  }
  const data = parsed.data;
  const prisma = getPrisma();
  const max = await prisma.navigationItem.aggregate({
    where: { menuLocation: data.menuLocation },
    _max: { sortOrder: true },
  });
  const created = await prisma.navigationItem.create({
    data: {
      menuLocation: data.menuLocation,
      label: data.label,
      href: data.href,
      targetType: data.targetType,
      targetSlug: data.targetSlug || null,
      parentId: data.parentId || null,
      sortOrder: (max._max.sortOrder ?? 0) + 1,
      openInNewTab: data.openInNewTab,
      active: data.active,
    },
  });

  const { ipAddress } = await getClientMetadata();
  await recordAuditLog({
    actorId: session.account.id,
    actorName: session.account.name,
    action: "CREATE_NAV_ITEM",
    entityType: "NavigationItem",
    entityId: created.id,
    summary: `Menambah item menu "${created.label}" (${created.menuLocation})`,
    ipAddress,
  });

  invalidateCacheTags([CACHE_TAGS.NAVIGATION, CACHE_TAGS.HOMEPAGE], ["/"]);
  return NextResponse.json({ ok: true, item: serializeNavigationItem(created) }, { status: 201 });
}

export async function PATCH(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!getPermissions(session.account).canManagePages || !hasTokenScope(session.account, "nav:write")) {
    return NextResponse.json({ ok: false, error: "Anda tidak memiliki izin mengatur menu situs." }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Data pembaruan tidak valid." }, { status: 400 });
  }
  const data = parsed.data;
  const prisma = getPrisma();

  if (data.reorderIds && data.reorderIds.length > 0) {
    await Promise.all(
      data.reorderIds.map((id, idx) =>
        prisma.navigationItem.update({ where: { id }, data: { sortOrder: idx + 1 } }),
      ),
    );
    invalidateCacheTags([CACHE_TAGS.NAVIGATION, CACHE_TAGS.HOMEPAGE], ["/"]);
    return NextResponse.json({ ok: true });
  }

  if (!data.id) return NextResponse.json({ ok: false, error: "ID wajib diisi." }, { status: 400 });
  const existing = await prisma.navigationItem.findUnique({ where: { id: data.id } });
  if (!existing) return NextResponse.json({ ok: false, error: "Item menu tidak ditemukan." }, { status: 404 });

  const updated = await prisma.navigationItem.update({
    where: { id: existing.id },
    data: {
      label: data.label ?? existing.label,
      href: data.href ?? existing.href,
      openInNewTab: data.openInNewTab ?? existing.openInNewTab,
      active: data.active ?? existing.active,
    },
  });

  invalidateCacheTags([CACHE_TAGS.NAVIGATION, CACHE_TAGS.HOMEPAGE], ["/"]);
  return NextResponse.json({ ok: true, item: serializeNavigationItem(updated) });
}

export async function DELETE(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!getPermissions(session.account).canManagePages || !hasTokenScope(session.account, "nav:write")) {
    return NextResponse.json({ ok: false, error: "Tidak memiliki izin." }, { status: 403 });
  }
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ ok: false, error: "ID wajib diisi." }, { status: 400 });
  const prisma = getPrisma();
  await prisma.navigationItem.delete({ where: { id } }).catch(() => {});
  invalidateCacheTags([CACHE_TAGS.NAVIGATION, CACHE_TAGS.HOMEPAGE], ["/"]);
  return NextResponse.json({ ok: true });
}
