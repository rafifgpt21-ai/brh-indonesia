import { writeFileSync } from "node:fs";
import type { Command } from "commander";
import { parseBoolFlag, readJsonInput } from "../io.js";
import { assertSafety } from "../safety.js";
import { runAction } from "../runtime.js";

export function registerSiteCommands(program: Command): void {
  // page
  const page = program.command("page").description("Kelola halaman statis CMS");
  page.command("list").action(async (_opts, cmd: Command) => {
    await runAction(cmd, "page.list", async (ctx) => ctx.client.request("/api/pages"));
  });
  page
    .command("save")
    .description("Buat atau perbarui halaman statis dari file JSON")
    .requiredOption("--from-json <file>", "File JSON halaman (title, slug, contentHtml, ...)")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "page.save", async (ctx) => {
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "editorial",
          actionLabel: "page save",
          requiresConfirm: "confirm",
          confirmFlag: ctx.confirm,
          dryRun: ctx.dryRun,
        });
        const body = readJsonInput(opts.fromJson);
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/pages", { method: "POST", body });
      });
    });
  page.command("delete <id>").action(async (id: string, _opts, cmd: Command) => {
    await runAction(cmd, "page.delete", async (ctx) => {
      assertSafety({
        currentMode: ctx.config.safetyMode,
        minMode: "full",
        actionLabel: `page delete ${id}`,
        requiresConfirm: "confirm-id",
        confirmIdFlag: ctx.confirmId,
        targetId: id,
        dryRun: ctx.dryRun,
      });
      if (ctx.dryRun) return { dryRun: true, id };
      return ctx.client.request("/api/pages", { method: "DELETE", query: { id } });
    });
  });

  // nav
  const nav = program.command("nav").description("Kelola menu navigasi Header & Footer");
  nav.command("list").action(async (_opts, cmd: Command) => {
    await runAction(cmd, "nav.list", async (ctx) => ctx.client.request("/api/navigation"));
  });
  nav
    .command("create")
    .requiredOption("--label <label>", "Label menu")
    .requiredOption("--href <href>", "Tujuan tautan")
    .option("--location <loc>", "HEADER | FOOTER_RUBRIK | FOOTER_INFO | FOOTER_LAYANAN", "HEADER")
    .option("--target-type <type>", "CATEGORY | SERIES | PAGE | EXTERNAL | ROUTE", "ROUTE")
    .option("--new-tab <bool>", "true | false")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "nav.create", async (ctx) => {
        const body: Record<string, unknown> = {
          label: opts.label,
          href: opts.href,
          menuLocation: opts.location,
          targetType: opts.targetType,
        };
        const nt = parseBoolFlag(opts.newTab);
        if (nt !== undefined) body.openInNewTab = nt;
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/navigation", { method: "POST", body });
      });
    });
  nav
    .command("update <id>")
    .option("--label <label>", "Label")
    .option("--href <href>", "Href")
    .option("--active <bool>", "true | false")
    .option("--new-tab <bool>", "true | false")
    .action(async (id: string, opts, cmd: Command) => {
      await runAction(cmd, "nav.update", async (ctx) => {
        const body: Record<string, unknown> = { id };
        if (opts.label !== undefined) body.label = opts.label;
        if (opts.href !== undefined) body.href = opts.href;
        const active = parseBoolFlag(opts.active);
        if (active !== undefined) body.active = active;
        const nt = parseBoolFlag(opts.newTab);
        if (nt !== undefined) body.openInNewTab = nt;
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/navigation", { method: "PATCH", body });
      });
    });
  nav.command("delete <id>").action(async (id: string, _opts, cmd: Command) => {
    await runAction(cmd, "nav.delete", async (ctx) => {
      assertSafety({
        currentMode: ctx.config.safetyMode,
        minMode: "editorial",
        actionLabel: `nav delete ${id}`,
        requiresConfirm: "confirm",
        confirmFlag: ctx.confirm,
        dryRun: ctx.dryRun,
      });
      if (ctx.dryRun) return { dryRun: true, id };
      return ctx.client.request("/api/navigation", { method: "DELETE", query: { id } });
    });
  });

  // redirect
  const redir = program.command("redirect").description("Kelola pengalihan URL 301/302");
  redir.command("list").action(async (_opts, cmd: Command) => {
    await runAction(cmd, "redirect.list", async (ctx) => ctx.client.request("/api/redirects"));
  });
  redir
    .command("create")
    .requiredOption("--from <path>", "Alamat lama (diawali /)")
    .requiredOption("--to <path>", "Alamat tujuan")
    .option("--code <code>", "301 | 302", "301")
    .option("--note <text>", "Catatan", "")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "redirect.create", async (ctx) => {
        const body = {
          fromPath: opts.from,
          toPath: opts.to,
          statusCode: Number(opts.code) === 302 ? 302 : 301,
          note: opts.note,
        };
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/redirects", { method: "POST", body });
      });
    });
  redir.command("delete <id>").action(async (id: string, _opts, cmd: Command) => {
    await runAction(cmd, "redirect.delete", async (ctx) => {
      assertSafety({
        currentMode: ctx.config.safetyMode,
        minMode: "editorial",
        actionLabel: `redirect delete ${id}`,
        requiresConfirm: "confirm",
        confirmFlag: ctx.confirm,
        dryRun: ctx.dryRun,
      });
      if (ctx.dryRun) return { dryRun: true, id };
      return ctx.client.request("/api/redirects", { method: "DELETE", query: { id } });
    });
  });

  // settings
  const settings = program.command("settings").description("Pengaturan situs, cache, & cadangan");
  settings.command("get").action(async (_opts, cmd: Command) => {
    await runAction(cmd, "settings.get", async (ctx) =>
      ctx.client.request("/api/settings", { query: { scope: "studio" } }),
    );
  });
  settings
    .command("set <group>")
    .description("Perbarui grup pengaturan: brand | company | seo | features | integrations")
    .requiredOption("--from-json <file>", "File JSON nilai pengaturan")
    .action(async (group: string, opts, cmd: Command) => {
      await runAction(cmd, "settings.set", async (ctx) => {
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "full",
          actionLabel: `settings set ${group}`,
          requiresConfirm: "confirm",
          confirmFlag: ctx.confirm,
          dryRun: ctx.dryRun,
        });
        const value = readJsonInput(opts.fromJson);
        if (ctx.dryRun) return { dryRun: true, group, value };
        return ctx.client.request("/api/settings", { method: "PATCH", body: { group, value } });
      });
    });
  settings
    .command("cache-refresh")
    .description("Segarkan cache seluruh portal publik")
    .action(async (_opts, cmd: Command) => {
      await runAction(cmd, "settings.cache-refresh", async (ctx) => {
        if (ctx.dryRun) return { dryRun: true, group: "cache_refresh" };
        return ctx.client.request("/api/settings", {
          method: "PATCH",
          body: { group: "cache_refresh" },
        });
      });
    });
  settings
    .command("backup")
    .description("Unduh arsip JSON penuh konten & konfigurasi")
    .requiredOption("--out <file>", "Path file output (mis. backup.json)")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "settings.backup", async (ctx) => {
        const raw = await ctx.client.request<string>("/api/settings", {
          query: { action: "export" },
          rawResponse: true,
          timeoutMs: 60_000,
        });
        writeFileSync(opts.out, raw, "utf8");
        return { saved: true, out: opts.out, bytes: Buffer.byteLength(raw, "utf8") };
      });
    });
}
