import { createClient } from "@libsql/client";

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

const STATE_SYMBOL = Symbol.for("brhid.usageIndexesState");

interface UsageIndexState {
  done: boolean;
  inFlight: Promise<boolean> | null;
}

type GlobalWithIndexState = typeof globalThis & {
  [STATE_SYMBOL]?: UsageIndexState;
};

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
    const client = createClient({ url, authToken });
    try {
      await client.batch([...USAGE_INDEX_STATEMENTS], "write");
      state.done = true;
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
