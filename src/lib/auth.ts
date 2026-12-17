import "server-only";

import { cookies, headers } from "next/headers";
import { getPrisma, hasDatabaseConfig } from "./prisma";
import { generateSessionToken, sha256Hex } from "./password";
import { serializeAccount } from "./serializers";
import type { EditorAccount, SessionInfo } from "./news-types";

export const SESSION_COOKIE_NAME = "brhid_session";
export const EDITOR_HINT_COOKIE_NAME = "brhid_editor";
const DEFAULT_SESSION_DAYS = 14;
const REMEMBER_SESSION_DAYS = 30;
const RATE_LIMIT_MAX_ATTEMPTS = 8;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

export interface AuthenticatedSession {
  sessionId: string;
  account: EditorAccount;
}

export async function getClientMetadata(): Promise<{
  userAgent: string | null;
  ipAddress: string | null;
}> {
  const hdrs = await headers();
  const userAgent = hdrs.get("user-agent")?.slice(0, 320) ?? null;
  const forwarded = hdrs.get("x-forwarded-for");
  const realIp = hdrs.get("x-real-ip");
  const ipAddress = (forwarded ? forwarded.split(",")[0]?.trim() : realIp?.trim()) ?? null;
  return { userAgent, ipAddress };
}

export async function checkLoginRateLimit(
  identifier: string,
): Promise<{ allowed: boolean; waitMinutes?: number }> {
  if (!hasDatabaseConfig()) return { allowed: true };
  const prisma = getPrisma();
  const key = identifier.trim().toLowerCase();
  const now = new Date();

  const existing = await prisma.loginRateLimit.findUnique({
    where: { identifier: key },
  });

  if (!existing) return { allowed: true };

  if (existing.expiresAt <= now) {
    await prisma.loginRateLimit.delete({ where: { id: existing.id } }).catch(() => {});
    return { allowed: true };
  }

  if (existing.attempts >= RATE_LIMIT_MAX_ATTEMPTS) {
    const waitMinutes = Math.max(
      1,
      Math.ceil((existing.expiresAt.getTime() - now.getTime()) / 60000),
    );
    return { allowed: false, waitMinutes };
  }

  return { allowed: true };
}

export async function recordLoginFailure(identifier: string): Promise<void> {
  if (!hasDatabaseConfig()) return;
  const prisma = getPrisma();
  const key = identifier.trim().toLowerCase();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + RATE_LIMIT_WINDOW_MS);

  const existing = await prisma.loginRateLimit.findUnique({
    where: { identifier: key },
  });

  if (!existing || existing.expiresAt <= now) {
    await prisma.loginRateLimit.upsert({
      where: { identifier: key },
      create: { identifier: key, attempts: 1, expiresAt },
      update: { attempts: 1, expiresAt },
    });
    return;
  }

  await prisma.loginRateLimit.update({
    where: { id: existing.id },
    data: { attempts: { increment: 1 } },
  });
}

export async function clearLoginRateLimit(identifier: string): Promise<void> {
  if (!hasDatabaseConfig()) return;
  const prisma = getPrisma();
  const key = identifier.trim().toLowerCase();
  await prisma.loginRateLimit.deleteMany({ where: { identifier: key } }).catch(() => {});
}

export async function isSecureRequest(): Promise<boolean> {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  const hdrs = await headers();
  const proto = hdrs.get("x-forwarded-proto");
  if (proto) {
    return proto.split(",")[0]?.trim() === "https";
  }
  const host = hdrs.get("host") ?? "";
  if (
    host.startsWith("localhost") ||
    host.startsWith("127.0.0.1") ||
    /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    return false;
  }
  return process.env.NODE_ENV === "production";
}

export async function createSessionForAccount(
  accountId: string,
  options?: { remember?: boolean },
): Promise<{ sessionId: string; expiresAt: Date }> {
  const prisma = getPrisma();
  const token = generateSessionToken();
  const tokenHash = sha256Hex(token);
  const days = options?.remember ? REMEMBER_SESSION_DAYS : DEFAULT_SESSION_DAYS;
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const { userAgent, ipAddress } = await getClientMetadata();
  const secure = await isSecureRequest();

  const session = await prisma.editorSession.create({
    data: {
      tokenHash,
      accountId,
      userAgent,
      ipAddress,
      expiresAt,
      lastUsedAt: new Date(),
    },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  cookieStore.set(EDITOR_HINT_COOKIE_NAME, "1", {
    httpOnly: false,
    secure,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });

  return { sessionId: session.id, expiresAt };
}

export async function getCurrentSession(): Promise<AuthenticatedSession | null> {
  if (!hasDatabaseConfig()) return null;

  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken || rawToken.length < 16) return null;

  const tokenHash = sha256Hex(rawToken);
  const prisma = getPrisma();

  const session = await prisma.editorSession.findUnique({
    where: { tokenHash },
    include: {
      account: {
        include: {
          expertClearances: { select: { expertId: true } },
        },
      },
    },
  });

  if (!session) return null;

  const now = new Date();
  if (session.expiresAt <= now || !session.account.active) {
    await prisma.editorSession.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }

  // Lazily refresh lastUsedAt every 30 minutes to minimize Turso write usage
  if (now.getTime() - session.lastUsedAt.getTime() > 30 * 60 * 1000) {
    void prisma.editorSession
      .update({
        where: { id: session.id },
        data: { lastUsedAt: now },
      })
      .catch(() => {});
  }

  return {
    sessionId: session.id,
    account: serializeAccount(session.account),
  };
}

export async function destroyCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (rawToken && hasDatabaseConfig()) {
    const tokenHash = sha256Hex(rawToken);
    const prisma = getPrisma();
    await prisma.editorSession.deleteMany({ where: { tokenHash } }).catch(() => {});
  }

  const secure = await isSecureRequest();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
  cookieStore.set(EDITOR_HINT_COOKIE_NAME, "", {
    httpOnly: false,
    secure,
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
}

export async function getAccountSessions(
  accountId: string,
  currentSessionId: string,
): Promise<SessionInfo[]> {
  if (!hasDatabaseConfig()) return [];
  const prisma = getPrisma();
  const now = new Date();

  const rows = await prisma.editorSession.findMany({
    where: {
      accountId,
      expiresAt: { gt: now },
    },
    orderBy: { lastUsedAt: "desc" },
  });

  return rows.map((row) => ({
    id: row.id,
    userAgent: row.userAgent,
    ipAddress: row.ipAddress,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    isCurrent: row.id === currentSessionId,
  }));
}

export async function revokeOtherSessions(
  accountId: string,
  keepSessionId: string,
): Promise<number> {
  const prisma = getPrisma();
  const res = await prisma.editorSession.deleteMany({
    where: {
      accountId,
      id: { not: keepSessionId },
    },
  });
  return res.count;
}

export async function revokeAllUserSessions(accountId: string): Promise<number> {
  const prisma = getPrisma();
  const res = await prisma.editorSession.deleteMany({
    where: { accountId },
  });
  return res.count;
}
