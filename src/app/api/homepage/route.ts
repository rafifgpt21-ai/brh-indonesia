import { NextResponse } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getClientMetadata, getCurrentSession } from "@/lib/auth";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import { getPermissions, hasAnyTokenScope, hasTokenScope } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { serializeHomepageLayout } from "@/lib/serializers";
import { DEFAULT_HOMEPAGE_SECTIONS } from "@/lib/site-config";

const sectionSchema = z.object({
  id: z.string().min(1),
  type: z.enum([
    "BROADSHEET_HERO",
    "SPECIAL_SERIES_BANNER",
    "SPOTLIGHT_DEEP_OPINION",
    "EXPERT_COLUMN",
    "CATEGORY_CLUSTER",
    "LIVE_BLOG_STRIP",
    "INDEX_FEED",
    "DAILY_BRIEFING",
    "NEWSLETTER_BAND",
    "AD_BANNER",
  ]),
  title: z.string().trim().max(100),
  enabled: z.boolean(),
  sourceMode: z.enum(["AUTO", "MANUAL", "HYBRID"]).default("AUTO"),
  categorySlug: z.string().default(""),
  format: z.string().default(""),
  limit: z.number().int().min(1).max(16).default(4),
  pinnedArticleIds: z.array(z.string()).default([]),
  pinExpiresAt: z.string().nullable().default(null),
  deduplicate: z.boolean().default(true),
});

const saveLayoutSchema = z.object({
  action: z.enum(["save_draft", "publish", "restore"]),
  restoreLayoutId: z.string().optional(),
  name: z.string().trim().min(2).max(80).optional().default("Tata Letak Beranda"),
  preset: z.enum(["BROADSHEET", "BREAKING", "SPECIAL", "WEEKEND"]).optional().default("BROADSHEET"),
  sections: z.array(sectionSchema).optional(),
  breakingConfig: z
    .object({
      enabled: z.boolean().default(true),
      mode: z.enum(["AUTO", "CUSTOM"]).default("AUTO"),
      customText: z.string().max(200).default(""),
      customHref: z.string().max(300).default(""),
      expiresAt: z.string().nullable().default(null),
    })
    .optional(),
  announcementConfig: z
    .object({
      enabled: z.boolean().default(false),
      text: z.string().max(220).default(""),
      href: z.string().max(300).default(""),
      tone: z.enum(["neutral", "accent", "info"]).default("neutral"),
      expiresAt: z.string().nullable().default(null),
    })
    .optional(),
});

