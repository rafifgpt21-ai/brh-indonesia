import { writeFileSync } from "node:fs";
import type { Command } from "commander";
import { z } from "zod";
import { ARTICLE_TEMPLATES } from "../../../src/lib/article-blocks.js";
import type { Article } from "../../../src/lib/news-types.js";
import { computeArticleDiff, withArticleLock } from "../content/article-rmw.js";
import {
  articleToMarkdown,
  articleToSavePayload,
  parseArticleMarkdown,
  validateParsedArticle,
} from "../content/markdown-codec.js";
import { CliError, EXIT_CODE } from "../errors.js";
import { parseBoolFlag, parseCsv, readJsonInput, readTextInput } from "../io.js";
import { registerDescriptor } from "../registry.js";
import { assertSafety } from "../safety.js";
import { runAction } from "../runtime.js";

function statusSafety(status: string): { minMode: "safe" | "editorial" | "full"; requiresConfirm?: "confirm" } {
  if (status === "PUBLISHED" || status === "SCHEDULED" || status === "ARCHIVED" || status === "RETRACTED") {
    return { minMode: status === "RETRACTED" ? "full" : "editorial", requiresConfirm: "confirm" };
  }
  return { minMode: "safe" };
}

export function registerArticleCommands(program: Command): void {
  const article = program.command("article").description("Kelola berita & seluruh siklus redaksi");

  registerDescriptor({
    name: "article.list",
    cliPath: "article list",
    description: "Daftar naskah studio dengan filter status, rubrik, pencarian, & paginasi (tanpa blocks penuh).",
    category: "article",
    risk: "read",
    minSafetyMode: "safe",
    requiredScopes: ["studio:read"],
    inputSchema: z.object({
      status: z.enum(["DRAFT", "IN_REVIEW", "SCHEDULED", "PUBLISHED", "ARCHIVED", "RETRACTED"]).optional(),
      category: z.string().optional(),
      q: z.string().optional(),
      trash: z.boolean().optional(),
      authorId: z.string().optional(),
      expertId: z.string().optional(),
      sort: z.enum(["updated_desc", "updated_asc", "published_desc", "published_asc", "views_desc", "title_asc"]).optional(),
      page: z.number().int().min(1).optional(),
      limit: z.number().int().min(1).max(100).optional(),
    }),
    execute: async (input, client) =>
      client.request("/api/articles", {
        query: {
          scope: "studio",
          status: input.status as string | undefined,
          category: input.category as string | undefined,
          q: input.q as string | undefined,
          trash: input.trash ? "1" : undefined,
          authorId: input.authorId as string | undefined,
          expertId: input.expertId as string | undefined,
          sort: input.sort as string | undefined,
          page: (input.page as number | undefined) ?? 1,
          pageSize: (input.limit as number | undefined) ?? 20,
        },
      }),
  });

  article
    .command("list")
    .description("Daftar artikel di Ruang Redaksi")
    .option("--status <status>", "DRAFT | IN_REVIEW | SCHEDULED | PUBLISHED | ARCHIVED | RETRACTED")
    .option("--category <name>", "Filter nama rubrik")
    .option("--q <query>", "Kata kunci pencarian")
    .option("--trash", "Tampilkan artikel di Tempat Sampah")
    .option("--include-all", "Sertakan aktif dan sampah")
    .option("--author-id <id>", "Filter ID penulis")
    .option("--expert-id <id>", "Filter ID pakar")
    .option("--sort <order>", "updated_desc | updated_asc | published_desc | published_asc | views_desc | title_asc")
    .option("--page <n>", "Nomor halaman (default: 1)", "1")
    .option("--limit <n>", "Jumlah per halaman, maks 100 (default: 20)", "20")
    .option("--public", "Gunakan endpoint publik (tanpa login)")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "article.list", async (ctx) => {
        if (opts.public) {
          return ctx.client.request("/api/articles", {
            skipAuth: true,
            query: {
              scope: "public",
              category: opts.category,
              q: opts.q,
              page: Number(opts.page) || 1,
              pageSize: Math.min(100, Number(opts.limit) || 20),
            },
          });
        }
        return ctx.client.request("/api/articles", {
          query: {
            scope: "studio",
            status: opts.status,
            category: opts.category,
            q: opts.q,
            trash: opts.trash ? "1" : undefined,
            includeAll: opts.includeAll ? "1" : undefined,
            authorId: opts.authorId,
            expertId: opts.expertId,
            sort: opts.sort,
            page: Math.max(1, Number(opts.page) || 1),
            pageSize: Math.min(100, Math.max(1, Number(opts.limit) || 20)),
          },
        });
      });
    });

  registerDescriptor({
    name: "article.get",
    cliPath: "article get <idOrSlug>",
    description: "Ambil detail lengkap artikel beserta blok konten dan catatan redaksi.",
    category: "article",
    risk: "read",
    minSafetyMode: "safe",
    requiredScopes: ["studio:read"],
    inputSchema: z.object({ idOrSlug: z.string().min(1) }),
    execute: async (input, client) =>
      client.request(`/api/articles/${encodeURIComponent(String(input.idOrSlug))}`),
  });

  article
    .command("get <idOrSlug>")
    .description("Ambil detail lengkap artikel & catatan redaksi")
    .action(async (idOrSlug: string, _opts, cmd: Command) => {
      const globalOpts = cmd.optsWithGlobals();
      await runAction(cmd, "article.get", async (ctx) => {
        const res = await ctx.client.request<{ article: Article; notes: unknown[] }>(
          `/api/articles/${encodeURIComponent(idOrSlug)}`,
        );
        if (globalOpts.format === "markdown" && res.article) {
          return articleToMarkdown(res.article);
        }
        return res;
      });
    });

  registerDescriptor({
    name: "article.create",
    cliPath: "article create",
    description: "Buat draf artikel baru dari Markdown+frontmatter, JSON, atau parameter langsung.",
    category: "article",
    risk: "low",
    minSafetyMode: "safe",
    requiredScopes: ["articles:write_draft"],
    inputSchema: z.object({
      title: z.string().min(8).optional(),
      summary: z.string().min(12).optional(),
      category: z.string().optional(),
      markdown: z.string().optional(),
      format: z.enum(["STANDARD", "BRIEF", "DEEP_DIVE", "OPINION", "ANALYSIS", "SPONSORED"]).optional(),
      status: z.enum(["DRAFT", "IN_REVIEW", "SCHEDULED", "PUBLISHED"]).optional(),
      tags: z.array(z.string()).optional(),
      location: z.string().optional(),
      changeNote: z.string().optional(),
    }),
    execute: async (input, client, ctx) => {
      const payload: Record<string, unknown> = { ...input };
      if (typeof input.markdown === "string") {
        const doc = parseArticleMarkdown(input.markdown);
        Object.assign(payload, doc.frontmatter, {
          blocks: doc.blocks,
          content: doc.plainText,
        });
        delete payload.markdown;
      }
      const nextStatus = String(payload.status ?? "DRAFT");
      const guard = statusSafety(nextStatus);
      assertSafety({
        currentMode: client.config.safetyMode,
        minMode: guard.minMode,
        actionLabel: `article create (${nextStatus})`,
        requiresConfirm: guard.requiresConfirm,
        confirmFlag: ctx.confirm,
        dryRun: ctx.dryRun,
      });
      if (!payload.aiDisclosure && client.config.defaultAiDisclosure) {
        payload.aiDisclosure = client.config.defaultAiDisclosure;
      }
      if (ctx.dryRun) return { dryRun: true, payload };
      return client.request("/api/articles", { method: "POST", body: payload });
    },
  });

  article
    .command("create")
    .description("Buat draf artikel baru dari Markdown, JSON, stdin, atau flag")
    .option("--from-markdown <file>", "Baca dari file Markdown + YAML frontmatter (gunakan - untuk stdin)")
    .option("--from-json <file>", "Baca dari file JSON (gunakan - untuk stdin)")
    .option("--template <id>", "Templat awal: quick-news | photo-story | deep-dive | blank")
    .option("--title <title>", "Judul berita")
    .option("--summary <summary>", "Ringkasan berita")
    .option("--category <name>", "Nama rubrik (mis. Nasional)")
    .option("--format <fmt>", "STANDARD | BRIEF | DEEP_DIVE | OPINION | ANALYSIS | SPONSORED")
    .option("--status <status>", "DRAFT | IN_REVIEW | SCHEDULED | PUBLISHED", "DRAFT")
    .option("--tags <csv>", "Tag dipisah koma")
    .option("--location <city>", "Kota liputan")
    .option("--expert-id <id>", "ID profil Kolom Pakar")
    .option("--cover-image <url>", "URL foto sampul")
    .option("--ai-disclosure <text>", "Catatan transparansi AI")
    .option("--change-note <note>", "Catatan revisi")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "article.create", async (ctx) => {
        let payload: Record<string, unknown> = {};
        if (opts.fromJson) {
          payload = readJsonInput(opts.fromJson);
        } else if (opts.fromMarkdown) {
          const doc = parseArticleMarkdown(readTextInput(opts.fromMarkdown));
          payload = { ...doc.frontmatter, blocks: doc.blocks, content: doc.plainText };
        }
        if (opts.template) {
          const tpl = ARTICLE_TEMPLATES.find((t) => t.id === opts.template);
          if (!tpl) {
            throw new CliError({
              code: "TEMPLATE_NOT_FOUND",
              exitCode: EXIT_CODE.VALIDATION,
              message: `Templat "${opts.template}" tidak ditemukan. Pilihan: ${ARTICLE_TEMPLATES.map((t) => t.id).join(", ")}.`,
            });
          }
          if (!Array.isArray(payload.blocks) || payload.blocks.length === 0) {
            payload.blocks = tpl.blocks();
          }
          if (!payload.format) payload.format = tpl.format;
        }
        if (opts.title) payload.title = opts.title;
        if (opts.summary) payload.summary = opts.summary;
        if (opts.category) payload.category = opts.category;
        if (opts.format) payload.format = opts.format;
        if (opts.status && !payload.status) payload.status = opts.status;
        if (opts.tags) payload.tags = parseCsv(opts.tags);
        if (opts.location) payload.location = opts.location;
        if (opts.expertId) payload.expertId = opts.expertId;
        if (opts.coverImage) payload.coverImage = opts.coverImage;
        if (opts.aiDisclosure) payload.aiDisclosure = opts.aiDisclosure;
        if (opts.changeNote) payload.changeNote = opts.changeNote;
        if (!payload.aiDisclosure && ctx.config.defaultAiDisclosure) {
          payload.aiDisclosure = ctx.config.defaultAiDisclosure;
        }
        delete payload.id;

        const nextStatus = String(payload.status ?? "DRAFT");
        const guard = statusSafety(nextStatus);
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: guard.minMode,
          actionLabel: `article create (${nextStatus})`,
          requiresConfirm: guard.requiresConfirm,
          confirmFlag: ctx.confirm,
          dryRun: ctx.dryRun,
        });

        if (ctx.dryRun) return { dryRun: true, payload };
        return ctx.client.request("/api/articles", { method: "POST", body: payload });
      });
    });

  article
    .command("update <id>")
    .description("Ubah sebagian field/blok artikel secara aman (Read-Modify-Write + Lock)")
    .option("--from-markdown <file>", "Timpa metadata/blok dari file Markdown")
    .option("--from-json <file>", "Merge field dari file JSON")
    .option("--title <title>", "Judul baru")
    .option("--summary <summary>", "Ringkasan baru")
    .option("--category <name>", "Rubrik baru")
    .option("--tags <csv>", "Tag baru (dipisah koma)")
    .option("--location <city>", "Kota liputan")
    .option("--cover-image <url>", "URL foto sampul")
    .option("--cover-caption <text>", "Keterangan foto sampul")
    .option("--cover-credit <text>", "Kredit foto sampul")
    .option("--seo-title <text>", "Judul SEO")
    .option("--seo-description <text>", "Deskripsi SEO")
    .option("--ai-disclosure <text>", "Catatan transparansi AI")
    .option("--change-note <note>", "Catatan revisi")
    .option("--force-lock", "Ambil alih kunci sunting editor lain (hanya jika diizinkan)")
    .option("--no-lock", "Lewati mekanisme lock/unlock")
    .action(async (id: string, opts, cmd: Command) => {
      await runAction(cmd, "article.update", async (ctx) => {
        const res = await ctx.client.request<{ article: Article }>(
          `/api/articles/${encodeURIComponent(id)}`,
        );
        const remote = res.article;
        const overrides: Record<string, unknown> = {};
        if (opts.fromJson) Object.assign(overrides, readJsonInput(opts.fromJson));
        if (opts.fromMarkdown) {
          const doc = parseArticleMarkdown(readTextInput(opts.fromMarkdown));
          Object.assign(overrides, doc.frontmatter, { blocks: doc.blocks, content: doc.plainText });
        }
        if (opts.title !== undefined) overrides.title = opts.title;
        if (opts.summary !== undefined) overrides.summary = opts.summary;
        if (opts.category !== undefined) overrides.category = opts.category;
        if (opts.tags !== undefined) overrides.tags = parseCsv(opts.tags);
        if (opts.location !== undefined) overrides.location = opts.location;
        if (opts.coverImage !== undefined) overrides.coverImage = opts.coverImage;
        if (opts.coverCaption !== undefined) overrides.coverCaption = opts.coverCaption;
        if (opts.coverCredit !== undefined) overrides.coverCredit = opts.coverCredit;
        if (opts.seoTitle !== undefined) overrides.seoTitle = opts.seoTitle;
        if (opts.seoDescription !== undefined) overrides.seoDescription = opts.seoDescription;
        if (opts.aiDisclosure !== undefined) overrides.aiDisclosure = opts.aiDisclosure;
        if (opts.changeNote !== undefined) overrides.changeNote = opts.changeNote;
        delete overrides.id;
        delete overrides.updatedAt;

        const nextPayload = articleToSavePayload(remote, overrides);
        const diff = computeArticleDiff(remote, nextPayload);
        const nextStatus = String(nextPayload.status ?? remote.status);
        const guard = statusSafety(nextStatus);
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: guard.minMode,
          actionLabel: `article update ${remote.id}`,
          requiresConfirm: remote.status === "PUBLISHED" ? "confirm" : guard.requiresConfirm,
          confirmFlag: ctx.confirm,
          dryRun: ctx.dryRun,
        });

        if (ctx.dryRun) {
          return { dryRun: true, id: remote.id, diff };
        }

        return withArticleLock(
          ctx.client,
          remote.id,
          { forceLock: Boolean(opts.forceLock), skipLock: opts.lock === false },
          () => ctx.client.request("/api/articles", { method: "POST", body: nextPayload }),
        );
      });
    });

  article
    .command("pull <idOrSlug>")
    .description("Tarik artikel ke file Markdown + YAML frontmatter lokal")
    .option("--out <file>", "Path file output (jika kosong cetak ke stdout)")
    .action(async (idOrSlug: string, opts, cmd: Command) => {
      await runAction(
        cmd,
        "article.pull",
        async (ctx) => {
          const res = await ctx.client.request<{ article: Article }>(
            `/api/articles/${encodeURIComponent(idOrSlug)}`,
          );
          const md = articleToMarkdown(res.article);
          if (opts.out) {
            writeFileSync(opts.out, md, "utf8");
            return {
              id: res.article.id,
              slug: res.article.slug,
              updatedAt: res.article.updatedAt,
              out: opts.out,
              blocks: res.article.blocks?.length ?? 0,
            };
          }
          return md;
        },
        opts.out ? undefined : { formatOverride: "markdown" },
      );
    });

  article
    .command("validate <file>")
    .description("Validasi lokal file Markdown naskah (opsional --eyd untuk cek ejaan ke server)")
    .option("--eyd", "Jalankan juga pemeriksaan EYD V via /api/ai/copilot")
    .action(async (file: string, opts, cmd: Command) => {
      await runAction(cmd, "article.validate", async (ctx) => {
        const doc = parseArticleMarkdown(readTextInput(file));
        const report = validateParsedArticle(doc);
        let eydFindings: unknown = undefined;
        if (opts.eyd) {
          const eyd = await ctx.client.request<{ provider?: string; items?: string[] }>(
            "/api/ai/copilot",
            {
              method: "POST",
              body: {
                task: "eyd_check",
                title: String(doc.frontmatter.title ?? ""),
                summary: String(doc.frontmatter.summary ?? ""),
                plainText: doc.plainText,
                category: String(doc.frontmatter.category ?? "Nasional"),
              },
            },
          );
          eydFindings = eyd;
        }
        if (!report.valid) {
          throw new CliError({
            code: "VALIDATION_ERROR",
            exitCode: EXIT_CODE.VALIDATION,
            message: report.errors[0],
            issues: report.errors,
            details: { warnings: report.warnings, blockCount: doc.blocks.length },
          });
        }
        return {
          valid: true,
          file,
          blockCount: doc.blocks.length,
          warnings: report.warnings,
          ...(eydFindings ? { eyd: eydFindings } : {}),
        };
      });
    });

  article
    .command("diff <file>")
    .description("Bandingkan file Markdown lokal dengan versi terbaru di server")
    .option("--id <id>", "ID artikel (default dari frontmatter `id`)")
    .action(async (file: string, opts, cmd: Command) => {
      await runAction(cmd, "article.diff", async (ctx) => {
        const doc = parseArticleMarkdown(readTextInput(file));
        const id = opts.id || (typeof doc.frontmatter.id === "string" ? doc.frontmatter.id : "");
        if (!id) {
          throw new CliError({
            code: "MISSING_ID",
            exitCode: EXIT_CODE.VALIDATION,
            message: "Frontmatter belum memiliki `id` artikel. Sertakan --id <id>.",
          });
        }
        const res = await ctx.client.request<{ article: Article }>(
          `/api/articles/${encodeURIComponent(id)}`,
        );
        const overrides: Record<string, unknown> = {
          ...doc.frontmatter,
          blocks: doc.blocks,
          content: doc.plainText,
        };
        delete overrides.id;
        delete overrides.updatedAt;
        const nextPayload = articleToSavePayload(res.article, overrides);
        const diff = computeArticleDiff(res.article, nextPayload);
        return { id: res.article.id, slug: res.article.slug, ...diff };
      });
    });

  article
    .command("push <file>")
    .description("Simpan file Markdown lokal ke server (acquire lock → cek updatedAt → POST → unlock)")
    .option("--change-note <note>", "Catatan revisi")
    .option("--force-lock", "Ambil alih kunci sunting editor lain")
    .option("--ignore-conflict", "Abaikan pengecekan expectedUpdatedAt")
    .action(async (file: string, opts, cmd: Command) => {
      await runAction(cmd, "article.push", async (ctx) => {
        const doc = parseArticleMarkdown(readTextInput(file));
        const report = validateParsedArticle(doc);
        if (!report.valid) {
          throw new CliError({
            code: "VALIDATION_ERROR",
            exitCode: EXIT_CODE.VALIDATION,
            message: report.errors[0],
            issues: report.errors,
          });
        }
        const existingId = typeof doc.frontmatter.id === "string" ? doc.frontmatter.id.trim() : "";
        const localUpdatedAt =
          typeof doc.frontmatter.updatedAt === "string" ? doc.frontmatter.updatedAt.trim() : undefined;

        if (!existingId) {
          const payload: Record<string, unknown> = {
            ...doc.frontmatter,
            blocks: doc.blocks,
            content: doc.plainText,
            ...(opts.changeNote ? { changeNote: opts.changeNote } : {}),
          };
          if (!payload.aiDisclosure && ctx.config.defaultAiDisclosure) {
            payload.aiDisclosure = ctx.config.defaultAiDisclosure;
          }
          const guard = statusSafety(String(payload.status ?? "DRAFT"));
          assertSafety({
            currentMode: ctx.config.safetyMode,
            minMode: guard.minMode,
            actionLabel: "article push (create)",
            requiresConfirm: guard.requiresConfirm,
            confirmFlag: ctx.confirm,
            dryRun: ctx.dryRun,
          });
          if (ctx.dryRun) return { dryRun: true, mode: "create", payload };
          const saved = await ctx.client.request<{ article: Article }>("/api/articles", {
            method: "POST",
            body: payload,
          });
          writeFileSync(file, articleToMarkdown(saved.article), "utf8");
          return saved;
        }

        const remoteRes = await ctx.client.request<{ article: Article }>(
          `/api/articles/${encodeURIComponent(existingId)}`,
        );
        const remote = remoteRes.article;
        const overrides: Record<string, unknown> = {
          ...doc.frontmatter,
          blocks: doc.blocks,
          content: doc.plainText,
          ...(opts.changeNote ? { changeNote: opts.changeNote } : {}),
          expectedUpdatedAt: opts.ignoreConflict ? undefined : (localUpdatedAt ?? remote.updatedAt),
        };
        delete overrides.id;
        delete overrides.updatedAt;
        const nextPayload = articleToSavePayload(remote, overrides);
        const diff = computeArticleDiff(remote, nextPayload);
        const nextStatus = String(nextPayload.status ?? remote.status);
        const guard = statusSafety(nextStatus);
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: guard.minMode,
          actionLabel: `article push ${remote.id}`,
          requiresConfirm: remote.status === "PUBLISHED" ? "confirm" : guard.requiresConfirm,
          confirmFlag: ctx.confirm,
          dryRun: ctx.dryRun,
        });

        if (ctx.dryRun) {
          return { dryRun: true, mode: "update", id: remote.id, diff };
        }

        const saved = await withArticleLock(
          ctx.client,
          remote.id,
          { forceLock: Boolean(opts.forceLock) },
          () =>
            ctx.client.request<{ article: Article }>("/api/articles", {
              method: "POST",
              body: nextPayload,
            }),
        );
        writeFileSync(file, articleToMarkdown(saved.article), "utf8");
        return saved;
      });
    });

  // Status transition helpers
  const registerStatusCmd = (
    sub: string,
    desc: string,
    targetStatus: string,
    minMode: "safe" | "editorial" | "full",
    requiresConfirm?: "confirm",
  ) => {
    registerDescriptor({
      name: `article.${sub}`,
      cliPath: `article ${sub} <id>`,
      description: desc,
      category: "article",
      risk: minMode === "safe" ? "low" : minMode === "editorial" ? "high" : "destructive",
      minSafetyMode: minMode,
      requiredScopes:
        targetStatus === "IN_REVIEW"
          ? ["articles:submit_review"]
          : targetStatus === "PUBLISHED" || targetStatus === "SCHEDULED"
            ? ["articles:publish"]
            : ["articles:archive"],
      requiresConfirm,
      inputSchema: z.object({ id: z.string().min(1) }),
      execute: async (input, client, ctx) => {
        const id = String(input.id);
        assertSafety({
          currentMode: client.config.safetyMode,
          minMode,
          actionLabel: `article ${sub} ${id}`,
          requiresConfirm,
          confirmFlag: ctx.confirm,
          dryRun: ctx.dryRun,
        });
        if (ctx.dryRun) return { dryRun: true, id, status: targetStatus };
        return client.request(`/api/articles/${encodeURIComponent(id)}`, {
          method: "PATCH",
          body: { status: targetStatus },
        });
      },
    });

    article
      .command(`${sub} <id>`)
      .description(desc)
      .action(async (id: string, _opts, cmd: Command) => {
        await runAction(cmd, `article.${sub}`, async (ctx) => {
          assertSafety({
            currentMode: ctx.config.safetyMode,
            minMode,
            actionLabel: `article ${sub} ${id}`,
            requiresConfirm,
            confirmFlag: ctx.confirm,
            dryRun: ctx.dryRun,
          });
          if (ctx.dryRun) return { dryRun: true, id, status: targetStatus };
          return ctx.client.request(`/api/articles/${encodeURIComponent(id)}`, {
            method: "PATCH",
            body: { status: targetStatus },
          });
        });
      });
  };

  registerStatusCmd("submit", "Ajukan draf ke meja review (IN_REVIEW)", "IN_REVIEW", "safe");
  registerStatusCmd("publish", "Terbitkan berita ke portal publik (PUBLISHED)", "PUBLISHED", "editorial", "confirm");
  registerStatusCmd("archive", "Tarik berita ke arsip (ARCHIVED)", "ARCHIVED", "editorial", "confirm");

  article
    .command("schedule <id>")
    .description("Jadwalkan berita tayang pada waktu tertentu (ISO-8601, mis. 2026-12-20T07:00:00+07:00)")
    .requiredOption("--at <iso>", "Waktu tayang ISO-8601")
    .action(async (id: string, opts, cmd: Command) => {
      await runAction(cmd, "article.schedule", async (ctx) => {
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "editorial",
          actionLabel: `article schedule ${id}`,
          requiresConfirm: "confirm",
          confirmFlag: ctx.confirm,
          dryRun: ctx.dryRun,
        });
        if (ctx.dryRun) return { dryRun: true, id, status: "SCHEDULED", scheduledAt: opts.at };
        return ctx.client.request(`/api/articles/${encodeURIComponent(id)}`, {
          method: "PATCH",
          body: { status: "SCHEDULED", scheduledAt: opts.at },
        });
      });
    });

  article
    .command("retract <id>")
    .description("Cabut berita resmi sesuai Pedoman Dewan Pers (RETRACTED)")
    .requiredOption("--reason <text>", "Alasan resmi pencabutan")
    .action(async (id: string, opts, cmd: Command) => {
      await runAction(cmd, "article.retract", async (ctx) => {
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "full",
          actionLabel: `article retract ${id}`,
          requiresConfirm: "confirm",
          confirmFlag: ctx.confirm,
          dryRun: ctx.dryRun,
        });
        if (ctx.dryRun) return { dryRun: true, id, status: "RETRACTED", retractionReason: opts.reason };
        return ctx.client.request(`/api/articles/${encodeURIComponent(id)}`, {
          method: "PATCH",
          body: { status: "RETRACTED", retractionReason: opts.reason },
        });
      });
    });

  article
    .command("placement <id>")
    .description("Atur Berita Utama (--lead) dan Berita Kilas (--breaking)")
    .option("--lead <bool>", "true | false")
    .option("--breaking <bool>", "true | false")
    .action(async (id: string, opts, cmd: Command) => {
      await runAction(cmd, "article.placement", async (ctx) => {
        const isLead = parseBoolFlag(opts.lead);
        const isBreaking = parseBoolFlag(opts.breaking);
        if (isLead === undefined && isBreaking === undefined) {
          throw new CliError({
            code: "MISSING_OPTION",
            exitCode: EXIT_CODE.VALIDATION,
            message: "Berikan minimal --lead true|false atau --breaking true|false.",
          });
        }
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "editorial",
          actionLabel: `article placement ${id}`,
          requiresConfirm: "confirm",
          confirmFlag: ctx.confirm,
          dryRun: ctx.dryRun,
        });
        const body = {
          ...(isLead !== undefined ? { isLead } : {}),
          ...(isBreaking !== undefined ? { isBreaking } : {}),
        };
        if (ctx.dryRun) return { dryRun: true, id, ...body };
        return ctx.client.request(`/api/articles/${encodeURIComponent(id)}`, {
          method: "PATCH",
          body,
        });
      });
    });

  article
    .command("trash <id>")
    .description("Pindahkan artikel ke Tempat Sampah (soft-delete idempoten)")
    .action(async (id: string, _opts, cmd: Command) => {
      await runAction(cmd, "article.trash", async (ctx) => {
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "editorial",
          actionLabel: `article trash ${id}`,
          requiresConfirm: "confirm",
          confirmFlag: ctx.confirm,
          dryRun: ctx.dryRun,
        });
        if (ctx.dryRun) return { dryRun: true, id, action: "trash" };
        return ctx.client.request(`/api/articles/${encodeURIComponent(id)}`, { method: "DELETE" });
      });
    });

  article
    .command("restore <id>")
    .description("Pulihkan artikel dari Tempat Sampah ke DRAFT")
    .action(async (id: string, _opts, cmd: Command) => {
      await runAction(cmd, "article.restore", async (ctx) => {
        if (ctx.dryRun) return { dryRun: true, id, restoreFromTrash: true };
        return ctx.client.request(`/api/articles/${encodeURIComponent(id)}`, {
          method: "PATCH",
          body: { restoreFromTrash: true },
        });
      });
    });

  article
    .command("delete <id>")
    .description("Hapus artikel (tambahkan --permanent --confirm-id <id> untuk hapus permanen)")
    .option("--permanent", "Hapus permanen dari database & bersihkan media tak terpakai")
    .action(async (id: string, opts, cmd: Command) => {
      await runAction(cmd, "article.delete", async (ctx) => {
        const permanent = Boolean(opts.permanent);
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: permanent ? "full" : "editorial",
          actionLabel: permanent ? `article delete --permanent ${id}` : `article trash ${id}`,
          impactDescription: permanent ? "Data naskah tidak dapat dipulihkan setelah dihapus permanen." : undefined,
          requiresConfirm: permanent ? "confirm-id" : "confirm",
          confirmFlag: ctx.confirm,
          confirmIdFlag: ctx.confirmId,
          targetId: id,
          dryRun: ctx.dryRun,
        });
        if (ctx.dryRun) return { dryRun: true, id, permanent };
        return ctx.client.request(`/api/articles/${encodeURIComponent(id)}`, {
          method: "DELETE",
          query: permanent ? { permanent: "1" } : undefined,
        });
      });
    });

  for (const action of ["lock", "unlock", "force-lock"] as const) {
    const lockAction = action === "force-lock" ? "force_lock" : action;
    article
      .command(`${action} <id>`)
      .description(`Kelola kunci sunting kolaboratif (${action})`)
      .action(async (id: string, _opts, cmd: Command) => {
        await runAction(cmd, `article.${action}`, async (ctx) => {
          if (action === "force-lock") {
            assertSafety({
              currentMode: ctx.config.safetyMode,
              minMode: "editorial",
              actionLabel: `article force-lock ${id}`,
              requiresConfirm: "confirm",
              confirmFlag: ctx.confirm,
              dryRun: ctx.dryRun,
            });
          }
          if (ctx.dryRun) return { dryRun: true, id, lockAction };
          return ctx.client.request(`/api/articles/${encodeURIComponent(id)}`, {
            method: "PATCH",
            body: { lockAction },
          });
        });
      });
  }

  // Notes
  const noteCmd = article.command("note").description("Catatan internal redaksi");
  noteCmd
    .command("add <articleId>")
    .description("Tambah catatan internal redaksi pada artikel")
    .requiredOption("--message <text>", "Isi catatan")
    .action(async (articleId: string, opts, cmd: Command) => {
      await runAction(cmd, "article.note.add", async (ctx) => {
        if (ctx.dryRun) return { dryRun: true, articleId, message: opts.message };
        return ctx.client.request(`/api/articles/${encodeURIComponent(articleId)}/notes`, {
          method: "POST",
          body: { message: opts.message },
        });
      });
    });

  // Revisions
  const revCmd = article.command("revision").description("Riwayat versi & pemulihan revisi");
  revCmd
    .command("list <articleId>")
    .description("Lihat riwayat revisi artikel")
    .action(async (articleId: string, _opts, cmd: Command) => {
      await runAction(cmd, "article.revision.list", async (ctx) =>
        ctx.client.request(`/api/articles/${encodeURIComponent(articleId)}/revisions`),
      );
    });
  revCmd
    .command("restore <articleId>")
    .description("Pulihkan artikel ke revisi tertentu")
    .requiredOption("--revision-id <revId>", "ID revisi")
    .action(async (articleId: string, opts, cmd: Command) => {
      await runAction(cmd, "article.revision.restore", async (ctx) => {
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "editorial",
          actionLabel: `article revision restore ${articleId}`,
          requiresConfirm: "confirm",
          confirmFlag: ctx.confirm,
          dryRun: ctx.dryRun,
        });
        if (ctx.dryRun) return { dryRun: true, articleId, revisionId: opts.revisionId };
        return ctx.client.request(`/api/articles/${encodeURIComponent(articleId)}/revisions`, {
          method: "POST",
          body: { revisionId: opts.revisionId },
        });
      });
    });

  // Corrections
  const corrCmd = article.command("correction").description("Catatan ralat, pembaruan, & hak jawab");
  corrCmd
    .command("list <articleId>")
    .description("Lihat daftar ralat/hak jawab artikel")
    .action(async (articleId: string, _opts, cmd: Command) => {
      await runAction(cmd, "article.correction.list", async (ctx) =>
        ctx.client.request(`/api/articles/${encodeURIComponent(articleId)}/corrections`),
      );
    });
  corrCmd
    .command("add <articleId>")
    .description("Tambah catatan UPDATE | CORRECTION | RIGHT_OF_REPLY")
    .requiredOption("--summary <text>", "Isi keterangan ralat/pembaruan (min 10 karakter)")
    .option("--type <type>", "UPDATE | CORRECTION | RIGHT_OF_REPLY", "CORRECTION")
    .option("--linked-article-id <id>", "ID artikel terkait (opsional)")
    .action(async (articleId: string, opts, cmd: Command) => {
      await runAction(cmd, "article.correction.add", async (ctx) => {
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "editorial",
          actionLabel: `article correction add ${articleId}`,
          requiresConfirm: "confirm",
          confirmFlag: ctx.confirm,
          dryRun: ctx.dryRun,
        });
        const body = {
          type: opts.type,
          summary: opts.summary,
          ...(opts.linkedArticleId ? { linkedArticleId: opts.linkedArticleId } : {}),
        };
        if (ctx.dryRun) return { dryRun: true, articleId, ...body };
        return ctx.client.request(`/api/articles/${encodeURIComponent(articleId)}/corrections`, {
          method: "POST",
          body,
        });
      });
    });
  corrCmd
    .command("delete <articleId>")
    .description("Hapus catatan ralat/hak jawab")
    .requiredOption("--correction-id <id>", "ID catatan")
    .action(async (articleId: string, opts, cmd: Command) => {
      await runAction(cmd, "article.correction.delete", async (ctx) => {
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "editorial",
          actionLabel: `article correction delete ${articleId}`,
          requiresConfirm: "confirm",
          confirmFlag: ctx.confirm,
          dryRun: ctx.dryRun,
        });
        if (ctx.dryRun) return { dryRun: true, articleId, correctionId: opts.correctionId };
        return ctx.client.request(`/api/articles/${encodeURIComponent(articleId)}/corrections`, {
          method: "DELETE",
          query: { correctionId: opts.correctionId },
        });
      });
    });
}
