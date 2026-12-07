import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getClientMetadata, getCurrentSession } from "@/lib/auth";
import { sha256Hex } from "@/lib/password";
import { getPermissions } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { serializePoll } from "@/lib/serializers";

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

export async function GET(request: NextRequest) {
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: true, polls: [], poll: null });
  const id = request.nextUrl.searchParams.get("id");
  const prisma = getPrisma();

  if (id) {
    const row = await prisma.poll.findUnique({
      where: { id },
      include: { votes: { select: { optionId: true, voterHash: true } } },
    });
    if (!row) return NextResponse.json({ ok: false, error: "Polling tidak ditemukan." }, { status: 404 });
    const { ipAddress, userAgent } = await getClientMetadata();
    const voterHash = sha256Hex(`${row.id}|${ipAddress ?? "anon"}|${(userAgent ?? "").slice(0, 60)}`);
    const userVote = row.votes.find((v) => v.voterHash === voterHash)?.optionId ?? null;
    return NextResponse.json({ ok: true, poll: serializePoll(row, userVote) });
  }

  const rows = await prisma.poll.findMany({
    include: { votes: { select: { optionId: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return NextResponse.json({ ok: true, polls: rows.map((r) => serializePoll(r)) });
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
    const refreshed = await prisma.poll.findUnique({
      where: { id: poll.id },
      include: { votes: { select: { optionId: true } } },
    });
    return NextResponse.json({
      ok: true,
      poll: refreshed ? serializePoll(refreshed, parsed.data.optionId) : null,
    });
  }

  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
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
    include: { votes: { select: { optionId: true } } },
  });

  return NextResponse.json({ ok: true, poll: serializePoll(created) }, { status: 201 });
}

export async function PATCH(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  const perms = getPermissions(session.account);
  if (!perms.canModerateCommunity && !perms.canEditAnyArticle) {
    return NextResponse.json({ ok: false, error: "Tidak memiliki izin." }, { status: 403 });
  }
  const body = (await request.json().catch(() => ({}))) as { id?: string; active?: boolean };
  if (!body.id) return NextResponse.json({ ok: false, error: "ID wajib diisi." }, { status: 400 });
  const prisma = getPrisma();
  const updated = await prisma.poll.update({
    where: { id: body.id },
    data: { active: body.active },
    include: { votes: { select: { optionId: true } } },
  });
  return NextResponse.json({ ok: true, poll: serializePoll(updated) });
}

export async function DELETE(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ ok: false, error: "ID wajib diisi." }, { status: 400 });
  const prisma = getPrisma();
  await prisma.poll.delete({ where: { id } }).catch(() => {});
  return NextResponse.json({ ok: true });
}
