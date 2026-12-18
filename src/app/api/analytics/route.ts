import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createClient, type InStatement } from "@libsql/client";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { getPermissions, hasTokenScope } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { serializeExperiment } from "@/lib/serializers";

const sourceEnum = z.enum(["search", "discover", "social", "direct", "newsletter"]);

const singleBeaconSchema = z.object({
  articleId: z.string().min(1).max(64),
  event: z.enum(["view", "complete", "heartbeat", "session", "ab_impression", "ab_click"]),
  countView: z.boolean().optional(),
  completed: z.boolean().optional(),
  readSeconds: z.number().int().min(0).max(1800).optional().default(0),
  source: sourceEnum.optional().default("direct"),
  variant: z.enum(["A", "B"]).optional(),
});

const batchEventSchema = z.object({
  articleId: z.string().min(1).max(64),
  countView: z.boolean().optional().default(false),
  completed: z.boolean().optional().default(false),
  readSeconds: z.number().int().min(0).max(1800).optional().default(0),
  source: sourceEnum.optional().default("direct"),
});

const batchPayloadSchema = z.object({
  events: z.array(batchEventSchema).min(1).max(25),
});

interface AggregatedArticleDelta {
  articleId: string;
  views: number;
  completions: number;
  readSeconds: number;
  sourceSearch: number;
  sourceDiscover: number;
  sourceSocial: number;
  sourceDirect: number;
  sourceNewsletter: number;
}

const globalForAnalyticsLibsql = globalThis as typeof globalThis & {
  brhidAnalyticsLibsql?: ReturnType<typeof createClient>;
};

function getAnalyticsLibsqlClient() {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;
  if (!url || !authToken) return null;
  if (!globalForAnalyticsLibsql.brhidAnalyticsLibsql) {
    globalForAnalyticsLibsql.brhidAnalyticsLibsql = createClient({ url, authToken });
  }
  return globalForAnalyticsLibsql.brhidAnalyticsLibsql;
}

function todayWibKey(): string {
  const wib = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 10);
}

async function flushAggregatedDeltas(
  deltas: AggregatedArticleDelta[],
  dateKey: string,
): Promise<void> {
  if (deltas.length === 0) return;

  // Execute all analytics updates in a SINGLE Turso HTTP round-trip via libSQL batch()
  const libsql = getAnalyticsLibsqlClient();
  if (libsql) {
    const statements: InStatement[] = [];
    for (const item of deltas) {
      const id = `an_${crypto.randomBytes(9).toString("hex")}`;
      statements.push({
        sql: `INSERT INTO "ArticleAnalyticsDaily" (
          "id", "articleId", "dateKey", "views", "completions", "totalReadSeconds",
          "sourceSearch", "sourceDiscover", "sourceSocial", "sourceDirect", "sourceNewsletter"
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT("articleId", "dateKey") DO UPDATE SET
          "views" = "views" + excluded."views",
          "completions" = "completions" + excluded."completions",
          "totalReadSeconds" = "totalReadSeconds" + excluded."totalReadSeconds",
          "sourceSearch" = "sourceSearch" + excluded."sourceSearch",
          "sourceDiscover" = "sourceDiscover" + excluded."sourceDiscover",
          "sourceSocial" = "sourceSocial" + excluded."sourceSocial",
          "sourceDirect" = "sourceDirect" + excluded."sourceDirect",
          "sourceNewsletter" = "sourceNewsletter" + excluded."sourceNewsletter"`,
        args: [
          id,
          item.articleId,
          dateKey,
          item.views,
          item.completions,
          item.readSeconds,
          item.sourceSearch,
          item.sourceDiscover,
          item.sourceSocial,
          item.sourceDirect,
          item.sourceNewsletter,
        ],
      });
      if (item.views > 0) {
        statements.push({
          sql: `UPDATE "Article" SET "views" = "views" + ? WHERE "id" = ? AND "status" = 'PUBLISHED'`,
          args: [item.views, item.articleId],
        });
      }
    }
    try {
      await libsql.batch(statements, "write");
      return;
    } catch {
      // Fall back to Prisma if batch fails (e.g., deleted article FK)
    }
  }

  const prisma = getPrisma();
  await Promise.all(
    deltas.flatMap((item) => [
      prisma.articleAnalyticsDaily
        .upsert({
          where: { articleId_dateKey: { articleId: item.articleId, dateKey } },
          create: {
            articleId: item.articleId,
            dateKey,
            views: item.views,
            completions: item.completions,
            totalReadSeconds: item.readSeconds,
            sourceSearch: item.sourceSearch,
            sourceDiscover: item.sourceDiscover,
            sourceSocial: item.sourceSocial,
            sourceDirect: item.sourceDirect,
            sourceNewsletter: item.sourceNewsletter,
          },
          update: {
            ...(item.views > 0 ? { views: { increment: item.views } } : {}),
            ...(item.completions > 0 ? { completions: { increment: item.completions } } : {}),
            ...(item.readSeconds > 0 ? { totalReadSeconds: { increment: item.readSeconds } } : {}),
            ...(item.sourceSearch > 0 ? { sourceSearch: { increment: item.sourceSearch } } : {}),
            ...(item.sourceDiscover > 0 ? { sourceDiscover: { increment: item.sourceDiscover } } : {}),
            ...(item.sourceSocial > 0 ? { sourceSocial: { increment: item.sourceSocial } } : {}),
            ...(item.sourceDirect > 0 ? { sourceDirect: { increment: item.sourceDirect } } : {}),
            ...(item.sourceNewsletter > 0 ? { sourceNewsletter: { increment: item.sourceNewsletter } } : {}),
          },
        })
        .catch(() => {}),
      ...(item.views > 0
        ? [
            prisma.article
              .updateMany({
                where: { id: item.articleId, status: "PUBLISHED" },
                data: { views: { increment: item.views } },
              })
              .catch(() => {}),
          ]
        : []),
    ]),
  );
}

