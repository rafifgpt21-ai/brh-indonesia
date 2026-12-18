import { NextResponse, type NextRequest } from "next/server";
import { unstable_cache } from "next/cache";
import { z } from "zod";
import { getClientMetadata, getCurrentSession } from "@/lib/auth";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import type { PollItem } from "@/lib/news-types";
import { sha256Hex } from "@/lib/password";
import { getPermissions, hasTokenScope } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";

const createPollSchema = z.object({
  action: z.literal("create").optional().default("create"),
  question: z.string().trim().min(6, "Pertanyaan minimal 6 karakter.").max(240),
  options: z.array(z.string().trim().min(1).max(120)).min(2, "Minimal 2 pilihan jawaban.").max(6),
  closesAt: z.string().optional().nullable(),
});

const votePollSchema = z.object({
  action: z.literal("vote"),
  pollId: z.string().min(1),
  optionId: z.string().min(1),
});

function buildAggregatedPollItem(
  row: {
    id: string;
    question: string;
    optionsJson: string;
    active: boolean;
    closesAt: Date | null;
    createdAt: Date;
  },
  countsByOption: Map<string, number>,
  userVotedOptionId?: string | null,
): PollItem {
  let rawOptions: PollItem["options"] = [];
  try {
    const parsed = JSON.parse(row.optionsJson || "[]");
    if (Array.isArray(parsed)) rawOptions = parsed;
  } catch {}

  let totalVotes = 0;
  const options = rawOptions.map((o) => {
    const votes = countsByOption.get(o.id) ?? 0;
    totalVotes += votes;
    return { ...o, votes };
  });

  return {
    id: row.id,
    question: row.question,
    options,
    active: row.active,
    closesAt: row.closesAt ? row.closesAt.toISOString() : null,
    totalVotes,
    userVotedOptionId: userVotedOptionId ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Aggregated via SQL GROUP BY + cached to avoid reading thousands of PollVote rows per view */
async function loadPollAggregated(pollId: string): Promise<PollItem | null> {
  if (!hasDatabaseConfig()) return null;
  const prisma = getPrisma();
  const [row, grouped] = await Promise.all([
    prisma.poll.findUnique({ where: { id: pollId } }),
    prisma.pollVote.groupBy({
      by: ["optionId"],
      where: { pollId },
      _count: { _all: true },
    }),
  ]);
  if (!row) return null;
  const counts = new Map<string, number>();
  for (const g of grouped) counts.set(g.optionId, g._count._all);
  return buildAggregatedPollItem(row, counts, null);
}

const loadPublicPollCached = unstable_cache(
  async (pollId: string) => loadPollAggregated(pollId),
  ["public-poll-by-id"],
  { revalidate: 120, tags: [CACHE_TAGS.POLLS] },
);

export async function GET(request: NextRequest) {
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: true, polls: [], poll: null });
  const id = request.nextUrl.searchParams.get("id");
  const prisma = getPrisma();

  if (id) {
    const poll = await loadPublicPollCached(id);
    if (!poll) return NextResponse.json({ ok: false, error: "Polling tidak ditemukan." }, { status: 404 });
    return NextResponse.json(
      { ok: true, poll },
      {
        headers: {
          "Cache-Control": "public, max-age=30, s-maxage=120, stale-while-revalidate=600",
          "CDN-Cache-Control": "public, s-maxage=120, stale-while-revalidate=600",
          "Vercel-CDN-Cache-Control": "public, s-maxage=120, stale-while-revalidate=600",
        },
      },
    );
  }

  const rows = await prisma.poll.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  const pollIds = rows.map((r) => r.id);
  const grouped =
    pollIds.length > 0
      ? await prisma.pollVote.groupBy({
          by: ["pollId", "optionId"],
          where: { pollId: { in: pollIds } },
          _count: { _all: true },
        })
      : [];

  const countsMap = new Map<string, Map<string, number>>();
  for (const g of grouped) {
    let m = countsMap.get(g.pollId);
    if (!m) {
      m = new Map<string, number>();
      countsMap.set(g.pollId, m);
    }
    m.set(g.optionId, g._count._all);
  }

  return NextResponse.json(
    {
      ok: true,
      polls: rows.map((r) => buildAggregatedPollItem(r, countsMap.get(r.id) ?? new Map())),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }

  const prisma = getPrisma();

  if (body.action === "vote") {
    const parsed = votePollSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ ok: false, error: "Pilihan suara tidak valid." }, { status: 400 });
    const poll = await prisma.poll.findUnique({ where: { id: parsed.data.pollId } });
    if (!poll || !poll.active || (poll.closesAt && poll.closesAt <= new Date())) {
      return NextResponse.json({ ok: false, error: "Jajak pendapat sudah ditutup." }, { status: 400 });
    }
    const { ipAddress, userAgent } = await getClientMetadata();
    const voterHash = sha256Hex(`${poll.id}|${ipAddress ?? "anon"}|${(userAgent ?? "").slice(0, 60)}`);
    await prisma.pollVote.upsert({
      where: { pollId_voterHash: { pollId: poll.id, voterHash } },
      create: { pollId: poll.id, optionId: parsed.data.optionId, voterHash },
      update: { optionId: parsed.data.optionId },
    });
    invalidateCacheTags([CACHE_TAGS.POLLS]);
    const refreshed = await loadPollAggregated(poll.id);
    return NextResponse.json({
      ok: true,
      poll: refreshed ? { ...refreshed, userVotedOptionId: parsed.data.optionId } : null,
    });
  }

  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!hasTokenScope(session.account, "community:moderate")) {
    return NextResponse.json({ ok: false, error: "Token tidak memiliki izin membuat jajak pendapat (community:moderate)." }, { status: 403 });
  }
  const parsed = createPollSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Data jajak pendapat tidak valid." }, { status: 400 });
  }

  const options = parsed.data.options.map((label, idx) => ({
    id: `opt-${idx + 1}`,
    label,
  }));

  const created = await prisma.poll.create({
    data: {
      question: parsed.data.question,
      optionsJson: JSON.stringify(options),
      closesAt: parsed.data.closesAt ? new Date(parsed.data.closesAt) : null,
      createdById: session.account.id,
    },
  });

  invalidateCacheTags([CACHE_TAGS.POLLS]);
  return NextResponse.json(
    { ok: true, poll: buildAggregatedPollItem(created, new Map()) },
    { status: 201 },
  );
}

