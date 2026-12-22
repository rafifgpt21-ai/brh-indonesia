import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getClientMetadata, getCurrentSession } from "@/lib/auth";
import { deleteUploadedMediaUrls } from "@/lib/media-storage";
import { getPermissions, hasTokenScope } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { serializeMediaAsset } from "@/lib/serializers";

const MEDIA_URL_SCAN_RE = /\/api\/media\/(?:uploads|placeholders)\/[^\s"'\\),]+/g;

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

function scanTextForAssetUrls(text: string | null | undefined, assetUrlSet: Set<string>, out: Set<string>) {
  if (!text || !text.includes("/api/media/")) return;
  const matches = text.match(MEDIA_URL_SCAN_RE);
  if (!matches) return;
  for (const m of matches) {
    if (assetUrlSet.has(m)) out.add(m);
  }
}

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

  // Gather active references across the entire platform (articles, experts, categories, tags,
  // special series, ads, site settings, live blogs, static pages, team avatars)
  const [
    rows,
    articles,
    experts,
    categories,
    tags,
    seriesList,
    ads,
    siteSettings,
    accounts,
    liveEntries,
    staticPages,
  ] = await Promise.all([
    prisma.mediaAsset.findMany({
      where,
      include: { uploadedBy: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 250,
    }),
    prisma.article.findMany({
      where: {
        deletedAt: null,
        OR: [
          { coverImage: { startsWith: "/api/media/" } },
          { ogImage: { startsWith: "/api/media/" } },
          { audioUrl: { startsWith: "/api/media/" } },
          { blocksJson: { contains: "/api/media/" } },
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
        ogImage: true,
        audioUrl: true,
        blocksJson: true,
      },
      orderBy: { updatedAt: "desc" },
      take: 500,
    }),
    prisma.expertColumnist.findMany({
      where: { avatarUrl: { startsWith: "/api/media/" } },
      select: { avatarUrl: true },
    }),
    prisma.category.findMany({
      where: { coverImage: { startsWith: "/api/media/" } },
      select: { coverImage: true },
    }),
    prisma.tag.findMany({
      where: { bannerImage: { startsWith: "/api/media/" } },
      select: { bannerImage: true },
    }),
    prisma.specialSeries.findMany({
      where: { coverImage: { startsWith: "/api/media/" } },
      select: { coverImage: true },
    }),
    prisma.adCampaign.findMany({
      where: {
        OR: [
          { desktopImageUrl: { startsWith: "/api/media/" } },
          { mobileImageUrl: { startsWith: "/api/media/" } },
        ],
      },
      select: { desktopImageUrl: true, mobileImageUrl: true },
    }),
    prisma.siteSetting.findMany({
      where: { valueJson: { contains: "/api/media/" } },
      select: { valueJson: true },
    }),
    prisma.editorAccount.findMany({
      where: { avatarUrl: { startsWith: "/api/media/" } },
      select: { avatarUrl: true },
    }),
    prisma.liveBlogEntry.findMany({
      where: { blocksJson: { contains: "/api/media/" } },
      select: { blocksJson: true },
      take: 200,
    }),
    prisma.staticPage.findMany({
      where: {
        OR: [
          { blocksJson: { contains: "/api/media/" } },
          { contentHtml: { contains: "/api/media/" } },
        ],
      },
      select: { blocksJson: true, contentHtml: true },
    }),
  ]);

  const perms = getPermissions(session.account);
  const canViewAllDrafts = perms.canEditAnyArticle || perms.canPublish;
  const assetUrlSet = new Set(rows.map((r) => r.url));

  const usageArticlesMap = new Map<
    string,
    Array<{ id: string; slug: string; title: string; status: string; category: string }>
  >();
  const extraUsageCountMap = new Map<string, number>();

  const bumpExtra = (url: string | null | undefined) => {
    if (!url || !assetUrlSet.has(url)) return;
    extraUsageCountMap.set(url, (extraUsageCountMap.get(url) ?? 0) + 1);
  };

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
    if (art.coverImage && assetUrlSet.has(art.coverImage)) matchedUrls.add(art.coverImage);
    if (art.ogImage && assetUrlSet.has(art.ogImage)) matchedUrls.add(art.ogImage);
    if (art.audioUrl && assetUrlSet.has(art.audioUrl)) matchedUrls.add(art.audioUrl);
    scanTextForAssetUrls(art.blocksJson, assetUrlSet, matchedUrls);

    for (const url of matchedUrls) {
      const list = usageArticlesMap.get(url) ?? [];
      list.push(summary);
      usageArticlesMap.set(url, list);
    }
  }

  for (const e of experts) bumpExtra(e.avatarUrl);
  for (const c of categories) bumpExtra(c.coverImage);
  for (const t of tags) bumpExtra(t.bannerImage);
  for (const s of seriesList) bumpExtra(s.coverImage);
  for (const a of accounts) bumpExtra(a.avatarUrl);
  for (const ad of ads) {
    const adUrls = new Set<string>();
    if (ad.desktopImageUrl) adUrls.add(ad.desktopImageUrl);
    if (ad.mobileImageUrl) adUrls.add(ad.mobileImageUrl);
    for (const u of adUrls) bumpExtra(u);
  }
  for (const setting of siteSettings) {
    const matched = new Set<string>();
    scanTextForAssetUrls(setting.valueJson, assetUrlSet, matched);
    for (const u of matched) bumpExtra(u);
  }
  for (const entry of liveEntries) {
    const matched = new Set<string>();
    scanTextForAssetUrls(entry.blocksJson, assetUrlSet, matched);
    for (const u of matched) bumpExtra(u);
  }
  for (const page of staticPages) {
    const matched = new Set<string>();
    scanTextForAssetUrls(page.blocksJson, assetUrlSet, matched);
    scanTextForAssetUrls(page.contentHtml, assetUrlSet, matched);
    for (const u of matched) bumpExtra(u);
  }

  let assets = rows.map((r) => {
    const linked = usageArticlesMap.get(r.url) ?? [];
    const extraCount = extraUsageCountMap.get(r.url) ?? 0;
    return {
      ...serializeMediaAsset(r),
      usageCount: linked.length + extraCount,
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
    const [usedArticles, usedExperts, usedCategories, usedSeries, usedAds, usedSettings] =
      await Promise.all([
        prisma.article.count({
          where: {
            deletedAt: null,
            OR: [
              { coverImage: target.url },
              { ogImage: target.url },
              { audioUrl: target.url },
              { blocksJson: { contains: target.url } },
            ],
          },
        }),
        prisma.expertColumnist.count({ where: { avatarUrl: target.url } }),
        prisma.category.count({ where: { coverImage: target.url } }),
        prisma.specialSeries.count({ where: { coverImage: target.url } }),
        prisma.adCampaign.count({
          where: { OR: [{ desktopImageUrl: target.url }, { mobileImageUrl: target.url }] },
        }),
        prisma.siteSetting.count({ where: { valueJson: { contains: target.url } } }),
      ]);
    const totalUsed =
      usedArticles + usedExperts + usedCategories + usedSeries + usedAds + usedSettings;
    if (totalUsed > 0) {
      return NextResponse.json(
        {
          ok: false,
          inUse: true,
          usedCount: totalUsed,
          error: `Media ini sedang dipakai di ${totalUsed} konten aktif. Ganti gambar tersebut dulu atau konfirmasi hapus paksa.`,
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
