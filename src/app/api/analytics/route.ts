import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { getPermissions } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { serializeExperiment } from "@/lib/serializers";

const beaconSchema = z.object({
  articleId: z.string().min(1),
  event: z.enum(["view", "complete", "heartbeat", "ab_impression", "ab_click"]),
  readSeconds: z.number().int().min(0).max(1800).optional().default(0),
  source: z.enum(["search", "discover", "social", "direct", "newsletter"]).optional().default("direct"),
  variant: z.enum(["A", "B"]).optional(),
});

function todayWibKey(): string {
  const wib = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 10);
}

export async function POST(request: Request) {
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: true });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const parsed = beaconSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });

  const d = parsed.data;
  const prisma = getPrisma();
  const dateKey = todayWibKey();

  if (d.event === "ab_impression" || d.event === "ab_click") {
    if (d.variant === "A" || d.variant === "B") {
      const field =
        d.event === "ab_impression"
          ? d.variant === "A"
            ? "impressionsA"
            : "impressionsB"
          : d.variant === "A"
            ? "clicksA"
            : "clicksB";
      await prisma.headlineExperiment
        .updateMany({
          where: { articleId: d.articleId, status: "RUNNING" },
          data: { [field]: { increment: 1 } },
        })
        .catch(() => {});
    }
    return NextResponse.json({ ok: true });
  }

  const sourceInc: Record<string, { increment: number }> = {};
  if (d.event === "view") {
    if (d.source === "search") sourceInc.sourceSearch = { increment: 1 };
    else if (d.source === "discover") sourceInc.sourceDiscover = { increment: 1 };
    else if (d.source === "social") sourceInc.sourceSocial = { increment: 1 };
    else if (d.source === "newsletter") sourceInc.sourceNewsletter = { increment: 1 };
    else sourceInc.sourceDirect = { increment: 1 };
  }

  await Promise.all([
    prisma.articleAnalyticsDaily
      .upsert({
        where: { articleId_dateKey: { articleId: d.articleId, dateKey } },
        create: {
          articleId: d.articleId,
          dateKey,
          views: d.event === "view" ? 1 : 0,
          completions: d.event === "complete" ? 1 : 0,
          totalReadSeconds: d.readSeconds,
          sourceSearch: d.event === "view" && d.source === "search" ? 1 : 0,
          sourceDiscover: d.event === "view" && d.source === "discover" ? 1 : 0,
          sourceSocial: d.event === "view" && d.source === "social" ? 1 : 0,
          sourceDirect: d.event === "view" && d.source === "direct" ? 1 : 0,
          sourceNewsletter: d.event === "view" && d.source === "newsletter" ? 1 : 0,
        },
        update: {
          ...(d.event === "view" ? { views: { increment: 1 } } : {}),
          ...(d.event === "complete" ? { completions: { increment: 1 } } : {}),
          ...(d.readSeconds > 0 ? { totalReadSeconds: { increment: d.readSeconds } } : {}),
          ...sourceInc,
        },
      })
      .catch(() => {}),
    ...(d.event === "view"
      ? [
          prisma.article
            .updateMany({
              where: { id: d.articleId, status: "PUBLISHED" },
              data: { views: { increment: 1 } },
            })
            .catch(() => {}),
        ]
      : []),
  ]);

  return NextResponse.json({ ok: true });
}

