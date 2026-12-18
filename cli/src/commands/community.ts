import type { Command } from "commander";
import { z } from "zod";
import { parseBoolFlag, parseCsv } from "../io.js";
import { registerDescriptor } from "../registry.js";
import { assertSafety } from "../safety.js";
import { runAction } from "../runtime.js";

export function registerCommunityCommands(program: Command): void {
  // comment
  const comment = program.command("comment").description("Moderasi komentar pembaca");

  registerDescriptor({
    name: "comment.list",
    cliPath: "comment list",
    description: "Lihat komentar pembaca untuk moderasi (filter opsional --status).",
    category: "community",
    risk: "read",
    minSafetyMode: "safe",
    requiredScopes: ["community:moderate"],
    inputSchema: z.object({
      status: z.enum(["PENDING", "APPROVED", "HIDDEN", "SPAM"]).optional(),
      limit: z.number().int().min(1).max(200).optional(),
    }),
    execute: async (input, client) => {
      const res = await client.request<{ comments?: Array<Record<string, unknown>> }>("/api/comments", {
        query: { scope: "studio" },
      });
      let items = res.comments ?? [];
      if (input.status) items = items.filter((c) => c.status === input.status);
      if (input.limit) items = items.slice(0, Number(input.limit));
      return { ok: true, comments: items };
    },
  });

  comment
    .command("list")
    .option("--status <status>", "Filter: PENDING | APPROVED | HIDDEN | SPAM")
    .option("--limit <n>", "Batasi jumlah hasil")
    .option("--article-id <id>", "Filter komentar publik pada artikel tertentu")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "comment.list", async (ctx) => {
        const res = await ctx.client.request<{ comments?: Array<Record<string, unknown>> }>(
          "/api/comments",
          { query: { scope: "studio", articleId: opts.articleId } },
        );
        let items = res.comments ?? [];
        if (opts.status) items = items.filter((c) => c.status === opts.status);
        if (opts.limit) items = items.slice(0, Math.max(1, Number(opts.limit)));
        return { ok: true, comments: items };
      });
    });

  registerDescriptor({
    name: "comment.moderate",
    cliPath: "comment moderate <id>",
    description: "Ubah status komentar menjadi APPROVED, HIDDEN, SPAM, atau PENDING.",
    category: "community",
    risk: "medium",
    minSafetyMode: "editorial",
    requiredScopes: ["community:moderate"],
    inputSchema: z.object({
      id: z.string().min(1),
      status: z.enum(["PENDING", "APPROVED", "HIDDEN", "SPAM"]),
    }),
    execute: async (input, client, ctx) => {
      assertSafety({
        currentMode: client.config.safetyMode,
        minMode: "editorial",
        actionLabel: `comment moderate ${input.id}`,
        dryRun: ctx.dryRun,
      });
      if (ctx.dryRun) return { dryRun: true, ...input };
      return client.request("/api/comments", { method: "PATCH", body: input });
    },
  });

  comment
    .command("moderate <id>")
    .requiredOption("--status <status>", "PENDING | APPROVED | HIDDEN | SPAM")
    .action(async (id: string, opts, cmd: Command) => {
      await runAction(cmd, "comment.moderate", async (ctx) => {
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "editorial",
          actionLabel: `comment moderate ${id}`,
          dryRun: ctx.dryRun,
        });
        if (ctx.dryRun) return { dryRun: true, id, status: opts.status };
        return ctx.client.request("/api/comments", {
          method: "PATCH",
          body: { id, status: opts.status },
        });
      });
    });

  comment.command("delete <id>").action(async (id: string, _opts, cmd: Command) => {
    await runAction(cmd, "comment.delete", async (ctx) => {
      assertSafety({
        currentMode: ctx.config.safetyMode,
        minMode: "editorial",
        actionLabel: `comment delete ${id}`,
        requiresConfirm: "confirm",
        confirmFlag: ctx.confirm,
        dryRun: ctx.dryRun,
      });
      if (ctx.dryRun) return { dryRun: true, id };
      return ctx.client.request("/api/comments", { method: "DELETE", query: { id } });
    });
  });

  // submission
  const sub = program.command("submission").description("Kelola aduan warga, hak jawab, & rilis pers");

  registerDescriptor({
    name: "submission.list",
    cliPath: "submission list",
    description: "Lihat daftar aduan warga, hak jawab, koreksi, & kontak iklan.",
    category: "community",
    risk: "read",
    minSafetyMode: "safe",
    requiredScopes: ["community:moderate"],
    inputSchema: z.object({
      type: z.enum(["ALL", "RIGHT_OF_REPLY", "CORRECTION", "TIP_LINE", "ADVERTISING", "GENERAL"]).optional(),
      status: z.enum(["NEW", "IN_REVIEW", "RESOLVED", "ARCHIVED"]).optional(),
      limit: z.number().int().min(1).max(200).optional(),
    }),
    execute: async (input, client) => {
      const res = await client.request<{ submissions?: Array<Record<string, unknown>> }>("/api/submissions", {
        query: { type: (input.type as string | undefined) ?? "ALL" },
      });
      let items = res.submissions ?? [];
      if (input.status) items = items.filter((s) => s.status === input.status);
      if (input.limit) items = items.slice(0, Number(input.limit));
      return { ok: true, submissions: items };
    },
  });

  sub
    .command("list")
    .option("--type <type>", "ALL | RIGHT_OF_REPLY | CORRECTION | TIP_LINE | ADVERTISING | GENERAL", "ALL")
    .option("--status <status>", "NEW | IN_REVIEW | RESOLVED | ARCHIVED")
    .option("--limit <n>", "Batasi jumlah hasil")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "submission.list", async (ctx) => {
        const res = await ctx.client.request<{ submissions?: Array<Record<string, unknown>> }>(
          "/api/submissions",
          { query: { type: opts.type } },
        );
        let items = res.submissions ?? [];
        if (opts.status) items = items.filter((s) => s.status === opts.status);
        if (opts.limit) items = items.slice(0, Math.max(1, Number(opts.limit)));
        return { ok: true, submissions: items };
      });
    });

  sub
    .command("update <id>")
    .option("--status <status>", "NEW | IN_REVIEW | RESOLVED | ARCHIVED")
    .option("--assigned-to <id>", "ID editor penanggung jawab")
    .option("--note <text>", "Catatan penyelesaian")
    .action(async (id: string, opts, cmd: Command) => {
      await runAction(cmd, "submission.update", async (ctx) => {
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "editorial",
          actionLabel: `submission update ${id}`,
          dryRun: ctx.dryRun,
        });
        const body: Record<string, unknown> = { id };
        if (opts.status !== undefined) body.status = opts.status;
        if (opts.assignedTo !== undefined) body.assignedToId = opts.assignedTo || null;
        if (opts.note !== undefined) body.resolutionNote = opts.note;
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/submissions", { method: "PATCH", body });
      });
    });

  // poll
  const poll = program.command("poll").description("Kelola jajak pendapat pembaca");
  poll
    .command("list")
    .option("--id <id>", "Ambil satu polling berdasarkan ID")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "poll.list", async (ctx) =>
        ctx.client.request("/api/polls", { query: opts.id ? { id: opts.id } : undefined }),
      );
    });
  poll
    .command("create")
    .requiredOption("--question <text>", "Pertanyaan jajak pendapat")
    .requiredOption("--options <csv>", "2-6 pilihan jawaban dipisah koma")
    .option("--closes-at <iso>", "Waktu penutupan ISO-8601")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "poll.create", async (ctx) => {
        const body = {
          action: "create",
          question: opts.question,
          options: parseCsv(opts.options) ?? [],
          ...(opts.closesAt ? { closesAt: opts.closesAt } : {}),
        };
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/polls", { method: "POST", body });
      });
    });
  poll
    .command("update <id>")
    .requiredOption("--active <bool>", "true | false")
    .action(async (id: string, opts, cmd: Command) => {
      await runAction(cmd, "poll.update", async (ctx) => {
        const active = parseBoolFlag(opts.active);
        if (ctx.dryRun) return { dryRun: true, id, active };
        return ctx.client.request("/api/polls", { method: "PATCH", body: { id, active } });
      });
    });
  poll.command("delete <id>").action(async (id: string, _opts, cmd: Command) => {
    await runAction(cmd, "poll.delete", async (ctx) => {
      assertSafety({
        currentMode: ctx.config.safetyMode,
        minMode: "editorial",
        actionLabel: `poll delete ${id}`,
        requiresConfirm: "confirm",
        confirmFlag: ctx.confirm,
        dryRun: ctx.dryRun,
      });
      if (ctx.dryRun) return { dryRun: true, id };
      return ctx.client.request("/api/polls", { method: "DELETE", query: { id } });
    });
  });
}
