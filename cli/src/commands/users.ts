import type { Command } from "commander";
import { readJsonInput } from "../io.js";
import { assertSafety } from "../safety.js";
import { runAction } from "../runtime.js";

export function registerUsersCommands(program: Command): void {
  const users = program.command("users").description("Kelola akun tim redaksi");

  users.command("list").action(async (_opts, cmd: Command) => {
    await runAction(cmd, "users.list", async (ctx) => ctx.client.request("/api/users"));
  });

  users.command("authors").action(async (_opts, cmd: Command) => {
    await runAction(cmd, "users.authors", async (ctx) =>
      ctx.client.request("/api/users", { query: { scope: "authors" } }),
    );
  });

  users.command("contacts").action(async (_opts, cmd: Command) => {
    await runAction(cmd, "users.contacts", async (ctx) =>
      ctx.client.request("/api/users", { query: { scope: "contacts" } }),
    );
  });

  users
    .command("create")
    .description("Tambah akun tim redaksi baru dari file JSON")
    .requiredOption("--from-json <file>", "Payload JSON (name, username, email, role, password, ...)")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "users.create", async (ctx) => {
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "full",
          actionLabel: "users create",
          requiresConfirm: "confirm",
          confirmFlag: ctx.confirm,
          dryRun: ctx.dryRun,
        });
        const body = readJsonInput(opts.fromJson);
        if (ctx.dryRun) {
          return { dryRun: true, payload: { ...body, password: body.password ? "••••" : undefined } };
        }
        return ctx.client.request("/api/users", { method: "POST", body });
      });
    });

  users
    .command("update <id>")
    .description("Perbarui akun tim redaksi dari file JSON")
    .requiredOption("--from-json <file>", "Payload JSON")
    .action(async (id: string, opts, cmd: Command) => {
      await runAction(cmd, "users.update", async (ctx) => {
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "full",
          actionLabel: `users update ${id}`,
          requiresConfirm: "confirm",
          confirmFlag: ctx.confirm,
          dryRun: ctx.dryRun,
        });
        const body = readJsonInput(opts.fromJson);
        if (ctx.dryRun) {
          return { dryRun: true, id, payload: { ...body, newPassword: body.newPassword ? "••••" : undefined } };
        }
        return ctx.client.request(`/api/users/${encodeURIComponent(id)}`, { method: "PATCH", body });
      });
    });

  users
    .command("delete <id>")
    .description("Hapus akun tim redaksi (opsional --reassign-to untuk memindahkan artikelnya)")
    .option("--reassign-to <accountId>", "ID akun penerima artikel")
    .action(async (id: string, opts, cmd: Command) => {
      await runAction(cmd, "users.delete", async (ctx) => {
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "full",
          actionLabel: `users delete ${id}`,
          requiresConfirm: "confirm-id",
          confirmIdFlag: ctx.confirmId,
          targetId: id,
          dryRun: ctx.dryRun,
        });
        if (ctx.dryRun) return { dryRun: true, id, reassignTo: opts.reassignTo };
        return ctx.client.request(`/api/users/${encodeURIComponent(id)}`, {
          method: "DELETE",
          query: opts.reassignTo ? { reassignTo: opts.reassignTo } : undefined,
        });
      });
    });
}
