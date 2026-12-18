import type { Command } from "commander";
import { parseBoolFlag, parseCsv, readJsonInput } from "../io.js";
import { assertSafety } from "../safety.js";
import { runAction } from "../runtime.js";

export function registerExpertCommands(program: Command): void {
  const expert = program.command("expert").description("Kelola profil Kolom Pakar & clearance editor");

  expert
    .command("list")
    .description("Daftar profil pakar")
    .option("--public", "Gunakan tampilan publik")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "expert.list", async (ctx) =>
        ctx.client.request("/api/experts", {
          query: opts.public ? undefined : { scope: "studio" },
          skipAuth: Boolean(opts.public),
        }),
      );
    });

  expert
    .command("get <idOrSlug>")
    .description("Detail profil pakar")
    .action(async (idOrSlug: string, _opts, cmd: Command) => {
      await runAction(cmd, "expert.get", async (ctx) =>
        ctx.client.request(`/api/experts/${encodeURIComponent(idOrSlug)}`),
      );
    });

  expert
    .command("create")
    .description("Tambah profil pakar baru")
    .option("--from-json <file>", "Payload JSON")
    .option("--name <name>", "Nama pakar")
    .option("--slug <slug>", "Slug URL")
    .option("--title <title>", "Gelar/jabatan")
    .option("--organization <org>", "Instansi/lembaga")
    .option("--expertise <text>", "Bidang keahlian")
    .option("--bio <text>", "Biografi singkat")
    .option("--avatar-url <url>", "URL foto")
    .option("--clearance-mode <mode>", "RESTRICTED | ALL_CLEARED", "RESTRICTED")
    .option("--cleared-editors <csv>", "ID editor yang diberi clearance (dipisah koma)")
    .option("--active <bool>", "true | false")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "expert.create", async (ctx) => {
        const body: Record<string, unknown> = opts.fromJson ? readJsonInput(opts.fromJson) : {};
        if (opts.name) body.name = opts.name;
        if (opts.slug) body.slug = opts.slug;
        if (opts.title !== undefined) body.title = opts.title;
        if (opts.organization !== undefined) body.organization = opts.organization;
        if (opts.expertise !== undefined) body.expertise = opts.expertise;
        if (opts.bio !== undefined) body.bio = opts.bio;
        if (opts.avatarUrl !== undefined) body.avatarUrl = opts.avatarUrl;
        if (opts.clearanceMode) body.clearanceMode = opts.clearanceMode;
        if (opts.clearedEditors !== undefined) body.clearedEditorIds = parseCsv(opts.clearedEditors);
        const active = parseBoolFlag(opts.active);
        if (active !== undefined) body.active = active;
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/experts", { method: "POST", body });
      });
    });

  expert
    .command("update <id>")
    .description("Perbarui profil pakar & daftar clearance")
    .option("--from-json <file>", "Payload JSON")
    .option("--name <name>", "Nama")
    .option("--title <title>", "Jabatan")
    .option("--organization <org>", "Instansi")
    .option("--expertise <text>", "Keahlian")
    .option("--bio <text>", "Bio")
    .option("--clearance-mode <mode>", "RESTRICTED | ALL_CLEARED")
    .option("--cleared-editors <csv>", "ID editor clearance (dipisah koma)")
    .option("--active <bool>", "true | false")
    .action(async (id: string, opts, cmd: Command) => {
      await runAction(cmd, "expert.update", async (ctx) => {
        const body: Record<string, unknown> = opts.fromJson ? readJsonInput(opts.fromJson) : {};
        if (opts.name !== undefined) body.name = opts.name;
        if (opts.title !== undefined) body.title = opts.title;
        if (opts.organization !== undefined) body.organization = opts.organization;
        if (opts.expertise !== undefined) body.expertise = opts.expertise;
        if (opts.bio !== undefined) body.bio = opts.bio;
        if (opts.clearanceMode !== undefined) body.clearanceMode = opts.clearanceMode;
        if (opts.clearedEditors !== undefined) body.clearedEditorIds = parseCsv(opts.clearedEditors);
        const active = parseBoolFlag(opts.active);
        if (active !== undefined) body.active = active;
        if (ctx.dryRun) return { dryRun: true, id, payload: body };
        return ctx.client.request(`/api/experts/${encodeURIComponent(id)}`, { method: "PATCH", body });
      });
    });

  expert
    .command("delete <id>")
    .description("Hapus profil pakar")
    .option("--detach", "Lepaskan tautan dari artikel yang ada sebelum menghapus")
    .action(async (id: string, opts, cmd: Command) => {
      await runAction(cmd, "expert.delete", async (ctx) => {
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "full",
          actionLabel: `expert delete ${id}`,
          requiresConfirm: "confirm-id",
          confirmIdFlag: ctx.confirmId,
          targetId: id,
          dryRun: ctx.dryRun,
        });
        if (ctx.dryRun) return { dryRun: true, id, detach: Boolean(opts.detach) };
        return ctx.client.request(`/api/experts/${encodeURIComponent(id)}`, {
          method: "DELETE",
          query: opts.detach ? { detach: "1" } : undefined,
        });
      });
    });
}
