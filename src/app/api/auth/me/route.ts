import { NextResponse, type NextRequest } from "next/server";
import { getAccountSessions, getCurrentSession } from "@/lib/auth";
import { getAllowedCategories, getPermissions } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { resolveDefaultSafetyMode } from "@/lib/token-scopes";

export async function GET(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json(
      { authenticated: false, account: null, sessions: [] },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const includeSessions =
    request.nextUrl.searchParams.get("sessions") === "1" && session.authType === "session";
  const sessions = includeSessions
    ? await getAccountSessions(session.account.id, session.sessionId)
    : [];

  let activeCategoryNames: string[] | undefined;
  if (hasDatabaseConfig()) {
    try {
      const prisma = getPrisma();
      const cats = await prisma.category.findMany({
        where: { active: true },
        select: { name: true },
        orderBy: { sortOrder: "asc" },
      });
      if (cats.length > 0) activeCategoryNames = cats.map((c) => c.name);
    } catch {
      // Fall back to default NEWS_CATEGORIES
    }
  }

  const effectivePermissions = getPermissions(session.account);
  const allowedCategories = getAllowedCategories(session.account, activeCategoryNames);
  const { tokenScopes: _omitted, ...publicAccount } = session.account;
  void _omitted;

  return NextResponse.json(
    {
      authenticated: true,
      authType: session.authType,
      account: publicAccount,
      effectivePermissions,
      tokenScopes: session.authType === "api_token" ? (session.tokenScopes ?? []) : null,
      tokenInfo:
        session.authType === "api_token"
          ? {
              id: session.tokenId,
              name: session.tokenName,
              prefix: session.tokenPrefix,
              preset: session.tokenPreset ?? null,
              agentName: session.agentName ?? null,
              recommendedSafetyMode: resolveDefaultSafetyMode(
                session.tokenPreset,
                session.tokenScopes,
              ),
            }
          : null,
      allowedCategories,
      clearedExpertIds: session.account.clearedExpertIds ?? [],
      sessions,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
