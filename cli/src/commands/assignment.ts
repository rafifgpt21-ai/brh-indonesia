import type { Command } from "commander";
import { z } from "zod";
import { registerDescriptor } from "../registry.js";
import { assertSafety } from "../safety.js";
import { runAction } from "../runtime.js";

export function registerAssignmentCommands(program: Command): void {
  const cmd = program.command("assignment").description("Kelola agenda liputan & penugasan reporter");

  registerDescriptor({
    name: "assignment.list",
    cliPath: "assignment list",
    description: "Lihat daftar agenda liputan & penugasan redaksi.",
    category: "assignment",
    risk: "read",
    minSafetyMode: "safe",
    requiredScopes: ["studio:read"],
    inputSchema: z.object({}),
    execute: async (_input, client) => client.request("/api/assignments"),
  });

  cmd
    .command("list")
    .description("Lihat daftar agenda liputan")
    .action(async (_opts, c: Command) => {
      await runAction(c, "assignment.list", async (ctx) => ctx.client.request("/api/assignments"));
    });

  registerDescriptor({
    name: "assignment.create",
    cliPath: "assignment create",
    description: "Buat rencana liputan baru (opsional meneruskan aduan warga).",
    category: "assignment",
    risk: "low",
    minSafetyMode: "safe",
    requiredScopes: ["articles:write_draft"],
    inputSchema: z.object({
      title: z.string().min(3),
      brief: z.string().optional(),
      category: z.string().optional(),
      status: z.enum(["PITCH", "ASSIGNED", "IN_PROGRESS", "DONE", "CANCELLED"]).optional(),
      priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).optional(),
      dueDate: z.string().optional(),
      assigneeId: z.string().optional(),
      sourceSubmissionId: z.string().optional(),
    }),
    execute: async (input, client, ctx) => {
      if (ctx.dryRun) return { dryRun: true, payload: input };
      return client.request("/api/assignments", { method: "POST", body: input });
    },
  });

  cmd
    .command("create")
    .description("Buat rencana liputan baru")
    .requiredOption("--title <title>", "Judul liputan")
    .option("--brief <text>", "Brief/arahan redaksi", "")
    .option("--category <name>", "Rubrik", "Nasional")
    .option("--status <status>", "PITCH | ASSIGNED | IN_PROGRESS | DONE | CANCELLED", "PITCH")
    .option("--priority <prio>", "LOW | NORMAL | HIGH | URGENT", "NORMAL")
    .option("--due-date <iso>", "Tenggat waktu ISO-8601")
    .option("--assignee-id <id>", "ID reporter yang ditugaskan")
    .option("--source-submission <id>", "ID aduan warga sumber (atomik & idempoten)")
    .action(async (opts, c: Command) => {
      await runAction(c, "assignment.create", async (ctx) => {
        const body = {
          title: opts.title,
          brief: opts.brief,
          category: opts.category,
          status: opts.status,
          priority: opts.priority,
          ...(opts.dueDate ? { dueDate: opts.dueDate } : {}),
          ...(opts.assigneeId ? { assigneeId: opts.assigneeId } : {}),
          ...(opts.sourceSubmission ? { sourceSubmissionId: opts.sourceSubmission } : {}),
        };
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/assignments", { method: "POST", body });
      });
    });

  cmd
    .command("update <id>")
    .description("Perbarui agenda liputan")
    .option("--title <title>", "Judul")
    .option("--brief <text>", "Brief")
    .option("--category <name>", "Rubrik")
    .option("--status <status>", "PITCH | ASSIGNED | IN_PROGRESS | DONE | CANCELLED")
    .option("--priority <prio>", "LOW | NORMAL | HIGH | URGENT")
    .option("--due-date <iso>", "Tenggat waktu")
    .option("--assignee-id <id>", "ID reporter")
    .action(async (id: string, opts, c: Command) => {
      await runAction(c, "assignment.update", async (ctx) => {
        const body: Record<string, unknown> = { id, action: "update" };
        if (opts.title !== undefined) body.title = opts.title;
        if (opts.brief !== undefined) body.brief = opts.brief;
        if (opts.category !== undefined) body.category = opts.category;
        if (opts.status !== undefined) body.status = opts.status;
        if (opts.priority !== undefined) body.priority = opts.priority;
        if (opts.dueDate !== undefined) body.dueDate = opts.dueDate || null;
        if (opts.assigneeId !== undefined) body.assigneeId = opts.assigneeId || null;
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/assignments", { method: "PATCH", body });
      });
    });

  registerDescriptor({
    name: "assignment.start_draft",
    cliPath: "assignment start-draft <id>",
    description: "Konversi agenda liputan menjadi draf artikel tertaut (idempoten).",
    category: "assignment",
    risk: "low",
    minSafetyMode: "safe",
    requiredScopes: ["articles:write_draft"],
    inputSchema: z.object({ id: z.string().min(1) }),
    execute: async (input, client, ctx) => {
      if (ctx.dryRun) return { dryRun: true, id: input.id, action: "start_draft" };
      return client.request("/api/assignments", {
        method: "PATCH",
        body: { id: input.id, action: "start_draft" },
      });
    },
  });

  cmd
    .command("start-draft <id>")
    .description("Konversi agenda menjadi draf artikel tertaut (idempoten)")
    .action(async (id: string, _opts, c: Command) => {
      await runAction(c, "assignment.start-draft", async (ctx) => {
        if (ctx.dryRun) return { dryRun: true, id, action: "start_draft" };
        return ctx.client.request("/api/assignments", {
          method: "PATCH",
          body: { id, action: "start_draft" },
        });
      });
    });

  cmd
    .command("delete <id>")
    .description("Hapus agenda liputan")
    .action(async (id: string, _opts, c: Command) => {
      await runAction(c, "assignment.delete", async (ctx) => {
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "editorial",
          actionLabel: `assignment delete ${id}`,
          requiresConfirm: "confirm",
          confirmFlag: ctx.confirm,
          dryRun: ctx.dryRun,
        });
        if (ctx.dryRun) return { dryRun: true, id };
        return ctx.client.request("/api/assignments", { method: "DELETE", query: { id } });
      });
    });
}