export async function GET(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session || !getPermissions(session.account).canViewAnalytics) {
    return NextResponse.json({ ok: false, error: "Tidak memiliki izin melihat analitik." }, { status: 403 });
  }
  if (!hasDatabaseConfig()) {
    return NextResponse.json({ ok: true, summary: null, topArticles: [], byCategory: [], byAuthor: [], dailyTrend: [], experiments: [] });
  }

  const days = Math.min(90, Math.max(7, Number(request.nextUrl.searchParams.get("days") ?? "30") || 30));
  const format = request.nextUrl.searchParams.get("format");
  const prisma = getPrisma();

  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const startKey = startDate.toISOString().slice(0, 10);

  const [articles, dailyRows, experiments] = await Promise.all([
    prisma.article.findMany({
      where: { status: "PUBLISHED", deletedAt: null },
      select: {
        id: true,
        slug: true,
        title: true,
        category: true,
        authorId: true,
        views: true,
        readMinutes: true,
        publishedAt: true,
        author: { select: { id: true, name: true } },
      },
      orderBy: { views: "desc" },
      take: 200,
    }),
    prisma.articleAnalyticsDaily.findMany({
      where: { dateKey: { gte: startKey } },
      orderBy: { dateKey: "asc" },
    }),
    prisma.headlineExperiment.findMany({
      include: { article: { select: { title: true, slug: true } } },
      orderBy: { startedAt: "desc" },
      take: 20,
    }),
  ]);

  const totalViewsAllTime = articles.reduce((sum, a) => sum + a.views, 0);
  const dailyViews = dailyRows.reduce((sum, r) => sum + r.views, 0);
  const dailyCompletions = dailyRows.reduce((sum, r) => sum + r.completions, 0);
  const dailyReadSeconds = dailyRows.reduce((sum, r) => sum + r.totalReadSeconds, 0);

  const sources = {
    search: dailyRows.reduce((s, r) => s + r.sourceSearch, 0),
    discover: dailyRows.reduce((s, r) => s + r.sourceDiscover, 0),
    social: dailyRows.reduce((s, r) => s + r.sourceSocial, 0),
    direct: dailyRows.reduce((s, r) => s + r.sourceDirect, 0),
    newsletter: dailyRows.reduce((s, r) => s + r.sourceNewsletter, 0),
  };

  // Group by category & author
  const catMap = new Map<string, { category: string; articles: number; views: number }>();
  const authorMap = new Map<string, { name: string; articles: number; views: number }>();
  for (const a of articles) {
    const c = catMap.get(a.category) ?? { category: a.category, articles: 0, views: 0 };
    c.articles += 1;
    c.views += a.views;
    catMap.set(a.category, c);

    const aName = a.author?.name ?? "Redaksi";
    const au = authorMap.get(a.authorId) ?? { name: aName, articles: 0, views: 0 };
    au.articles += 1;
    au.views += a.views;
    authorMap.set(a.authorId, au);
  }

  // Daily trend
  const trendMap = new Map<string, { dateKey: string; views: number; completions: number }>();
  for (const r of dailyRows) {
    const t = trendMap.get(r.dateKey) ?? { dateKey: r.dateKey, views: 0, completions: 0 };
    t.views += r.views;
    t.completions += r.completions;
    trendMap.set(r.dateKey, t);
  }

  // Per-article engagement merge
  const artDailyMap = new Map<string, { views: number; completions: number; seconds: number }>();
  for (const r of dailyRows) {
    const cur = artDailyMap.get(r.articleId) ?? { views: 0, completions: 0, seconds: 0 };
    cur.views += r.views;
    cur.completions += r.completions;
    cur.seconds += r.totalReadSeconds;
    artDailyMap.set(r.articleId, cur);
  }

  const topArticles = articles.slice(0, 20).map((a) => {
    const eng = artDailyMap.get(a.id);
    const trackedViews = eng?.views ?? 0;
    return {
      id: a.id,
      slug: a.slug,
      title: a.title,
      category: a.category,
      authorName: a.author?.name ?? "Redaksi",
      views: a.views,
      recentViews: trackedViews,
      completionRate: trackedViews > 0 ? Math.min(100, Math.round(((eng?.completions ?? 0) / trackedViews) * 100)) : 0,
      avgReadSeconds: trackedViews > 0 ? Math.round((eng?.seconds ?? 0) / trackedViews) : a.readMinutes * 45,
      publishedAt: a.publishedAt?.toISOString() ?? null,
    };
  });

  if (format === "csv") {
    const header = "Judul,Rubrik,Penulis,Total Tayangan,Selesai Baca (%),Rata-rata Detik Baca\n";
    const bodyCsv = topArticles
      .map(
        (a) =>
          `"${a.title.replace(/"/g, '""')}","${a.category}","${a.authorName}",${a.views},${a.completionRate},${a.avgReadSeconds}`,
      )
      .join("\n");
    return new NextResponse(header + bodyCsv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="laporan-redaksi-brh-${todayWibKey()}.csv"`,
      },
    });
  }

  return NextResponse.json({
    ok: true,
    summary: {
      totalArticles: articles.length,
      totalViewsAllTime,
      recentViews: dailyViews,
      completionRate: dailyViews > 0 ? Math.min(100, Math.round((dailyCompletions / dailyViews) * 100)) : 0,
      avgReadSeconds: dailyViews > 0 ? Math.round(dailyReadSeconds / dailyViews) : 0,
      sources,
    },
    topArticles,
    byCategory: Array.from(catMap.values()).sort((a, b) => b.views - a.views),
    byAuthor: Array.from(authorMap.values()).sort((a, b) => b.views - a.views),
    dailyTrend: Array.from(trendMap.values()),
    experiments: experiments.map(serializeExperiment),
  });
}

export async function PATCH(request: Request) {
  const session = await getCurrentSession();
  if (!session || !getPermissions(session.account).canPublish) {
    return NextResponse.json({ ok: false, error: "Tidak memiliki izin menyelesaikan uji judul." }, { status: 403 });
  }
  const body = (await request.json().catch(() => ({}))) as { experimentId?: string; winner?: "A" | "B" };
  if (!body.experimentId || (body.winner !== "A" && body.winner !== "B")) {
    return NextResponse.json({ ok: false, error: "Pilih pemenang A atau B." }, { status: 400 });
  }
  const prisma = getPrisma();
  const exp = await prisma.headlineExperiment.findUnique({ where: { id: body.experimentId } });
  if (!exp) return NextResponse.json({ ok: false, error: "Eksperimen tidak ditemukan." }, { status: 404 });

  const winningTitle = body.winner === "B" ? exp.variantB : exp.variantA;
  await Promise.all([
    prisma.headlineExperiment.update({
      where: { id: exp.id },
      data: { status: "COMPLETED", winner: body.winner, endedAt: new Date() },
    }),
    prisma.article.update({
      where: { id: exp.articleId },
      data: { title: winningTitle, headlineVariantB: null },
    }),
  ]);
  return NextResponse.json({ ok: true, winningTitle });
}
