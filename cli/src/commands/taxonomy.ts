import type { Command } from "commander";
import { parseBoolFlag, readJsonInput } from "../io.js";
import { assertSafety } from "../safety.js";
import { runAction } from "../runtime.js";

export function registerTaxonomyCommands(program: Command): void {
  // category
  const cat = program.command("category").description("Kelola rubrik berita");
  cat
    .command("list")
    .option("--all", "Sertakan rubrik nonaktif")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "category.list", async (ctx) =>
        ctx.client.request("/api/categories", { query: opts.all ? { all: "1" } : undefined }),
      );
    });
  cat
    .command("create")
    .option("--from-json <file>", "Payload JSON")
    .option("--name <name>", "Nama rubrik")
    .option("--slug <slug>", "Slug")
    .option("--description <text>", "Deskripsi")
    .option("--accent-color <hex>", "Warna aksen #rrggbb")
    .option("--layout-mode <mode>", "BROADSHEET | LIST | GALLERY")
    .option("--show-in-nav <bool>", "true | false")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "category.create", async (ctx) => {
        const body: Record<string, unknown> = opts.fromJson ? readJsonInput(opts.fromJson) : {};
        if (opts.name) body.name = opts.name;
        if (opts.slug) body.slug = opts.slug;
        if (opts.description !== undefined) body.description = opts.description;
        if (opts.accentColor) body.accentColor = opts.accentColor;
        if (opts.layoutMode) body.layoutMode = opts.layoutMode;
        const nav = parseBoolFlag(opts.showInNav);
        if (nav !== undefined) body.showInNav = nav;
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/categories", { method: "POST", body });
      });
    });
  cat
    .command("update <id>")
    .option("--from-json <file>", "Payload JSON")
    .option("--name <name>", "Nama")
    .option("--description <text>", "Deskripsi")
    .option("--accent-color <hex>", "Warna aksen")
    .option("--active <bool>", "true | false")
    .option("--show-in-nav <bool>", "true | false")
    .action(async (id: string, opts, cmd: Command) => {
      await runAction(cmd, "category.update", async (ctx) => {
        const body: Record<string, unknown> = {
          ...(opts.fromJson ? readJsonInput(opts.fromJson) : {}),
          id,
        };
        if (opts.name !== undefined) body.name = opts.name;
        if (opts.description !== undefined) body.description = opts.description;
        if (opts.accentColor !== undefined) body.accentColor = opts.accentColor;
        const active = parseBoolFlag(opts.active);
        if (active !== undefined) body.active = active;
        const nav = parseBoolFlag(opts.showInNav);
        if (nav !== undefined) body.showInNav = nav;
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/categories", { method: "PATCH", body });
      });
    });
  cat
    .command("delete <id>")
    .option("--move-to <categoryId>", "ID rubrik tujuan jika rubrik masih memiliki artikel")
    .action(async (id: string, opts, cmd: Command) => {
      await runAction(cmd, "category.delete", async (ctx) => {
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "editorial",
          actionLabel: `category delete ${id}`,
          requiresConfirm: "confirm",
          confirmFlag: ctx.confirm,
          dryRun: ctx.dryRun,
        });
        if (ctx.dryRun) return { dryRun: true, id, moveToId: opts.moveTo };
        return ctx.client.request("/api/categories", {
          method: "DELETE",
          query: { id, moveToId: opts.moveTo },
        });
      });
    });

  // tag
  const tag = program.command("tag").description("Kelola topik/tag");
  tag.command("list").action(async (_opts, cmd: Command) => {
    await runAction(cmd, "tag.list", async (ctx) => ctx.client.request("/api/tags"));
  });
  tag
    .command("create")
    .requiredOption("--name <name>", "Nama tag")
    .option("--description <text>", "Deskripsi")
    .option("--trending <bool>", "true | false")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "tag.create", async (ctx) => {
        const body: Record<string, unknown> = { name: opts.name };
        if (opts.description !== undefined) body.description = opts.description;
        const tr = parseBoolFlag(opts.trending);
        if (tr !== undefined) body.isTrending = tr;
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/tags", { method: "POST", body });
      });
    });
  tag
    .command("update <id>")
    .option("--name <name>", "Nama baru")
    .option("--description <text>", "Deskripsi")
    .option("--trending <bool>", "true | false")
    .action(async (id: string, opts, cmd: Command) => {
      await runAction(cmd, "tag.update", async (ctx) => {
        const body: Record<string, unknown> = { id };
        if (opts.name !== undefined) body.name = opts.name;
        if (opts.description !== undefined) body.description = opts.description;
        const tr = parseBoolFlag(opts.trending);
        if (tr !== undefined) body.isTrending = tr;
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/tags", { method: "PATCH", body });
      });
    });
  tag.command("delete <id>").action(async (id: string, _opts, cmd: Command) => {
    await runAction(cmd, "tag.delete", async (ctx) => {
      assertSafety({
        currentMode: ctx.config.safetyMode,
        minMode: "editorial",
        actionLabel: `tag delete ${id}`,
        requiresConfirm: "confirm",
        confirmFlag: ctx.confirm,
        dryRun: ctx.dryRun,
      });
      if (ctx.dryRun) return { dryRun: true, id };
      return ctx.client.request("/api/tags", { method: "DELETE", query: { id } });
    });
  });

  // series
  const series = program.command("series").description("Kelola Liputan Khusus (SpecialSeries)");
  series.command("list").action(async (_opts, cmd: Command) => {
    await runAction(cmd, "series.list", async (ctx) => ctx.client.request("/api/series"));
  });
  series
    .command("create")
    .option("--from-json <file>", "Payload JSON")
    .option("--title <title>", "Judul seri")
    .option("--summary <text>", "Ringkasan")
    .option("--show-on-home <bool>", "true | false")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "series.create", async (ctx) => {
        const body: Record<string, unknown> = opts.fromJson ? readJsonInput(opts.fromJson) : {};
        if (opts.title) body.title = opts.title;
        if (opts.summary !== undefined) body.summary = opts.summary;
        const home = parseBoolFlag(opts.showOnHome);
        if (home !== undefined) body.showOnHome = home;
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/series", { method: "POST", body });
      });
    });
  series
    .command("update <id>")
    .requiredOption("--from-json <file>", "Payload JSON lengkap (minimal title)")
    .action(async (id: string, opts, cmd: Command) => {
      await runAction(cmd, "series.update", async (ctx) => {
        const body = { ...readJsonInput(opts.fromJson), id };
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/series", { method: "POST", body });
      });
    });
  series.command("delete <id>").action(async (id: string, _opts, cmd: Command) => {
    await runAction(cmd, "series.delete", async (ctx) => {
      assertSafety({
        currentMode: ctx.config.safetyMode,
        minMode: "editorial",
        actionLabel: `series delete ${id}`,
        requiresConfirm: "confirm",
        confirmFlag: ctx.confirm,
        dryRun: ctx.dryRun,
      });
      if (ctx.dryRun) return { dryRun: true, id };
      return ctx.client.request("/api/series", { method: "DELETE", query: { id } });
    });
  });

  // location
  const loc = program.command("location").description("Kelola preset kota/lokasi liputan");
  loc.command("list").action(async (_opts, cmd: Command) => {
    await runAction(cmd, "location.list", async (ctx) => ctx.client.request("/api/locations"));
  });
  loc
    .command("create")
    .requiredOption("--name <name>", "Nama kota/lokasi")
    .option("--province <province>", "Provinsi/negara", "")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "location.create", async (ctx) => {
        const body = { name: opts.name, province: opts.province };
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/locations", { method: "POST", body });
      });
    });
  loc.command("delete <id>").action(async (id: string, _opts, cmd: Command) => {
    await runAction(cmd, "location.delete", async (ctx) => {
      assertSafety({
        currentMode: ctx.config.safetyMode,
        minMode: "editorial",
        actionLabel: `location delete ${id}`,
        requiresConfirm: "confirm",
        confirmFlag: ctx.confirm,
        dryRun: ctx.dryRun,
      });
      if (ctx.dryRun) return { dryRun: true, id };
      return ctx.client.request("/api/locations", { method: "DELETE", query: { id } });
    });
  });

  // template
  const tpl = program.command("template").description("Kelola templat blok artikel");
  tpl.command("list").action(async (_opts, cmd: Command) => {
    await runAction(cmd, "template.list", async (ctx) => ctx.client.request("/api/templates"));
  });
  tpl
    .command("create")
    .requiredOption("--from-json <file>", "Payload JSON (name, description, format, blocks)")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "template.create", async (ctx) => {
        const body = readJsonInput(opts.fromJson);
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/templates", { method: "POST", body });
      });
    });
  tpl.command("delete <id>").action(async (id: string, _opts, cmd: Command) => {
    await runAction(cmd, "template.delete", async (ctx) => {
      assertSafety({
        currentMode: ctx.config.safetyMode,
        minMode: "editorial",
        actionLabel: `template delete ${id}`,
        requiresConfirm: "confirm",
        confirmFlag: ctx.confirm,
        dryRun: ctx.dryRun,
      });
      if (ctx.dryRun) return { dryRun: true, id };
      return ctx.client.request("/api/templates", { method: "DELETE", query: { id } });
    });
  });
}
