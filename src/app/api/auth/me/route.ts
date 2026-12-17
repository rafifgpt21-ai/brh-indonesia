import { NextResponse, type NextRequest } from "next/server";
import { getAccountSessions, getCurrentSession } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json(
      { authenticated: false, account: null, sessions: [] },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const includeSessions = request.nextUrl.searchParams.get("sessions") === "1";
  const sessions = includeSessions
    ? await getAccountSessions(session.account.id, session.sessionId)
    : [];

  return NextResponse.json(
    {
      authenticated: true,
      account: session.account,
      sessions,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
