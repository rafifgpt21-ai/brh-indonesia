import crypto from "node:crypto";

const TOKEN_SYMBOL = Symbol.for("brhid.internalCronToken");
export const INTERNAL_CRON_HEADER = "x-internal-cron-token";

type GlobalWithCronToken = typeof globalThis & {
  [TOKEN_SYMBOL]?: string;
};

/**
 * Returns a per-process ephemeral secret shared between `instrumentation.ts`
 * and internal Route Handlers so the in-app VPS scheduler can trigger
 * `/api/cron/publish-tick` inside a real Next.js request context (required for
 * `revalidateTag` / `revalidatePath`) without requiring manual `CRON_SECRET` setup.
 */
export function getInternalCronToken(): string {
  const g = globalThis as GlobalWithCronToken;
  if (!g[TOKEN_SYMBOL]) {
    g[TOKEN_SYMBOL] = crypto.randomBytes(32).toString("hex");
  }
  return g[TOKEN_SYMBOL];
}

export function isValidInternalCronToken(candidate: string | null): boolean {
  if (!candidate) return false;
  const g = globalThis as GlobalWithCronToken;
  const expected = g[TOKEN_SYMBOL];
  if (!expected || candidate.length !== expected.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(candidate, "utf8"), Buffer.from(expected, "utf8"));
  } catch {
    return false;
  }
}
