import { NextResponse, type NextRequest } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { syncArticleSearchIndex } from "@/lib/public-data";
import { getIntegrationSettingsServer } from "@/lib/site-config";

export async function POST(request: NextRequest) {
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: true, published: 0 });

  // Allow either valid cron secret header OR authenticated editor triggering manually
  const authHeader = request.headers.get("x-cron-secret") || request.nextUrl.searchParams.get("secret") || "";
  const integrations = await getIntegrationSettingsServer(false);
  const envSecret = process.env.CRON_SECRET || integrations.cronSecret || "";
  const session = await getCurrentSession();

  if (!session && (!envSecret || authHeader !== envSecret)) {
    return NextResponse.json({ ok: false, error: "Tidak diizinkan." }, { status: 401 });
  }

  const prisma = getPrisma();
  const now = new Date();

  // 1. Publish due SCHEDULED articles
  const due = await prisma.article.findMany({
    where: { status: "SCHEDULED", deletedAt: null, scheduledAt: { lte: now } },
    select: { id: true, slug: true, scheduledAt: true },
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

  // 4. Purge Trash older than 30 days
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const purgedTrash = await prisma.article.deleteMany({
    where: { deletedAt: { lte: thirtyDaysAgo } },
  });

  if (due.length > 0 || expiredRes.count > 0 || expiredAds.count > 0) {
    invalidateCacheTags([CACHE_TAGS.ARTICLES, CACHE_TAGS.HOMEPAGE, CACHE_TAGS.ADS], ["/", "/indeks"]);
  }

  return NextResponse.json({
    ok: true,
    publishedScheduled: due.length,
    archivedExpired: expiredRes.count,
    deactivatedAds: expiredAds.count,
    purgedTrash: purgedTrash.count,
  });
}

export async function GET(request: NextRequest) {
  return POST(request);
}
