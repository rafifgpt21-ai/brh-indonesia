import "server-only";

import dns from "node:dns";
import net from "node:net";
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
};

export function hasDatabaseConfig(): boolean {
  return Boolean(process.env.TURSO_DATABASE_URL && process.env.TURSO_AUTH_TOKEN);
}

export function getPrisma() {
  // Turbopack can reload the generated client while preserving globalThis.
  const cached = globalForPrisma.brhidPrisma;
  if (cached?.clientClass === PrismaClient) return cached.client;

  const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: authToken } = process.env;

  if (!url || !authToken) {
    throw new Error("Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN to use Prisma.");
  }

  const adapter = new PrismaLibSql({ url, authToken });
  const client = new PrismaClient({ adapter });
  globalForPrisma.brhidPrisma = { clientClass: PrismaClient, client };
  return client;
}
