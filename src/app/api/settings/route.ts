import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getClientMetadata, getCurrentSession } from "@/lib/auth";
import { CACHE_TAGS, invalidateAllPortalCache, invalidateCacheTags } from "@/lib/cache-tags";
import { encryptSecret } from "@/lib/crypto-utils";
import { getPermissions, hasTokenScope } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { hasR2Config } from "@/lib/r2";
import {
  DEFAULT_BRAND_SETTINGS,
  DEFAULT_COMPANY_SETTINGS,
  DEFAULT_FEATURE_FLAGS,
  DEFAULT_INTEGRATIONS,
  DEFAULT_SEO_SETTINGS,
  getIntegrationSettingsServer,
  getSiteSettingsServer,
} from "@/lib/site-config";
import type { IntegrationSettings } from "@/lib/news-types";

const patchSettingsSchema = z.object({
  group: z.enum(["brand", "company", "seo", "features", "integrations", "cache_refresh"]),
  value: z.record(z.string(), z.unknown()).optional(),
});

const SECRET_KEYS: Array<keyof IntegrationSettings> = [
  "resendApiKey",
  "telegramBotToken",
  "aiApiKey",
  "vapidPrivateKey",
  "cronSecret",
];

export async function GET(request: NextRequest) {
  const action = request.nextUrl.searchParams.get("action");

  if (action === "export") {
    const session = await getCurrentSession();
    if (!session || !getPermissions(session.account).canManageSettings || !hasTokenScope(session.account, "settings:read")) {
      return NextResponse.json({ ok: false, error: "Tidak memiliki izin ekspor data." }, { status: 403 });
    }
    const prisma = getPrisma();
    const [articles, categories, tags, pages, navItems, redirects, settings] = await Promise.all([
      prisma.article.findMany({ orderBy: { updatedAt: "desc" } }),
      prisma.category.findMany({ orderBy: { sortOrder: "asc" } }),
      prisma.tag.findMany({ orderBy: { name: "asc" } }),
      prisma.staticPage.findMany(),
      prisma.navigationItem.findMany(),
      prisma.urlRedirect.findMany(),
      getSiteSettingsServer(),
    ]);
    return new NextResponse(
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          version: "brhid-newsroom-os-1.0",
          settings,
          categories,
          tags,
          pages,
          navigation: navItems,
          redirects,
          articles,
        },
        null,
        2,
      ),
      {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="brhid-backup-${new Date().toISOString().slice(0, 10)}.json"`,
        },
      },
    );
  }

  const settings = await getSiteSettingsServer();
  const session = await getCurrentSession();
  const includePrivate =
    request.nextUrl.searchParams.get("scope") === "studio" &&
    Boolean(session && getPermissions(session.account).canManageSettings && hasTokenScope(session.account, "settings:read"));

  if (!includePrivate) {
    return NextResponse.json({ ok: true, settings });
  }

  const integrations = await getIntegrationSettingsServer(true);
  const prisma = getPrisma();
  const [articleCount, mediaStats] = hasDatabaseConfig()
    ? await Promise.all([
        prisma.article.count({ where: { deletedAt: null } }),
        prisma.mediaAsset.aggregate({ _count: true, _sum: { sizeBytes: true } }),
      ])
    : [0, { _count: 0, _sum: { sizeBytes: 0 } }];

  return NextResponse.json({
    ok: true,
    settings: { ...settings, integrations },
    health: {
      databaseConnected: hasDatabaseConfig(),
      r2Connected: hasR2Config(),
      articleCount,
      mediaCount: mediaStats._count,
      mediaBytes: mediaStats._sum.sizeBytes ?? 0,
    },
  });
}

export async function PATCH(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!getPermissions(session.account).canManageSettings) {
    return NextResponse.json({ ok: false, error: "Anda tidak memiliki izin mengubah pengaturan situs." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }

  const parsed = patchSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Format pengaturan tidak valid." }, { status: 400 });
  }

  const { group, value } = parsed.data;
  const { ipAddress } = await getClientMetadata();

  if (group === "cache_refresh") {
    if (!hasTokenScope(session.account, "cache:refresh")) {
      return NextResponse.json({ ok: false, error: "Token tidak memiliki izin menyegarkan cache (cache:refresh)." }, { status: 403 });
    }
    invalidateAllPortalCache();
    await recordAuditLog({
      actorId: session.account.id,
      actorName: session.account.name,
      action: "REFRESH_CACHE",
      entityType: "SiteSetting",
      summary: "Menyegarkan cache tampilan seluruh portal publik",
      ipAddress,
    });
    return NextResponse.json({ ok: true, message: "Tampilan situs berhasil disegarkan." });
  }

  if (!hasTokenScope(session.account, "settings:write")) {
    return NextResponse.json({ ok: false, error: "Token tidak memiliki izin mengubah pengaturan situs (settings:write)." }, { status: 403 });
  }

  if (!value) {
    return NextResponse.json({ ok: false, error: "Nilai pengaturan kosong." }, { status: 400 });
  }

  const prisma = getPrisma();
  const current = await getSiteSettingsServer();

  let merged: Record<string, unknown>;
  let isSecret = false;

  if (group === "brand") {
    merged = { ...DEFAULT_BRAND_SETTINGS, ...current.brand, ...value };
  } else if (group === "company") {
    merged = { ...DEFAULT_COMPANY_SETTINGS, ...current.company, ...value };
  } else if (group === "seo") {
    merged = { ...DEFAULT_SEO_SETTINGS, ...current.seo, ...value };
  } else if (group === "features") {
    merged = { ...DEFAULT_FEATURE_FLAGS, ...current.features, ...value };
  } else {
    isSecret = true;
    const existingPlain = await getIntegrationSettingsServer(false);
    const nextIntegrations: Record<string, unknown> = { ...DEFAULT_INTEGRATIONS, ...existingPlain };
    for (const [k, v] of Object.entries(value)) {
      if (typeof v !== "string") continue;
      if (SECRET_KEYS.includes(k as keyof IntegrationSettings)) {
        // Keep existing secret if masked placeholder was sent back unchanged
        if (v.includes("••••")) continue;
        nextIntegrations[k] = v.trim() ? encryptSecret(v.trim()) : "";
      } else {
        nextIntegrations[k] = v.trim();
      }
    }
    // Re-encrypt untouched secret keys
    for (const sk of SECRET_KEYS) {
      const currentVal = String(nextIntegrations[sk] ?? "");
      if (currentVal && !currentVal.startsWith("enc:v1:")) {
        nextIntegrations[sk] = encryptSecret(currentVal);
      }
    }
    merged = nextIntegrations;
  }

  await prisma.siteSetting.upsert({
    where: { key: group },
    create: {
      key: group,
      group,
      valueJson: JSON.stringify(merged),
      isSecret,
      updatedById: session.account.id,
    },
    update: {
      valueJson: JSON.stringify(merged),
      isSecret,
      updatedById: session.account.id,
    },
  });

  await recordAuditLog({
    actorId: session.account.id,
    actorName: session.account.name,
    action: "UPDATE_SITE_SETTINGS",
    entityType: "SiteSetting",
    entityId: group,
    summary: `Memperbarui pengaturan situs bagian "${group}"`,
    ipAddress,
  });

  invalidateCacheTags(
    [CACHE_TAGS.SETTINGS, CACHE_TAGS.ARTICLES, CACHE_TAGS.HOMEPAGE, CACHE_TAGS.ADS],
    [
      "/",
      "/(portal)/berita/[slug]",
      "/(portal)/live/[slug]",
      "/redaksi-kami",
      "/robots.txt",
      "/manifest.webmanifest",
      "/sitemap.xml",
      "/og/site",
    ],
  );
  const refreshed = await getSiteSettingsServer();
  const maskedInt = await getIntegrationSettingsServer(true);
  return NextResponse.json({
    ok: true,
    settings: { ...refreshed, integrations: maskedInt },
  });
}
