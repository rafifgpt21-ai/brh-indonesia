import { NextResponse, type NextRequest } from "next/server";
import { getAccountSessions, getCurrentSession, revokeOtherSessions } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Tidak terautentikasi." }, { status: 401 });
  }
  if (session.authType === "api_token") {
    return NextResponse.json({ ok: false, error: "Manajemen sesi perangkat hanya tersedia melalui login web." }, { status: 403 });
  }

  const sessions = await getAccountSessions(session.account.id, session.sessionId);
  return NextResponse.json({ ok: true, sessions });
}

export async function DELETE(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Tidak terautentikasi." }, { status: 401 });
  }
  if (session.authType === "api_token") {
    return NextResponse.json({ ok: false, error: "Manajemen sesi perangkat hanya tersedia melalui login web." }, { status: 403 });
  }

  const allOthers = request.nextUrl.searchParams.get("allOthers") === "true";
  const targetId = request.nextUrl.searchParams.get("id");

  if (allOthers) {
    const count = await revokeOtherSessions(session.account.id, session.sessionId);
    const sessions = await getAccountSessions(session.account.id, session.sessionId);
    return NextResponse.json({ ok: true, revokedCount: count, sessions });
  }

  if (!targetId) {
    return NextResponse.json({ ok: false, error: "Parameter sesi tidak ditemukan." }, { status: 400 });
  }

  if (targetId === session.sessionId) {
    return NextResponse.json(
      { ok: false, error: "Gunakan tombol Keluar untuk mengakhiri sesi perangkat ini." },
      { status: 400 },
    );
  }

  const prisma = getPrisma();
  await prisma.editorSession.deleteMany({
    where: {
      id: targetId,
      accountId: session.account.id,
    },
  });

  const sessions = await getAccountSessions(session.account.id, session.sessionId);
  return NextResponse.json({ ok: true, sessions });
}
