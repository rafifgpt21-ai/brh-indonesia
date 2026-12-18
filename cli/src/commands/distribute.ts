import type { Command } from "commander";
import { parseCsv, readJsonInput } from "../io.js";
import { assertSafety } from "../safety.js";
import { runAction } from "../runtime.js";

export function registerDistributeCommands(program: Command): void {
  // newsletter
  const nl = program.command("newsletter").description("Kelola buletin email & pelanggan (Resend)");
  nl.command("list").action(async (_opts, cmd: Command) => {
    await runAction(cmd, "newsletter.list", async (ctx) => ctx.client.request("/api/newsletter"));
  });
  nl.command("save-draft")
    .description("Simpan draf kampanye buletin")
    .option("--from-json <file>", "Payload JSON")
    .option("--id <id>", "ID kampanye (jika update)")
    .option("--subject <text>", "Subjek email")
    .option("--preview-text <text>", "Teks pratinjau")
    .option("--intro-html <html>", "HTML pengantar")
    .option("--article-ids <csv>", "ID artikel yang disertakan (dipisah koma)")
    .option("--channel <ch>", "Kanal buletin", "daily")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "newsletter.save-draft", async (ctx) => {
        const body: Record<string, unknown> = {
          ...(opts.fromJson ? readJsonInput(opts.fromJson) : {}),
          action: "save_campaign",
        };
        if (opts.id) body.id = opts.id;
        if (opts.subject) body.subject = opts.subject;
        if (opts.previewText !== undefined) body.previewText = opts.previewText;
        if (opts.introHtml !== undefined) body.introHtml = opts.introHtml;
        if (opts.articleIds) body.articleIds = parseCsv(opts.articleIds);
        if (opts.channel && !body.channel) body.channel = opts.channel;
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/newsletter", { method: "POST", body });
      });
    });
  nl.command("send")
    .description("Kirim email massal buletin ke seluruh pelanggan aktif")
    .option("--from-json <file>", "Payload JSON")
    .option("--id <id>", "ID kampanye draf")
    .option("--subject <text>", "Subjek email")
    .option("--preview-text <text>", "Teks pratinjau")
    .option("--intro-html <html>", "HTML pengantar")
    .option("--article-ids <csv>", "ID artikel (dipisah koma)")
    .option("--channel <ch>", "Kanal buletin", "daily")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "newsletter.send", async (ctx) => {
        let recipientHint = "";
        try {
          const info = await ctx.client.request<{ subscriberCount?: number }>("/api/newsletter");
          if (typeof info.subscriberCount === "number") {
            recipientHint = `Akan mengirim email ke ${info.subscriberCount} pelanggan aktif.`;
          }
        } catch {
          // ignore
        }
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "full",
          actionLabel: "newsletter send",
          impactDescription: recipientHint,
          requiresConfirm: "confirm",
          confirmFlag: ctx.confirm,
          dryRun: ctx.dryRun,
        });
        const body: Record<string, unknown> = {
          ...(opts.fromJson ? readJsonInput(opts.fromJson) : {}),
          action: "send_campaign",
        };
        if (opts.id) body.id = opts.id;
        if (opts.subject) body.subject = opts.subject;
        if (opts.previewText !== undefined) body.previewText = opts.previewText;
        if (opts.introHtml !== undefined) body.introHtml = opts.introHtml;
        if (opts.articleIds) body.articleIds = parseCsv(opts.articleIds);
        if (opts.channel && !body.channel) body.channel = opts.channel;
        if (ctx.dryRun) return { dryRun: true, impact: recipientHint, payload: body };
        return ctx.client.request("/api/newsletter", { method: "POST", body });
      });
    });

  // push
  const push = program.command("push").description("Kelola notifikasi kilas (Web Push)");
  push.command("list").action(async (_opts, cmd: Command) => {
    await runAction(cmd, "push.list", async (ctx) => ctx.client.request("/api/push"));
  });
  push
    .command("send")
    .description("Kirim notifikasi kilas ke seluruh perangkat terdaftar")
    .requiredOption("--title <text>", "Judul notifikasi")
    .requiredOption("--body <text>", "Isi notifikasi")
    .option("--url <url>", "URL tujuan saat diklik", "/")
    .option("--topic <topic>", "Topik notifikasi", "breaking")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "push.send", async (ctx) => {
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "full",
          actionLabel: "push send",
          impactDescription: "Mengirim notifikasi langsung ke seluruh perangkat pelanggan.",
          requiresConfirm: "confirm",
          confirmFlag: ctx.confirm,
          dryRun: ctx.dryRun,
        });
        const body = {
          action: "broadcast",
          title: opts.title,
          body: opts.body,
          url: opts.url,
          topic: opts.topic,
        };
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/push", { method: "POST", body });
      });
    });

  // cron
  const cron = program.command("cron").description("Jalankan tugas penjadwalan & pemeliharaan");
  cron
    .command("tick")
    .description("Terbitkan artikel terjadwal jatuh tempo, arsipkan kedaluwarsa, bersihkan sampah > 30 hari")
    .option("--secret <secret>", "Opsional CRON_SECRET jika tidak memakai token/sesi")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "cron.tick", async (ctx) => {
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "editorial",
          actionLabel: "cron tick",
          dryRun: ctx.dryRun,
        });
        if (ctx.dryRun) return { dryRun: true, action: "publish-tick" };
        return ctx.client.request("/api/cron/publish-tick", {
          method: "POST",
          headers: opts.secret ? { "x-cron-secret": opts.secret } : undefined,
        });
      });
    });
}
