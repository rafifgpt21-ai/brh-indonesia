import type { Command } from "commander";
import { z } from "zod";
import { registerDescriptor } from "../registry.js";
import { runAction } from "../runtime.js";

export function registerAuditAndFeedCommands(program: Command): void {
  const audit = program.command("audit").description("Telusuri jejak audit redaksi");

  registerDescriptor({
    name: "audit.list",
    cliPath: "audit list",
    description: "Telusuri jejak audit permanen Ruang Redaksi (termasuk penanda via: cli/web).",
    category: "audit",
    risk: "read",
    minSafetyMode: "safe",
    requiredScopes: ["audit:read"],
    inputSchema: z.object({
      entityType: z.string().optional(),
      limit: z.number().int().min(1).max(250).optional(),
    }),
    execute: async (input, client) =>
      client.request("/api/audit", {
        query: {
          entityType: (input.entityType as string | undefined) ?? "ALL",
          limit: (input.limit as number | undefined) ?? 50,
        },
      }),
  });

  audit
    .command("list")
    .option("--entity-type <type>", "ALL | Article | Category | HomepageLayout | SiteSetting | EditorAccount | ApiToken | AdCampaign", "ALL")
    .option("--limit <n>", "Maksimal 250 (default: 50)", "50")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "audit.list", async (ctx) =>
        ctx.client.request("/api/audit", {
          query: {
            entityType: opts.entityType,
            limit: Math.min(250, Math.max(1, Number(opts.limit) || 50)),
          },
        }),
      );
    });

  const feed = program.command("feed").description("Umpan publik portal BRH Indonesia");
  feed
    .command("list")
    .option("--page <n>", "Halaman", "1")
    .option("--limit <n>", "Jumlah 1-30 (default: 12)", "12")
    .option("--rubrik <slug>", "Filter rubrik")
    .option("--topik <slug>", "Filter topik")
    .option("--q <query>", "Kata kunci")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "feed.list", async (ctx) =>
        ctx.client.request("/api/public/feed", {
          skipAuth: true,
          query: {
            page: Number(opts.page) || 1,
            limit: Math.min(30, Math.max(1, Number(opts.limit) || 12)),
            rubrik: opts.rubrik,
            topik: opts.topik,
            q: opts.q,
          },
        }),
      );
    });
}
