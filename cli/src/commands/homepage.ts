import type { Command } from "commander";
import { readJsonInput } from "../io.js";
import { assertSafety } from "../safety.js";
import { runAction } from "../runtime.js";

export function registerHomepageCommands(program: Command): void {
  const hp = program.command("homepage").description("Kelola tata letak beranda (draft, publish, rollback)");

  hp.command("get")
    .description("Ambil konfigurasi published, draft, & history beranda")
    .action(async (_opts, cmd: Command) => {
      await runAction(cmd, "homepage.get", async (ctx) => ctx.client.request("/api/homepage"));
    });

  hp.command("save-draft")
    .description("Simpan draf zona beranda, breaking ticker, & pengumuman")
    .requiredOption("--from-json <file>", "File JSON tata letak (gunakan - untuk stdin)")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "homepage.save-draft", async (ctx) => {
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "editorial",
          actionLabel: "homepage save-draft",
          dryRun: ctx.dryRun,
        });
        const body = { ...readJsonInput(opts.fromJson), action: "save_draft" };
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/homepage", { method: "POST", body });
      });
    });

  hp.command("publish")
    .description("Terbitkan tata letak beranda baru (arsipkan sebelumnya ke HISTORY)")
    .requiredOption("--from-json <file>", "File JSON tata letak")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "homepage.publish", async (ctx) => {
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "full",
          actionLabel: "homepage publish",
          impactDescription: "Mengubah tampilan beranda publik untuk seluruh pembaca.",
          requiresConfirm: "confirm",
          confirmFlag: ctx.confirm,
          dryRun: ctx.dryRun,
        });
        const body = { ...readJsonInput(opts.fromJson), action: "publish" };
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/homepage", { method: "POST", body });
      });
    });

  hp.command("restore <layoutId>")
    .description("Rollback cepat ke versi beranda sebelumnya dari riwayat")
    .action(async (layoutId: string, _opts, cmd: Command) => {
      await runAction(cmd, "homepage.restore", async (ctx) => {
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "full",
          actionLabel: `homepage restore ${layoutId}`,
          requiresConfirm: "confirm",
          confirmFlag: ctx.confirm,
          dryRun: ctx.dryRun,
        });
        if (ctx.dryRun) return { dryRun: true, restoreLayoutId: layoutId };
        return ctx.client.request("/api/homepage", {
          method: "POST",
          body: { action: "restore", restoreLayoutId: layoutId },
        });
      });
    });
}
