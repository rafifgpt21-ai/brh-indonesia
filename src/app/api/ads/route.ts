import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getClientMetadata, getCurrentSession } from "@/lib/auth";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import { getPermissions } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { serializeAdCampaign, serializeAdSlot } from "@/lib/serializers";

const campaignSchema = z.object({
  action: z.literal("save_campaign"),
  id: z.string().optional(),
  slotId: z.string().min(1, "Pilih slot penempatan iklan."),
  name: z.string().trim().min(2, "Nama kampanye minimal 2 karakter.").max(120),
  advertiser: z.string().trim().max(120).optional().default(""),
  kind: z.enum(["DIRECT_BANNER", "PROGRAMMATIC_ID", "NATIVE_SPONSOR"]).default("DIRECT_BANNER"),
  desktopImageUrl: z.string().trim().optional().nullable(),
  mobileImageUrl: z.string().trim().optional().nullable(),
  targetUrl: z.string().trim().max(400).optional().nullable(),
  altText: z.string().trim().max(200).optional().default(""),
  programmaticUnitId: z.string().trim().max(120).optional().nullable(),
  targetCategories: z.array(z.string()).default([]),
  startAt: z.string().optional().nullable(),
  endAt: z.string().optional().nullable(),
  active: z.boolean().default(true),
});

const slotPatchSchema = z.object({
  action: z.literal("update_slot"),
  id: z.string().min(1),
  afterParagraph: z.number().int().min(1).max(20).optional(),
  enabledDesktop: z.boolean().optional(),
  enabledMobile: z.boolean().optional(),
  active: z.boolean().optional(),
});

const trackSchema = z.object({
  action: z.enum(["impression", "click"]),
  campaignId: z.string().min(1),
});

const batchImpressionsSchema = z.object({
  action: z.literal("batch_impressions"),
  items: z
    .array(
      z.object({
        campaignId: z.string().min(1).max(64),
        count: z.number().int().min(1).max(50).optional().default(1),
      }),
    )
    .min(1)
    .max(25),
});

export async function GET() {
  const session = await getCurrentSession();
  if (!session || !getPermissions(session.account).canManageAds) {
    return NextResponse.json({ ok: false, error: "Tidak memiliki izin mengelola iklan." }, { status: 403 });
  }
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: true, slots: [], campaigns: [] });

  const prisma = getPrisma();
  const [slots, campaigns] = await Promise.all([
    prisma.adSlot.findMany({ orderBy: { code: "asc" } }),
    prisma.adCampaign.findMany({
      include: { slot: { select: { code: true, name: true } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return NextResponse.json({
    ok: true,
    slots: slots.map(serializeAdSlot),
    campaigns: campaigns.map(serializeAdCampaign),
  });
}

export async function POST(request: Request) {
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: true });
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }

  const prisma = getPrisma();

  // Public batched impressions (1 invocation for all visible ad slots in a session!)
  if (body.action === "batch_impressions") {
    const parsed = batchImpressionsSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });
    const counts = new Map<string, number>();
    for (const item of parsed.data.items) {
      counts.set(item.campaignId, (counts.get(item.campaignId) ?? 0) + item.count);
    }
    await Promise.all(
      Array.from(counts.entries()).map(([campaignId, inc]) =>
        prisma.adCampaign
          .updateMany({
            where: { id: campaignId },
            data: { impressions: { increment: inc } },
          })
          .catch(() => {}),
      ),
    );
    return NextResponse.json({ ok: true });
  }

  // Public tracking for single impression/click
  if (body.action === "impression" || body.action === "click") {
    const parsed = trackSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });
    await prisma.adCampaign
      .updateMany({
        where: { id: parsed.data.campaignId },
        data:
          parsed.data.action === "impression"
            ? { impressions: { increment: 1 } }
            : { clicks: { increment: 1 } },
      })
      .catch(() => {});
    return NextResponse.json({ ok: true });
  }

  const session = await getCurrentSession();
  if (!session || !getPermissions(session.account).canManageAds) {
    return NextResponse.json({ ok: false, error: "Tidak memiliki izin mengelola iklan." }, { status: 403 });
  }

  if (body.action === "update_slot") {
    const parsed = slotPatchSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ ok: false, error: "Data slot tidak valid." }, { status: 400 });
    const updated = await prisma.adSlot.update({
      where: { id: parsed.data.id },
      data: {
        afterParagraph: parsed.data.afterParagraph,
        enabledDesktop: parsed.data.enabledDesktop,
        enabledMobile: parsed.data.enabledMobile,
        active: parsed.data.active,
      },
    });
    invalidateCacheTags([CACHE_TAGS.ADS], ["/"]);
    return NextResponse.json({ ok: true, slot: serializeAdSlot(updated) });
  }

  const parsed = campaignSchema.safeParse({ ...body, action: "save_campaign" });
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Data kampanye tidak valid." }, { status: 400 });
  }
  const d = parsed.data;
  const payload = {
    slotId: d.slotId,
    name: d.name,
    advertiser: d.advertiser,
    kind: d.kind,
    desktopImageUrl: d.desktopImageUrl || null,
    mobileImageUrl: d.mobileImageUrl || null,
    targetUrl: d.targetUrl || null,
    altText: d.altText || d.name,
    programmaticUnitId: d.programmaticUnitId || null,
    targetCategoriesJson: JSON.stringify(d.targetCategories),
    startAt: d.startAt ? new Date(d.startAt) : null,
    endAt: d.endAt ? new Date(d.endAt) : null,
    active: d.active,
  };

  const saved = d.id
    ? await prisma.adCampaign.update({
        where: { id: d.id },
        data: payload,
        include: { slot: { select: { code: true, name: true } } },
      })
    : await prisma.adCampaign.create({
        data: { ...payload, createdById: session.account.id },
        include: { slot: { select: { code: true, name: true } } },
      });

  const { ipAddress } = await getClientMetadata();
  await recordAuditLog({
    actorId: session.account.id,
    actorName: session.account.name,
    action: d.id ? "UPDATE_AD_CAMPAIGN" : "CREATE_AD_CAMPAIGN",
    entityType: "AdCampaign",
    entityId: saved.id,
    summary: `${d.id ? "Memperbarui" : "Membuat"} kampanye iklan "${saved.name}"`,
    ipAddress,
  });

  invalidateCacheTags([CACHE_TAGS.ADS], ["/"]);
  return NextResponse.json({ ok: true, campaign: serializeAdCampaign(saved) });
}

export async function DELETE(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session || !getPermissions(session.account).canManageAds) {
    return NextResponse.json({ ok: false, error: "Tidak memiliki izin." }, { status: 403 });
  }
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ ok: false, error: "ID wajib diisi." }, { status: 400 });
  const prisma = getPrisma();
  await prisma.adCampaign.delete({ where: { id } }).catch(() => {});
  invalidateCacheTags([CACHE_TAGS.ADS], ["/"]);
  return NextResponse.json({ ok: true });
}
