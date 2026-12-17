import { getInternalCronToken, INTERNAL_CRON_HEADER } from "./internal-cron";
import { ensureUsageIndexesOnce } from "./usage-indexes";

const SCHEDULER_SYMBOL = Symbol.for("brhid.serverSchedulerStarted");
const DEFAULT_INTERVAL_MINUTES = 15;
const STARTUP_DELAY_MS = 60_000;
const HOUSEKEEPING_INTERVAL_MS = 6 * 60 * 60 * 1000;
const TICK_TIMEOUT_MS = 30_000;

type GlobalWithScheduler = typeof globalThis & {
  [SCHEDULER_SYMBOL]?: boolean;
};

function readArgValue(names: string[]): string | null {
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? "";
    for (const name of names) {
      if (arg === name && argv[i + 1]) {
        return argv[i + 1]!.trim();
      }
      if (arg.startsWith(`${name}=`)) {
        return arg.slice(name.length + 1).trim();
      }
    }
  }
  return null;
}

function resolveLoopbackOrigins(): string[] {
  const explicit = process.env.INTERNAL_APP_URL?.trim().replace(/\/+$/, "");
  if (explicit && /^https?:\/\//i.test(explicit)) {
    return [explicit];
  }

  const rawPort = process.env.PORT?.trim() || readArgValue(["-p", "--port"]) || "3000";
  const parsedPort = Number(rawPort);
  const port = Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : 3000;

  const cliHost = readArgValue(["-H", "--hostname"]);
  const origins: string[] = [];
  if (cliHost && cliHost !== "0.0.0.0" && cliHost !== "::" && cliHost !== "*") {
    const formatted = cliHost.includes(":") && !cliHost.startsWith("[") ? `[${cliHost}]` : cliHost;
    origins.push(`http://${formatted}:${port}`);
  }
  origins.push(`http://127.0.0.1:${port}`);
  origins.push(`http://localhost:${port}`);
  return Array.from(new Set(origins));
}

function resolveIntervalMinutes(): number {
  const raw = Number(process.env.IN_APP_CRON_INTERVAL_MINUTES);
  if (Number.isFinite(raw) && raw >= 1 && raw <= 1440) {
    return Math.round(raw);
  }
  return DEFAULT_INTERVAL_MINUTES;
}

function shouldRunScheduler(): boolean {
  if (process.env.NEXT_RUNTIME !== "nodejs") return false;
  if (process.env.NEXT_PHASE === "phase-production-build") return false;
  if (process.env.ENABLE_IN_APP_CRON === "false") return false;
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) return false;
  if (process.env.NODE_ENV !== "production" && process.env.ENABLE_IN_APP_CRON !== "true") {
    return false;
  }
  return true;
}

interface PublishTickResponse {
  ok?: boolean;
  publishedScheduled?: number;
  archivedExpired?: number;
  deactivatedAds?: number;
  purgedTrash?: number;
  purgedExpiredSessions?: number;
  purgedRateLimits?: number;
  purgedAuditLogs?: number;
}

export function startServerScheduler(): void {
  if (!shouldRunScheduler()) return;

  const g = globalThis as GlobalWithScheduler;
  if (g[SCHEDULER_SYMBOL]) return;
  g[SCHEDULER_SYMBOL] = true;

  // Ensure composite Turso indexes exist in the background without blocking server boot.
  void ensureUsageIndexesOnce();

  if (!process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN) {
    return;
  }

  const intervalMinutes = resolveIntervalMinutes();
  const intervalMs = intervalMinutes * 60 * 1000;
  const token = getInternalCronToken();
  const origins = resolveLoopbackOrigins();

  let running = false;
  let lastHousekeepingAt = 0;
  let consecutiveFailures = 0;

  const runTick = async () => {
    if (running) return;
    running = true;

    const nowMs = Date.now();
    const includeHousekeeping =
      lastHousekeepingAt === 0 || nowMs - lastHousekeepingAt >= HOUSEKEEPING_INTERVAL_MS;
    const query = includeHousekeeping ? "" : "?housekeeping=0";

    let lastError: string | null = null;
    try {
      for (const origin of origins) {
        try {
          const res = await fetch(`${origin}/api/cron/publish-tick${query}`, {
            method: "POST",
            headers: {
              [INTERNAL_CRON_HEADER]: token,
            },
            cache: "no-store",
            signal: AbortSignal.timeout(TICK_TIMEOUT_MS),
          });

          if (!res.ok) {
            lastError = `HTTP ${res.status} dari ${origin}`;
            break;
          }

          if (includeHousekeeping) {
            lastHousekeepingAt = nowMs;
          }
          consecutiveFailures = 0;

          const data = (await res.json().catch(() => null)) as PublishTickResponse | null;
          if (
            data &&
            ((data.publishedScheduled ?? 0) > 0 ||
              (data.archivedExpired ?? 0) > 0 ||
              (data.deactivatedAds ?? 0) > 0)
          ) {
            console.info(
              `[brhid] Publish-tick: terbit=${data.publishedScheduled ?? 0}, arsip=${data.archivedExpired ?? 0}, iklanNonaktif=${data.deactivatedAds ?? 0}.`,
            );
          }
          return;
        } catch (err) {
          lastError = `${origin}: ${err instanceof Error ? err.message : String(err)}`;
        }
      }

      consecutiveFailures += 1;
      if (consecutiveFailures <= 3 || consecutiveFailures % 12 === 0) {
        console.warn(
          `[brhid] In-app scheduler gagal menghubungi /api/cron/publish-tick (${lastError ?? "unknown"}). Jika memakai port/host khusus, set INTERNAL_APP_URL.`,
        );
      }
    } finally {
      running = false;
    }
  };

  console.info(`[brhid] In-app scheduler aktif (interval ${intervalMinutes} menit).`);

  const warmup = setTimeout(() => {
    void runTick();
    const timer = setInterval(() => {
      void runTick();
    }, intervalMs);
    timer.unref?.();
  }, STARTUP_DELAY_MS);
  warmup.unref?.();
}
