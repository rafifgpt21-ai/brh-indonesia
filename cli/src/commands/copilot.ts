import type { Command } from "commander";
import { z } from "zod";
import { blocksToPlainText } from "../../../src/lib/article-blocks.js";
import type { Article } from "../../../src/lib/news-types.js";
import { parseArticleMarkdown } from "../content/markdown-codec.js";
import { CliError, EXIT_CODE } from "../errors.js";
import { readTextInput } from "../io.js";
import { registerDescriptor } from "../registry.js";
import { runAction, type RunContext } from "../runtime.js";

const TASKS = [
  { cmd: "takeaways", task: "takeaways", desc: "Hasilkan 3 poin intisari berita" },
  { cmd: "headlines", task: "headlines", desc: "Sarankan 3 alternatif judul optimal SEO/Discover" },
  { cmd: "tags", task: "tags", desc: "Sarankan 5 topik/tag relevan" },
  { cmd: "eyd", task: "eyd_check", desc: "Pemeriksaan ejaan KBBI/EYD V & keterbacaan" },
  { cmd: "summary", task: "summary", desc: "Ringkasan 1 kalimat padat (120-180 karakter)" },
] as const;

async function resolveCopilotPayload(
  ctx: RunContext,
  opts: { fromMarkdown?: string; article?: string; text?: string; title?: string; summary?: string; category?: string },
): Promise<{ title: string; summary: string; plainText: string; category: string }> {
  if (opts.article) {
    const res = await ctx.client.request<{ article: Article }>(
      `/api/articles/${encodeURIComponent(opts.article)}`,
    );
    const a = res.article;
    return {
      title: opts.title ?? a.title ?? "",
      summary: opts.summary ?? a.summary ?? "",
      plainText: blocksToPlainText(a.blocks ?? []) || a.content || "",
      category: opts.category ?? a.category ?? "Nasional",
    };
  }
  if (opts.fromMarkdown) {
    const doc = parseArticleMarkdown(readTextInput(opts.fromMarkdown));
    return {
      title: opts.title ?? String(doc.frontmatter.title ?? ""),
      summary: opts.summary ?? String(doc.frontmatter.summary ?? ""),
      plainText: doc.plainText,
      category: opts.category ?? String(doc.frontmatter.category ?? "Nasional"),
    };
  }
  if (opts.text) {
    return {
      title: opts.title ?? "",
      summary: opts.summary ?? "",
      plainText: opts.text,
      category: opts.category ?? "Nasional",
    };
  }
  if (!process.stdin.isTTY) {
    return {
      title: opts.title ?? "",
      summary: opts.summary ?? "",
      plainText: readTextInput("-"),
      category: opts.category ?? "Nasional",
    };
  }
  throw new CliError({
    code: "MISSING_INPUT",
    exitCode: EXIT_CODE.VALIDATION,
    message: "Sertakan --from-markdown <file>, --article <id|slug>, --text <teks>, atau kirim via stdin.",
  });
}

export function registerCopilotCommands(program: Command): void {
  const copilot = program.command("copilot").description("Asisten AI Redaksi (EYD, judul, tag, intisari, ringkasan)");

  for (const t of TASKS) {
    registerDescriptor({
      name: `copilot.${t.cmd}`,
      cliPath: `copilot ${t.cmd}`,
      description: t.desc,
      category: "copilot",
      risk: "read",
      minSafetyMode: "safe",
      requiredScopes: ["copilot:use"],
      inputSchema: z.object({
        title: z.string().optional(),
        summary: z.string().optional(),
        plainText: z.string().optional(),
        category: z.string().optional(),
      }),
      execute: async (input, client) =>
        client.request("/api/ai/copilot", {
          method: "POST",
          body: {
            task: t.task,
            title: String(input.title ?? ""),
            summary: String(input.summary ?? ""),
            plainText: String(input.plainText ?? ""),
            category: String(input.category ?? "Nasional"),
          },
        }),
    });

    copilot
      .command(t.cmd)
      .description(t.desc)
      .option("--from-markdown <file>", "Baca dari file Markdown")
      .option("--article <idOrSlug>", "Ambil isi dari artikel di server")
      .option("--text <text>", "Teks mentah langsung")
      .option("--title <title>", "Judul (opsional)")
      .option("--summary <summary>", "Ringkasan (opsional)")
      .option("--category <name>", "Rubrik (opsional)")
      .action(async (opts, cmd: Command) => {
        await runAction(cmd, `copilot.${t.cmd}`, async (ctx) => {
          const payload = await resolveCopilotPayload(ctx, opts);
          return ctx.client.request("/api/ai/copilot", {
            method: "POST",
            body: { task: t.task, ...payload },
          });
        });
      });
  }
}
