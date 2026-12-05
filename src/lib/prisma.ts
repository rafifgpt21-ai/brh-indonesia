import "server-only";

import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as typeof globalThis & {
  brhidPrisma?: PrismaClient;
};

export function getPrisma() {
  if (globalForPrisma.brhidPrisma) return globalForPrisma.brhidPrisma;

  const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: authToken } = process.env;

  if (!url || !authToken) {
    throw new Error("Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN to use Prisma.");
  }

  const adapter = new PrismaLibSql({ url, authToken });
  const client = new PrismaClient({ adapter });
  globalForPrisma.brhidPrisma = client;
  return client;
}