export async function GET() {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!hasTokenScope(session.account, "studio:read")) {
    return NextResponse.json({ ok: false, error: "Token tidak memiliki izin membaca beranda (studio:read)." }, { status: 403 });
  }
  if (!hasDatabaseConfig()) {
    return NextResponse.json({ ok: true, published: null, draft: null, history: [] });
  }

  const prisma = getPrisma();
  const [publishedRow, draftRow, historyRows] = await Promise.all([
    prisma.homepageLayout.findFirst({
      where: { status: "PUBLISHED" },
      orderBy: { publishedAt: "desc" },
      include: { publishedBy: { select: { name: true } } },
    }),
    prisma.homepageLayout.findFirst({
      where: { status: "DRAFT" },
      orderBy: { updatedAt: "desc" },
      include: { publishedBy: { select: { name: true } } },
    }),
    prisma.homepageLayout.findMany({
      where: { status: "HISTORY" },
      orderBy: { publishedAt: "desc" },
      take: 10,
      include: { publishedBy: { select: { name: true } } },
    }),
  ]);

  return NextResponse.json({
    ok: true,
    published: publishedRow ? serializeHomepageLayout(publishedRow) : null,
    draft: draftRow ? serializeHomepageLayout(draftRow) : null,
    history: historyRows.map(serializeHomepageLayout),
  });
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!getPermissions(session.account).canManageHomepage) {
    return NextResponse.json({ ok: false, error: "Anda tidak memiliki izin mengubah tata letak beranda." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }

  const parsed = saveLayoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Data tata letak tidak valid." }, { status: 400 });
  }

  const data = parsed.data;
  if (session.authType === "api_token") {
    if (data.action === "save_draft" && !hasAnyTokenScope(session.account, ["homepage:draft", "homepage:publish"])) {
      return NextResponse.json({ ok: false, error: "Token tidak memiliki izin menyimpan draf beranda (homepage:draft)." }, { status: 403 });
    }
    if ((data.action === "publish" || data.action === "restore") && !hasTokenScope(session.account, "homepage:publish")) {
      return NextResponse.json({ ok: false, error: "Token tidak memiliki izin menerbitkan/memulihkan beranda (homepage:publish)." }, { status: 403 });
    }
  }
  const prisma = getPrisma();
  const { ipAddress } = await getClientMetadata();

  if (data.action === "restore" && data.restoreLayoutId) {
    const target = await prisma.homepageLayout.findUnique({ where: { id: data.restoreLayoutId } });
    if (!target) return NextResponse.json({ ok: false, error: "Riwayat tata letak tidak ditemukan." }, { status: 404 });

    await prisma.homepageLayout.updateMany({
      where: { status: "PUBLISHED" },
      data: { status: "HISTORY" },
    });

    const restored = await prisma.homepageLayout.create({
      data: {
        name: target.name,
        status: "PUBLISHED",
        preset: target.preset,
        sectionsJson: target.sectionsJson,
        breakingConfigJson: target.breakingConfigJson,
        announcementConfigJson: target.announcementConfigJson,
        publishedById: session.account.id,
        publishedAt: new Date(),
      },
      include: { publishedBy: { select: { name: true } } },
    });

    await recordAuditLog({
      actorId: session.account.id,
      actorName: session.account.name,
      action: "RESTORE_HOMEPAGE_LAYOUT",
      entityType: "HomepageLayout",
      entityId: restored.id,
      summary: `Memulihkan tata letak beranda "${restored.name}"`,
      ipAddress,
    });

    invalidateCacheTags([CACHE_TAGS.HOMEPAGE], ["/"]);
    return NextResponse.json({ ok: true, published: serializeHomepageLayout(restored) });
  }

  const sectionsJson = JSON.stringify(data.sections ?? DEFAULT_HOMEPAGE_SECTIONS);
  const breakingConfigJson = JSON.stringify(
    data.breakingConfig ?? { enabled: true, mode: "AUTO", customText: "", customHref: "", expiresAt: null },
  );
  const announcementConfigJson = JSON.stringify(
    data.announcementConfig ?? { enabled: false, text: "", href: "", tone: "neutral", expiresAt: null },
  );

  if (data.action === "save_draft") {
    const existingDraft = await prisma.homepageLayout.findFirst({ where: { status: "DRAFT" } });
    const draft = existingDraft
      ? await prisma.homepageLayout.update({
          where: { id: existingDraft.id },
          data: {
            name: data.name,
            preset: data.preset,
            sectionsJson,
            breakingConfigJson,
            announcementConfigJson,
          },
          include: { publishedBy: { select: { name: true } } },
        })
      : await prisma.homepageLayout.create({
          data: {
            name: data.name,
            status: "DRAFT",
            preset: data.preset,
            sectionsJson,
            breakingConfigJson,
            announcementConfigJson,
          },
          include: { publishedBy: { select: { name: true } } },
        });

    return NextResponse.json({ ok: true, draft: serializeHomepageLayout(draft) });
  }

  if (data.action === "publish" && (!data.sections || data.sections.length === 0)) {
    return NextResponse.json(
      { ok: false, error: "Susunan zona beranda tidak boleh kosong saat diterbitkan." },
      { status: 400 },
    );
  }

  // Publish new homepage layout atomically (archive previous PUBLISHED into HISTORY for instant Rollback)
  const published = await prisma.$transaction(async (tx) => {
    await tx.homepageLayout.updateMany({
      where: { status: "PUBLISHED" },
      data: { status: "HISTORY" },
    });

    const created = await tx.homepageLayout.create({
      data: {
        name: data.name,
        status: "PUBLISHED",
        preset: data.preset,
        sectionsJson,
        breakingConfigJson,
        announcementConfigJson,
        publishedById: session.account.id,
        publishedAt: new Date(),
      },
      include: { publishedBy: { select: { name: true } } },
    });

    await tx.homepageLayout.deleteMany({ where: { status: "DRAFT" } });
    return created;
  });

  await recordAuditLog({
    actorId: session.account.id,
    actorName: session.account.name,
    action: "PUBLISH_HOMEPAGE_LAYOUT",
    entityType: "HomepageLayout",
    entityId: published.id,
    summary: `Menerbitkan tata letak beranda "${published.name}" (Mode ${published.preset})`,
    ipAddress,
  });

  invalidateCacheTags([CACHE_TAGS.HOMEPAGE], ["/"]);
  return NextResponse.json({ ok: true, published: serializeHomepageLayout(published) });
}
