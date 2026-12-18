import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getClientMetadata, getCurrentSession } from "@/lib/auth";
import { deleteUploadedMediaUrls } from "@/lib/media-storage";
import { getPermissions, hasTokenScope } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { serializeMediaAsset } from "@/lib/serializers";

const patchAssetSchema = z.object({
  id: z.string().min(1),
  focalX: z.number().int().min(0).max(100).optional(),
  focalY: z.number().int().min(0).max(100).optional(),
  altText: z.string().trim().max(240).optional(),
  caption: z.string().trim().max(320).optional(),
  credit: z.string().trim().max(120).optional(),
  licenseType: z.enum(["ORIGINAL", "AGENCY", "CONTRIBUTOR", "PUBLIC_DOMAIN"]).optional(),
  licenseExpiresAt: z.string().optional().nullable(),
  folder: z.string().trim().max(60).optional(),
  applyFocalToArticles: z.boolean().optional().default(false),
});

export async function GET(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!hasTokenScope(session.account, "studio:read")) {
    return NextResponse.json({ ok: false, error: "Token tidak memiliki izin membaca pustaka media (studio:read)." }, { status: 403 });
  }
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: true, assets: [] });

  const q = request.nextUrl.searchParams.get("q")?.trim().toLowerCase() ?? "";
  const kind = request.nextUrl.searchParams.get("kind") ?? "";
  const folder = request.nextUrl.searchParams.get("folder") ?? "";

  const prisma = getPrisma();
  const where: Record<string, unknown> = {};
  if (kind && ["cover", "image", "pdf", "audio", "banner"].includes(kind)) {
    where.kind = kind;
  }
  if (folder && folder !== "ALL") {
    where.folder = folder;
  }

  const [rows, articles] = await Promise.all([
    prisma.mediaAsset.findMany({
      where,
      include: { uploadedBy: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    prisma.article.findMany({
      where: {
        deletedAt: null,
        OR: [
          { coverImage: { startsWith: "/api/media/" } },
          { blocksJson: { contains: "/api/media/uploads/" } },
        ],
      },
      select: {
        id: true,
        slug: true,
        title: true,
        status: true,
        category: true,
        authorId: true,
        coverImage: true,
        blocksJson: true,
      },
      orderBy: { updatedAt: "desc" },
      take: 400,
    }),
  ]);

  const perms = getPermissions(session.account);
  const canViewAllDrafts = perms.canEditAnyArticle || perms.canPublish;
  const assetUrlSet = new Set(rows.map((r) => r.url));
  const UPLOAD_URL_SCAN_RE = /\/api\/media\/uploads\/[^\s"'\\),]+/g;

  // Compute usage count + clickable linked articles in O(articles) single pass instead of O(articles * assets)
  const usageArticlesMap = new Map<
    string,
    Array<{ id: string; slug: string; title: string; status: string; category: string }>
  >();

  for (const art of articles) {
    const visibleToActor =
      art.status === "PUBLISHED" || canViewAllDrafts || art.authorId === session.account.id;
    const summary = visibleToActor
      ? {
          id: art.id,
          slug: art.slug,
          title: art.title,
          status: art.status,
          category: art.category,
        }
      : {
          id: art.id,
          slug: "",
          title: "Naskah internal",
          status: art.status,
          category: art.category,
        };

    const matchedUrls = new Set<string>();
    if (art.coverImage && assetUrlSet.has(art.coverImage)) {
      matchedUrls.add(art.coverImage);
    }
    if (art.blocksJson && art.blocksJson.includes("/api/media/uploads/")) {
      const matches = art.blocksJson.match(UPLOAD_URL_SCAN_RE);
      if (matches) {
        for (const m of matches) {
          if (assetUrlSet.has(m)) matchedUrls.add(m);
        }
      }
    }

    for (const url of matchedUrls) {
      const list = usageArticlesMap.get(url) ?? [];
      list.push(summary);
      usageArticlesMap.set(url, list);
    }
  }

  let assets = rows.map((r) => {
    const linked = usageArticlesMap.get(r.url) ?? [];
    return {
      ...serializeMediaAsset(r),
      usageCount: linked.length,
      usedInArticles: linked.filter((item) => Boolean(item.slug)).slice(0, 12),
    };
  });

  if (q) {
    assets = assets.filter(
      (a) =>
        a.originalName.toLowerCase().includes(q) ||
        a.caption.toLowerCase().includes(q) ||
        a.credit.toLowerCase().includes(q) ||
        a.altText.toLowerCase().includes(q) ||
        a.folder.toLowerCase().includes(q),
    );
  }

  return NextResponse.json({ ok: true, assets });
}

export async function PATCH(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!getPermissions(session.account).canUploadMedia || !hasTokenScope(session.account, "media:manage")) {
    return NextResponse.json({ ok: false, error: "Tidak memiliki izin mengelola media." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }
  const parsed = patchAssetSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Data media tidak valid." }, { status: 400 });

  const data = parsed.data;
  const prisma = getPrisma();
  const existing = await prisma.mediaAsset.findUnique({ where: { id: data.id } });
  if (!existing) return NextResponse.json({ ok: false, error: "Aset media tidak ditemukan." }, { status: 404 });

  const updated = await prisma.mediaAsset.update({
    where: { id: existing.id },
    data: {
      focalX: data.focalX ?? existing.focalX,
      focalY: data.focalY ?? existing.focalY,
      altText: data.altText ?? existing.altText,
      caption: data.caption ?? existing.caption,
      credit: data.credit ?? existing.credit,
      licenseType: data.licenseType ?? existing.licenseType,
      licenseExpiresAt:
        data.licenseExpiresAt === undefined
          ? existing.licenseExpiresAt
          : data.licenseExpiresAt
            ? new Date(data.licenseExpiresAt)
            : null,
      folder: data.folder ?? existing.folder,
    },
    include: { uploadedBy: { select: { name: true } } },
  });

  // Only propagate focal point to articles when explicitly requested (never silently overwrite edited covers!)
  if (data.applyFocalToArticles && (data.focalX !== undefined || data.focalY !== undefined)) {
    await prisma.article.updateMany({
      where: { coverImage: updated.url, lockedById: null },
      data: { coverFocalX: updated.focalX, coverFocalY: updated.focalY },
    }).catch(() => {});
  }

  return NextResponse.json({ ok: true, asset: serializeMediaAsset(updated) });
}

export async function DELETE(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  const perms = getPermissions(session.account);
  if (!perms.canUploadMedia || !hasTokenScope(session.account, "media:delete")) {
    return NextResponse.json({ ok: false, error: "Tidak memiliki izin menghapus media." }, { status: 403 });
  }

  const id = request.nextUrl.searchParams.get("id");
  const force = request.nextUrl.searchParams.get("force") === "1";
  if (!id) return NextResponse.json({ ok: false, error: "ID aset wajib diisi." }, { status: 400 });

  const prisma = getPrisma();
  const target = await prisma.mediaAsset.findUnique({ where: { id } });
  if (!target) return NextResponse.json({ ok: false, error: "Aset media tidak ditemukan." }, { status: 404 });

  if (!force) {
    const usedCount = await prisma.article.count({
      where: {
        deletedAt: null,
        OR: [{ coverImage: target.url }, { blocksJson: { contains: target.url } }],
      },
    });
    if (usedCount > 0) {
      return NextResponse.json(
        {
          ok: false,
          inUse: true,
          usedCount,
          error: `Media ini sedang dipakai di ${usedCount} berita aktif. Ganti gambar pada berita tersebut dulu atau konfirmasi hapus paksa.`,
        },
        { status: 409 },
      );
    }
  }

  await prisma.mediaAsset.delete({ where: { id: target.id } });
  if (target.url.startsWith("/api/media/uploads/")) {
    await deleteUploadedMediaUrls([target.url]);
  }

  const { ipAddress } = await getClientMetadata();
  await recordAuditLog({
    actorId: session.account.id,
    actorName: session.account.name,
    action: "DELETE_MEDIA",
    entityType: "MediaAsset",
    entityId: target.id,
    summary: `Menghapus berkas media "${target.originalName}"`,
    ipAddress,
  });

  return NextResponse.json({ ok: true });
}
