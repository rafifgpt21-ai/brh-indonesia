import "server-only";

import { cookies } from "next/headers";
import { getPrisma, hasDatabaseConfig } from "./prisma";
import { generateSessionToken, sha256Hex } from "./password";
import { isSecureRequest } from "./auth";
import type { ReaderAccountItem } from "./news-types";

export const READER_SESSION_COOKIE = "brhid_reader_session";
export const READER_HINT_COOKIE = "brhid_reader";
const READER_SESSION_DAYS = 30;

export async function createReaderSession(readerId: string): Promise<void> {
  const prisma = getPrisma();
  const token = generateSessionToken();
  const tokenHash = sha256Hex(token);
  const expiresAt = new Date(Date.now() + READER_SESSION_DAYS * 24 * 60 * 60 * 1000);
  const secure = await isSecureRequest();

  await prisma.readerSession.create({
    data: { tokenHash, readerId, expiresAt },
  });

  const cookieStore = await cookies();
  cookieStore.set(READER_SESSION_COOKIE, token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  cookieStore.set(READER_HINT_COOKIE, "1", {
    httpOnly: false,
    secure,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function getCurrentReader(): Promise<ReaderAccountItem | null> {
  if (!hasDatabaseConfig()) return null;
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(READER_SESSION_COOKIE)?.value;
  if (!rawToken || rawToken.length < 16) return null;

  try {
    const prisma = getPrisma();
    const session = await prisma.readerSession.findUnique({
      where: { tokenHash: sha256Hex(rawToken) },
      include: { reader: true },
    });
    if (!session || session.expiresAt <= new Date()) {
      if (session) {
        await prisma.readerSession.delete({ where: { id: session.id } }).catch(() => {});
      }
      return null;
    }

    let preferences: ReaderAccountItem["preferences"] = {};
    try {
      const parsed = JSON.parse(session.reader.preferencesJson || "{}");
      if (parsed && typeof parsed === "object") preferences = parsed;
    } catch {}

    return {
      id: session.reader.id,
      email: session.reader.email,
      name: session.reader.name,
      avatarUrl: session.reader.avatarUrl,
      isSupporter: session.reader.isSupporter,
      supporterUntil: session.reader.supporterUntil
        ? session.reader.supporterUntil.toISOString()
        : null,
      preferences,
    };
  } catch {
    return null;
  }
}

export async function destroyReaderSession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(READER_SESSION_COOKIE)?.value;
  if (rawToken && hasDatabaseConfig()) {
    const prisma = getPrisma();
    await prisma.readerSession
      .deleteMany({ where: { tokenHash: sha256Hex(rawToken) } })
      .catch(() => {});
  }
  const secure = await isSecureRequest();
  cookieStore.set(READER_SESSION_COOKIE, "", {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
  cookieStore.set(READER_HINT_COOKIE, "", {
    httpOnly: false,
    secure,
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
}
