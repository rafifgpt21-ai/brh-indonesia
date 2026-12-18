import { NextResponse, type NextRequest } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { hasTokenScope } from "@/lib/permissions";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import { INTERNAL_CRON_HEADER, isValidInternalCronToken } from "@/lib/internal-cron";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { syncArticleSearchIndex } from "@/lib/public-data";
import { getIntegrationSettingsServer } from "@/lib/site-config";

const IN_FLIGHT_SYMBOL = Symbol.for("brhid.publishTickInFlight");

interface PublishTickSummary {
  ok: true;
  publishedScheduled: number;
  archivedExpired: number;
  deactivatedAds: number;
  purgedTrash: number;
  purgedExpiredSessions: number;
  purgedRateLimits: number;
  purgedAuditLogs: number;
}

type GlobalWithInFlight = typeof globalThis & {
  [IN_FLIGHT_SYMBOL]?: Promise<PublishTickSummary>;
};

async function executePublishTick(includeHousekeeping: boolean): Promise<PublishTickSummary> {
  const prisma = getPrisma();
  const now = new Date();

  // 1. Publish due SCHEDULED articles
  const due = await prisma.article.findMany({
    where: { status: "SCHEDULED", deletedAt: null, scheduledAt: { lte: now } },
    select: { id: true, slug: true, scheduledAt: true, isLiveBlog: true },
  });
  for (const item of due) {
    await prisma.article.update({
      where: { id: item.id },
      data: { status: "PUBLISHED", publishedAt: item.scheduledAt ?? now },
    });
    void syncArticleSearchIndex(item.id);
  }

  // 2. Unpublish expired articles
  const expiredRes = await prisma.article.updateMany({
    where: { status: "PUBLISHED", unpublishAt: { lte: now } },
    data: { status: "ARCHIVED", isLead: false, isBreaking: false },
  });

  // 3. Deactivate expired ad campaigns
  const expiredAds = await prisma.adCampaign.updateMany({
    where: { active: true, endAt: { lte: now } },
    data: { active: false },
  });

  // 4. Purge Trash older than 30 days & housekeeping expired sessions / rate limits / old audit logs
  let purgedTrashCount = 0;
  let purgedEditorSessionsCount = 0;
  let purgedReaderSessionsCount = 0;
  let purgedRateLimitsCount = 0;
  let purgedAuditLogsCount = 0;

  if (includeHousekeeping) {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const halfYearAgo = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000);
    const [purgedTrash, purgedEditorSessions, purgedReaderSessions, purgedRateLimits, purgedAuditLogs] =
      await Promise.all([
        prisma.article.deleteMany({ where: { deletedAt: { lte: thirtyDaysAgo } } }),
        prisma.editorSession.deleteMany({ where: { expiresAt: { lte: sevenDaysAgo } } }),
        prisma.readerSession.deleteMany({ where: { expiresAt: { lte: sevenDaysAgo } } }),
        prisma.loginRateLimit.deleteMany({ where: { expiresAt: { lte: sevenDaysAgo } } }),
        prisma.auditLog.deleteMany({ where: { createdAt: { lte: halfYearAgo } } }),
      ]);
    purgedTrashCount = purgedTrash.count;
    purgedEditorSessionsCount = purgedEditorSessions.count;
    purgedReaderSessionsCount = purgedReaderSessions.count;
    purgedRateLimitsCount = purgedRateLimits.count;
    purgedAuditLogsCount = purgedAuditLogs.count;
  }

  if (due.length > 0 || expiredRes.count > 0 || expiredAds.count > 0) {
    const paths = [
      "/",
      "/indeks",
      "/kolom",
      "/tersimpan",
      "/untuk-anda",
      "/sitemap.xml",
      "/rss.xml",
      "/news-sitemap.xml",
    ];
    for (const item of due) {
      paths.push(`/berita/${item.slug}`);
      if (item.isLiveBlog) {
        paths.push(`/live/${item.slug}`);
      }
    }
    invalidateCacheTags([CACHE_TAGS.ARTICLES, CACHE_TAGS.HOMEPAGE, CACHE_TAGS.ADS], paths);
  }

  return {
    ok: true,
    publishedScheduled: due.length,
    archivedExpired: expiredRes.count,
    deactivatedAds: expiredAds.count,
    purgedTrash: purgedTrashCount,
    purgedExpiredSessions: purgedEditorSessionsCount + purgedReaderSessionsCount,
    purgedRateLimits: purgedRateLimitsCount,
    purgedAuditLogs: purgedAuditLogsCount,
  };
}

export async function POST(request: NextRequest) {
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: true, publishedScheduled: 0 });

  // Allow internal in-app VPS scheduler token, valid cron secret, OR authenticated editor
  const isInternal = isValidInternalCronToken(request.headers.get(INTERNAL_CRON_HEADER));
  if (!isInternal) {
    const authHeader =
      request.headers.get("x-cron-secret") || request.nextUrl.searchParams.get("secret") || "";
    const integrations = await getIntegrationSettingsServer(false);
    const envSecret = process.env.CRON_SECRET || integrations.cronSecret || "";
    const session = await getCurrentSession();

    if (!session && (!envSecret || authHeader !== envSecret)) {
      return NextResponse.json({ ok: false, error: "Tidak diizinkan." }, { status: 401 });
    }
    if (session?.authType === "api_token" && !hasTokenScope(session.account, "cron:trigger") && (!envSecret || authHeader !== envSecret)) {
      return NextResponse.json({ ok: false, error: "Token tidak memiliki izin menjalankan cron tick (cron:trigger)." }, { status: 403 });
    }
  }

  const includeHousekeeping =
    !(isInternal && request.nextUrl.searchParams.get("housekeeping") === "0");

  const g = globalThis as GlobalWithInFlight;
  const run =
    g[IN_FLIGHT_SYMBOL] ??
    (g[IN_FLIGHT_SYMBOL] = executePublishTick(includeHousekeeping).finally(() => {
      delete g[IN_FLIGHT_SYMBOL];
    }));

  const summary = await run;
  return NextResponse.json(summary);
}

export async function GET(request: NextRequest) {
  return POST(request);
}
