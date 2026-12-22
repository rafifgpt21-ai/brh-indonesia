import { createClient } from "@libsql/client";

function normalizeTursoUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  return trimmed.startsWith("libsql://")
    ? `https://${trimmed.slice("libsql://".length)}`
    : trimmed;
}

// Keep in sync with `scripts/ensure-usage-indexes.mjs` and `prisma/schema.prisma`.
export const USAGE_INDEX_STATEMENTS = [
  `CREATE INDEX IF NOT EXISTS "Article_status_deletedAt_publishedAt_idx" ON "Article"("status", "deletedAt", "publishedAt")`,
  `CREATE INDEX IF NOT EXISTS "Article_status_deletedAt_views_idx" ON "Article"("status", "deletedAt", "views")`,
  `CREATE INDEX IF NOT EXISTS "Article_status_unpublishAt_idx" ON "Article"("status", "unpublishAt")`,
  `CREATE INDEX IF NOT EXISTS "Article_status_deletedAt_category_publishedAt_idx" ON "Article"("status", "deletedAt", "category", "publishedAt")`,
  `CREATE INDEX IF NOT EXISTS "Article_status_deletedAt_categoryId_publishedAt_idx" ON "Article"("status", "deletedAt", "categoryId", "publishedAt")`,
  `CREATE INDEX IF NOT EXISTS "ArticleComment_status_createdAt_idx" ON "ArticleComment"("status", "createdAt")`,
  `CREATE INDEX IF NOT EXISTS "ArticleAnalyticsDaily_dateKey_articleId_idx" ON "ArticleAnalyticsDaily"("dateKey", "articleId")`,
] as const;

export const API_TOKEN_SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS "ApiToken" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "preset" TEXT,
    "scopesJson" TEXT NOT NULL DEFAULT '[]',
    "isAgent" BOOLEAN NOT NULL DEFAULT true,
    "agentName" TEXT,
    "expiresAt" DATETIME,
    "lastUsedAt" DATETIME,
    "revokedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ApiToken_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "EditorAccount" ("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "ApiToken_tokenHash_key" ON "ApiToken"("tokenHash")`,
  `CREATE INDEX IF NOT EXISTS "ApiToken_accountId_revokedAt_idx" ON "ApiToken"("accountId", "revokedAt")`,
  `CREATE INDEX IF NOT EXISTS "ApiToken_expiresAt_idx" ON "ApiToken"("expiresAt")`,
] as const;

const STATE_SYMBOL = Symbol.for("brhid.usageIndexesState");
const TOKEN_TABLE_SYMBOL = Symbol.for("brhid.apiTokenTableState");

interface UsageIndexState {
  done: boolean;
  inFlight: Promise<boolean> | null;
}

type GlobalWithIndexState = typeof globalThis & {
  [STATE_SYMBOL]?: UsageIndexState;
  [TOKEN_TABLE_SYMBOL]?: UsageIndexState;
};

/**
 * Ensures the ApiToken table & indexes exist in Turso once per process startup
 * so newly deployed environments work without manual SQL intervention.
 */
export async function ensureApiTokenTableOnce(): Promise<boolean> {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
  if (!url || !authToken) return false;

  const g = globalThis as GlobalWithIndexState;
  const state = (g[TOKEN_TABLE_SYMBOL] ??= { done: false, inFlight: null });
  if (state.done) return true;
  if (state.inFlight) return state.inFlight;

  state.inFlight = (async () => {
    const client = createClient({ url: normalizeTursoUrl(url), authToken });
    try {
      await client.batch([...API_TOKEN_SCHEMA_STATEMENTS], "write");
      state.done = true;
      return true;
    } catch (err) {
      console.warn(
        "[brhid] Gagal memverifikasi tabel ApiToken:",
        err instanceof Error ? err.message : String(err),
      );
      return false;
    } finally {
      state.inFlight = null;
      client.close();
    }
  })();

  return state.inFlight;
}

/**
 * Ensures the 7 composite usage-optimization indexes exist in Turso once per
 * server process startup using a single idempotent libSQL batch.
 */
export async function ensureUsageIndexesOnce(): Promise<boolean> {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
  if (!url || !authToken) return false;

  const g = globalThis as GlobalWithIndexState;
  const state = (g[STATE_SYMBOL] ??= { done: false, inFlight: null });
  if (state.done) return true;
  if (state.inFlight) return state.inFlight;

  state.inFlight = (async () => {
    const client = createClient({ url: normalizeTursoUrl(url), authToken });
    try {
      await client.batch([...USAGE_INDEX_STATEMENTS, ...API_TOKEN_SCHEMA_STATEMENTS], "write");
      state.done = true;
      (g[TOKEN_TABLE_SYMBOL] ??= { done: false, inFlight: null }).done = true;
      console.info(`[brhid] ${USAGE_INDEX_STATEMENTS.length} indeks optimisasi Turso terverifikasi.`);
      return true;
    } catch (err) {
      console.warn(
        "[brhid] Gagal memverifikasi indeks Turso saat startup:",
        err instanceof Error ? err.message : String(err),
      );
      return false;
    } finally {
      state.inFlight = null;
      client.close();
    }
  })();

  return state.inFlight;
}