function accumulateDelta(
  map: Map<string, AggregatedArticleDelta>,
  ev: {
    articleId: string;
    countView: boolean;
    completed: boolean;
    readSeconds: number;
    source: "search" | "discover" | "social" | "direct" | "newsletter";
  },
) {
  if (!ev.countView && !ev.completed && ev.readSeconds <= 0) return;
  const cur = map.get(ev.articleId) ?? {
    articleId: ev.articleId,
    views: 0,
    completions: 0,
    readSeconds: 0,
    sourceSearch: 0,
    sourceDiscover: 0,
    sourceSocial: 0,
    sourceDirect: 0,
    sourceNewsletter: 0,
  };
  if (ev.countView) {
    cur.views += 1;
    if (ev.source === "search") cur.sourceSearch += 1;
    else if (ev.source === "discover") cur.sourceDiscover += 1;
    else if (ev.source === "social") cur.sourceSocial += 1;
    else if (ev.source === "newsletter") cur.sourceNewsletter += 1;
    else cur.sourceDirect += 1;
  }
  if (ev.completed) cur.completions += 1;
  if (ev.readSeconds > 0) cur.readSeconds += Math.min(1800, ev.readSeconds);
  map.set(ev.articleId, cur);
}

export async function POST(request: Request) {
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: true });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const dateKey = todayWibKey();

  // 1. Batched session beacons (primary low-usage path: 1 request for an entire multi-article reading session!)
  if (body && typeof body === "object" && "events" in body) {
    const parsedBatch = batchPayloadSchema.safeParse(body);
    if (!parsedBatch.success) return NextResponse.json({ ok: false }, { status: 400 });
    const deltaMap = new Map<string, AggregatedArticleDelta>();
    for (const ev of parsedBatch.data.events) {
      accumulateDelta(deltaMap, ev);
    }
    await flushAggregatedDeltas(Array.from(deltaMap.values()), dateKey);
    return NextResponse.json({ ok: true });
  }

  // 2. Single coalesced or legacy beacon
  const parsed = singleBeaconSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });

  const d = parsed.data;
  if (d.event === "ab_impression" || d.event === "ab_click") {
    if (d.variant === "A" || d.variant === "B") {
      const prisma = getPrisma();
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

  const deltaMap = new Map<string, AggregatedArticleDelta>();
  accumulateDelta(deltaMap, {
    articleId: d.articleId,
    countView: d.event === "view" || (d.event === "session" && Boolean(d.countView)),
    completed: d.event === "complete" || (d.event === "session" && Boolean(d.completed)),
    readSeconds: d.readSeconds,
    source: d.source,
  });
  await flushAggregatedDeltas(Array.from(deltaMap.values()), dateKey);

  return NextResponse.json({ ok: true });
}

export async function GET(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session || !getPermissions(session.account).canViewAnalytics) {
    return NextResponse.json({ ok: false, error: "Tidak memiliki izin melihat analitik." }, { status: 403 });
  }
  if (!hasDatabaseConfig()) {
    return NextResponse.json(
      { ok: true, summary: null, topArticles: [], byCategory: [], byAuthor: [], dailyTrend: [], experiments: [] },
      { headers: { "Cache-Control": "private, no-store" } },
    );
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
      select: {
        articleId: true,
        dateKey: true,
        views: true,
        completions: true,
        totalReadSeconds: true,
        sourceSearch: true,
        sourceDiscover: true,
        sourceSocial: true,
        sourceDirect: true,
        sourceNewsletter: true,
      },
      orderBy: { dateKey: "asc" },
      take: 5000,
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
        "Cache-Control": "private, no-store",
      },
    });
  }

  return NextResponse.json(
    {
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
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function PATCH(request: Request) {
  const session = await getCurrentSession();
  if (!session || !getPermissions(session.account).canPublish || !hasTokenScope(session.account, "analytics:experiments")) {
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