export async function PATCH(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  const perms = getPermissions(session.account);
  if ((!perms.canModerateCommunity && !perms.canEditAnyArticle) || !hasTokenScope(session.account, "community:moderate")) {
    return NextResponse.json({ ok: false, error: "Tidak memiliki izin." }, { status: 403 });
  }
  const body = (await request.json().catch(() => ({}))) as { id?: string; active?: boolean };
  if (!body.id) return NextResponse.json({ ok: false, error: "ID wajib diisi." }, { status: 400 });
  const prisma = getPrisma();
  await prisma.poll.update({
    where: { id: body.id },
    data: { active: body.active },
  });
  invalidateCacheTags([CACHE_TAGS.POLLS]);
  const refreshed = await loadPollAggregated(body.id);
  return NextResponse.json({ ok: true, poll: refreshed });
}

export async function DELETE(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!hasTokenScope(session.account, "community:moderate")) {
    return NextResponse.json({ ok: false, error: "Token tidak memiliki izin menghapus jajak pendapat (community:moderate)." }, { status: 403 });
  }
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ ok: false, error: "ID wajib diisi." }, { status: 400 });
  const prisma = getPrisma();
  await prisma.poll.delete({ where: { id } }).catch(() => {});
  invalidateCacheTags([CACHE_TAGS.POLLS]);
  return NextResponse.json({ ok: true });
}
