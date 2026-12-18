import type { Command } from "commander";
import { z } from "zod";
import { registerDescriptor } from "../registry.js";
import { assertSafety } from "../safety.js";
import { runAction } from "../runtime.js";

export function registerAnalyticsCommands(program: Command): void {
  const an = program.command("analytics").description("Laporan analitik pembaca & uji judul A/B");

  registerDescriptor({
    name: "analytics.report",
    cliPath: "analytics report",
    description: "Ringkasan tayangan, completion rate, sumber trafik, & tren harian (7-90 hari).",
    category: "analytics",
    risk: "read",
    minSafetyMode: "safe",
    requiredScopes: ["analytics:read"],
    inputSchema: z.object({
      days: z.number().int().min(7).max(90).optional(),
    }),
    execute: async (input, client) =>
      client.request("/api/analytics", { query: { days: (input.days as number | undefined) ?? 30 } }),
  });

  an.command("report")
    .description("Tarik laporan performa pembaca")
    .option("--days <n>", "Rentang hari 7-90 (default: 30)", "30")
    .option("--csv", "Unduh dalam format CSV mentah")
    .action(async (opts, cmd: Command) => {
      const days = Math.min(90, Math.max(7, Number(opts.days) || 30));
      await runAction(
        cmd,
        "analytics.report",
        async (ctx) => {
          if (opts.csv) {
            return ctx.client.request<string>("/api/analytics", {
              query: { days, format: "csv" },
              rawResponse: true,
            });
          }
          return ctx.client.request("/api/analytics", { query: { days } });
        },
        opts.csv ? { formatOverride: "raw" } : undefined,
      );
    });

  an.command("experiment-resolve <experimentId>")
    .description("Tetapkan judul pemenang uji A/B (A atau B)")
    .requiredOption("--winner <variant>", "A | B")
    .action(async (experimentId: string, opts, cmd: Command) => {
      await runAction(cmd, "analytics.experiment-resolve", async (ctx) => {
        const winner = String(opts.winner).toUpperCase() === "B" ? "B" : "A";
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "editorial",
          actionLabel: `analytics experiment-resolve ${experimentId}`,
          requiresConfirm: "confirm",
          confirmFlag: ctx.confirm,
          dryRun: ctx.dryRun,
        });
        if (ctx.dryRun) return { dryRun: true, experimentId, winner };
        return ctx.client.request("/api/analytics", {
          method: "PATCH",
          body: { experimentId, winner },
        });
      });
    });
}
