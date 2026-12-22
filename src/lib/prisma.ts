import "server-only";

import dns from "node:dns";
import net from "node:net";
import { createClient, type Client as LibsqlClient } from "@libsql/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "@/generated/prisma/client";

try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Ignore in runtimes where DNS ordering cannot be configured
}

try {
  if (typeof net.setDefaultAutoSelectFamily === "function") {
    net.setDefaultAutoSelectFamily(false);
  }
} catch {
  // Ignore in runtimes where autoSelectFamily cannot be configured
}

const globalForPrisma = globalThis as typeof globalThis & {
  brhidPrisma?: {
    clientClass: typeof PrismaClient;
    client: PrismaClient;
  };
  brhidLibsql?: {
    url: string;
    client: LibsqlClient;
  };
};

/**
 * Prefer Turso HTTP pipeline (`https://`) over WebSocket (`libsql://`).
 * In serverless & cross-region environments, `libsql://` pays a ~1s+ WebSocket
 * handshake/warmup penalty on cold starts and bursts, whereas `https://`
 * delivers ~120ms cold queries and full concurrency for `batch()` pipelines.
 */
export function normalizeTursoUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith("libsql://")) {
    return `https://${trimmed.slice("libsql://".length)}`;
  }
  return trimmed;
}

export function hasDatabaseConfig(): boolean {
  return Boolean(process.env.TURSO_DATABASE_URL && process.env.TURSO_AUTH_TOKEN);
}

/**
 * Shared singleton libSQL HTTP client for high-throughput, Mutex-free batch reads
 * and FTS/analytics pipelines.
 */
export function getLibsqlClient(): LibsqlClient | null {
  const rawUrl = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;
  if (!rawUrl || !authToken) return null;

  const url = normalizeTursoUrl(rawUrl);
  const cached = globalForPrisma.brhidLibsql;
  if (cached && cached.url === url) return cached.client;

  const client = createClient({ url, authToken });
  globalForPrisma.brhidLibsql = { url, client };
  return client;
}

export function getPrisma() {
  // Turbopack can reload the generated client while preserving globalThis.
  const cached = globalForPrisma.brhidPrisma;
  if (cached?.clientClass === PrismaClient) return cached.client;

  const { TURSO_DATABASE_URL: rawUrl, TURSO_AUTH_TOKEN: authToken } = process.env;

  if (!rawUrl || !authToken) {
    throw new Error("Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN to use Prisma.");
  }

  const url = normalizeTursoUrl(rawUrl);
  const adapter = new PrismaLibSql({ url, authToken });
  const client = new PrismaClient({ adapter });
  globalForPrisma.brhidPrisma = { clientClass: PrismaClient, client };
  return client;
}
