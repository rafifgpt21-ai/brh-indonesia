import type { Command } from "commander";
import { parseBoolFlag, readJsonInput } from "../io.js";
import { assertSafety } from "../safety.js";
import { runAction } from "../runtime.js";

export function registerAdsCommands(program: Command): void {
  const ads = program.command("ads").description("Kelola slot iklan & kampanye sponsor");

  ads.command("list").action(async (_opts, cmd: Command) => {
    await runAction(cmd, "ads.list", async (ctx) => ctx.client.request("/api/ads"));
  });

  ads
    .command("update-slot <id>")
    .option("--after-paragraph <n>", "Posisi paragraf (1-20)")
    .option("--desktop <bool>", "true | false")
    .option("--mobile <bool>", "true | false")
    .option("--active <bool>", "true | false")
    .action(async (id: string, opts, cmd: Command) => {
      await runAction(cmd, "ads.update-slot", async (ctx) => {
        const body: Record<string, unknown> = { action: "update_slot", id };
        if (opts.afterParagraph !== undefined) body.afterParagraph = Number(opts.afterParagraph);
        const d = parseBoolFlag(opts.desktop);
        const m = parseBoolFlag(opts.mobile);
        const a = parseBoolFlag(opts.active);
        if (d !== undefined) body.enabledDesktop = d;
        if (m !== undefined) body.enabledMobile = m;
        if (a !== undefined) body.active = a;
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/ads", { method: "POST", body });
      });
    });

  ads
    .command("save")
    .description("Buat atau perbarui kampanye iklan dari file JSON")
    .requiredOption("--from-json <file>", "Payload JSON (slotId, name, ...)")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "ads.save", async (ctx) => {
        const body = { ...readJsonInput(opts.fromJson), action: "save_campaign" };
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/ads", { method: "POST", body });
      });
    });

  ads.command("delete <id>").action(async (id: string, _opts, cmd: Command) => {
    await runAction(cmd, "ads.delete", async (ctx) => {
      assertSafety({
        currentMode: ctx.config.safetyMode,
        minMode: "editorial",
        actionLabel: `ads delete ${id}`,
        requiresConfirm: "confirm",
        confirmFlag: ctx.confirm,
        dryRun: ctx.dryRun,
      });
      if (ctx.dryRun) return { dryRun: true, id };
      return ctx.client.request("/api/ads", { method: "DELETE", query: { id } });
    });
  });
}
