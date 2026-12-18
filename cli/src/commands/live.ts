import type { Command } from "commander";
import { z } from "zod";
import { registerDescriptor } from "../registry.js";
import { assertSafety } from "../safety.js";
import { runAction } from "../runtime.js";

export function registerLiveCommands(program: Command): void {
  const live = program.command("live").description("Kelola Liputan Langsung (Live Blog)");

  registerDescriptor({
    name: "live.list",
    cliPath: "live list <articleIdOrSlug>",
    description: "Lihat entri liputan langsung (termasuk PENDING jika terautentikasi).",
    category: "live",
    risk: "read",
    minSafetyMode: "safe",
    requiredScopes: ["studio:read"],
    inputSchema: z.object({ articleIdOrSlug: z.string().min(1) }),
    execute: async (input, client) =>
      client.request(`/api/articles/${encodeURIComponent(String(input.articleIdOrSlug))}/live`, {
        query: { scope: "studio" },
      }),
  });

  live
    .command("list <articleIdOrSlug>")
    .description("Lihat entri liputan langsung")
    .option("--public", "Gunakan tampilan publik (hanya PUBLISHED)")
    .action(async (articleIdOrSlug: string, opts, cmd: Command) => {
      await runAction(cmd, "live.list", async (ctx) =>
        ctx.client.request(`/api/articles/${encodeURIComponent(articleIdOrSlug)}/live`, {
          query: opts.public ? undefined : { scope: "studio" },
          skipAuth: Boolean(opts.public),
        }),
      );
    });

  live
    .command("post <articleId>")
    .description("Kirim pembaruan liputan langsung baru")
    .requiredOption("--content <text>", "Isi pembaruan (min 4 karakter)")
    .option("--title <title>", "Judul singkat pembaruan", "")
    .option("--image-url <url>", "URL gambar pendukung")
    .option("--image-caption <text>", "Keterangan gambar")
    .option("--pin", "Sematkan di bagian atas (memerlukan canPublish)")
    .action(async (articleId: string, opts, cmd: Command) => {
      await runAction(cmd, "live.post", async (ctx) => {
        const body = {
          title: opts.title,
          content: opts.content,
          ...(opts.imageUrl ? { imageUrl: opts.imageUrl } : {}),
          ...(opts.imageCaption ? { imageCaption: opts.imageCaption } : {}),
          ...(opts.pin ? { isPinned: true } : {}),
        };
        if (ctx.dryRun) return { dryRun: true, articleId, payload: body };
        return ctx.client.request(`/api/articles/${encodeURIComponent(articleId)}/live`, {
          method: "POST",
          body,
        });
      });
    });

  live
    .command("approve <articleId> <entryId>")
    .description("Setujui entri reporter agar tayang (PUBLISHED)")
    .action(async (articleId: string, entryId: string, _opts, cmd: Command) => {
      await runAction(cmd, "live.approve", async (ctx) => {
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "editorial",
          actionLabel: `live approve ${entryId}`,
          requiresConfirm: "confirm",
          confirmFlag: ctx.confirm,
          dryRun: ctx.dryRun,
        });
        if (ctx.dryRun) return { dryRun: true, articleId, entryId, status: "PUBLISHED" };
        return ctx.client.request(`/api/articles/${encodeURIComponent(articleId)}/live`, {
          method: "PATCH",
          body: { entryId, status: "PUBLISHED" },
        });
      });
    });

  live
    .command("pin <articleId> <entryId>")
    .description("Sematkan atau lepas sematan entri")
    .option("--unpin", "Lepas sematan")
    .action(async (articleId: string, entryId: string, opts, cmd: Command) => {
      await runAction(cmd, "live.pin", async (ctx) => {
        const isPinned = !opts.unpin;
        if (ctx.dryRun) return { dryRun: true, articleId, entryId, isPinned };
        return ctx.client.request(`/api/articles/${encodeURIComponent(articleId)}/live`, {
          method: "PATCH",
          body: { entryId, isPinned },
        });
      });
    });

  live
    .command("edit <articleId> <entryId>")
    .description("Sunting judul/isi/status entri liputan langsung")
    .option("--title <title>", "Judul baru")
    .option("--content <text>", "Isi baru")
    .option("--status <status>", "PENDING | PUBLISHED")
    .action(async (articleId: string, entryId: string, opts, cmd: Command) => {
      await runAction(cmd, "live.edit", async (ctx) => {
        const body: Record<string, unknown> = { entryId };
        if (opts.title !== undefined) body.title = opts.title;
        if (opts.content !== undefined) body.content = opts.content;
        if (opts.status !== undefined) body.status = opts.status;
        if (ctx.dryRun) return { dryRun: true, articleId, payload: body };
        return ctx.client.request(`/api/articles/${encodeURIComponent(articleId)}/live`, {
          method: "PATCH",
          body,
        });
      });
    });

  live
    .command("delete <articleId> <entryId>")
    .description("Hapus entri liputan langsung")
    .action(async (articleId: string, entryId: string, _opts, cmd: Command) => {
      await runAction(cmd, "live.delete", async (ctx) => {
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "editorial",
          actionLabel: `live delete ${entryId}`,
          requiresConfirm: "confirm",
          confirmFlag: ctx.confirm,
          dryRun: ctx.dryRun,
        });
        if (ctx.dryRun) return { dryRun: true, articleId, entryId };
        return ctx.client.request(`/api/articles/${encodeURIComponent(articleId)}/live`, {
          method: "DELETE",
          query: { entryId },
        });
      });
    });

  live
    .command("status <articleId>")
    .description("Tandai liputan langsung LIVE atau ENDED")
    .requiredOption("--state <state>", "LIVE | ENDED")
    .action(async (articleId: string, opts, cmd: Command) => {
      await runAction(cmd, "live.status", async (ctx) => {
        if (ctx.dryRun) return { dryRun: true, articleId, liveBlogStatus: opts.state };
        return ctx.client.request(`/api/articles/${encodeURIComponent(articleId)}`, {
          method: "PATCH",
          body: { liveBlogStatus: opts.state },
        });
      });
    });
}
