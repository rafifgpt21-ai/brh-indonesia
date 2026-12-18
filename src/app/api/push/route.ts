import { NextResponse } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getClientMetadata, getCurrentSession } from "@/lib/auth";
import { getPermissions, hasTokenScope } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";

const subscribeSchema = z.object({
  action: z.literal("subscribe"),
  endpoint: z.string().url(),
  p256dh: z.string().default(""),
  auth: z.string().default(""),
  topics: z.array(z.string()).default(["breaking"]),
});

const broadcastSchema = z.object({
  action: z.literal("broadcast"),
  title: z.string().trim().min(4, "Judul notifikasi minimal 4 karakter.").max(100),
  body: z.string().trim().min(6, "Isi notifikasi minimal 6 karakter.").max(220),
  url: z.string().trim().default("/"),
  topic: z.string().trim().default("breaking"),
});

export async function GET() {
  const session = await getCurrentSession();
  if (!session || !getPermissions(session.account).canDistribute || !hasTokenScope(session.account, "push:send")) {
    return NextResponse.json({ ok: false, error: "Tidak memiliki izin." }, { status: 403 });
  }
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: true, subscriberCount: 0, broadcasts: [], sentToday: 0 });
  const prisma = getPrisma();
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [subscriberCount, broadcasts, sentToday] = await Promise.all([
    prisma.pushSubscription.count({ where: { active: true } }),
    prisma.pushBroadcast.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { sentBy: { select: { name: true } } },
    }),
    prisma.pushBroadcast.count({ where: { createdAt: { gte: startOfDay } } }),
  ]);

  return NextResponse.json({
    ok: true,
    subscriberCount,
    sentToday,
    broadcasts: broadcasts.map((b) => ({
      id: b.id,
      title: b.title,
      body: b.body,
      url: b.url,
      topic: b.topic,
      sentCount: b.sentCount,
      sentByName: b.sentBy?.name ?? null,
      createdAt: b.createdAt.toISOString(),
    })),
  });
}

export async function POST(request: Request) {
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: false, error: "Layanan belum tersedia." }, { status: 503 });
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }

  const prisma = getPrisma();

  if (body.action === "subscribe") {
    const parsed = subscribeSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ ok: false, error: "Data langganan push tidak valid." }, { status: 400 });
    await prisma.pushSubscription.upsert({
      where: { endpoint: parsed.data.endpoint },
      create: {
        endpoint: parsed.data.endpoint,
        p256dh: parsed.data.p256dh,
        auth: parsed.data.auth,
        topicsJson: JSON.stringify(parsed.data.topics),
        active: true,
      },
      update: {
        topicsJson: JSON.stringify(parsed.data.topics),
        active: true,
      },
    });
    return NextResponse.json({ ok: true });
  }

  const session = await getCurrentSession();
  if (!session || !getPermissions(session.account).canDistribute || !hasTokenScope(session.account, "push:send")) {
    return NextResponse.json({ ok: false, error: "Anda tidak memiliki izin mengirim notifikasi kilas." }, { status: 403 });
  }
  const parsed = broadcastSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Data notifikasi tidak valid." }, { status: 400 });
  }

  const activeCount = await prisma.pushSubscription.count({ where: { active: true } });
  const created = await prisma.pushBroadcast.create({
    data: {
      title: parsed.data.title,
      body: parsed.data.body,
      url: parsed.data.url || "/",
      topic: parsed.data.topic,
      sentCount: activeCount,
      sentById: session.account.id,
    },
  });

  const { ipAddress } = await getClientMetadata();
  await recordAuditLog({
    actorId: session.account.id,
    actorName: session.account.name,
    action: "SEND_PUSH_BROADCAST",
    entityType: "PushBroadcast",
    entityId: created.id,
    summary: `Mengirim notifikasi kilas "${created.title}" ke ${activeCount} perangkat`,
    ipAddress,
  });

  return NextResponse.json({ ok: true, broadcast: created }, { status: 201 });
}
