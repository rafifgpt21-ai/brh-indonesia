import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import type { Command } from "commander";
import { z } from "zod";
import { CliError, EXIT_CODE } from "../errors.js";
import { formatBytes } from "../io.js";
import { registerDescriptor } from "../registry.js";
import { assertSafety } from "../safety.js";
import { runAction } from "../runtime.js";

const EXT_TO_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".jpe": "image/jpeg",
  ".jfif": "image/jpeg",
  ".pjpeg": "image/jpeg",
  ".pjp": "image/jpeg",
  ".png": "image/png",
  ".apng": "image/apng",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".avifs": "image/avif",
  ".heic": "image/heic",
  ".heif": "image/heif",
  ".hif": "image/heif",
  ".gif": "image/gif",
  ".tif": "image/tiff",
  ".tiff": "image/tiff",
  ".bmp": "image/bmp",
  ".dib": "image/bmp",
  ".svg": "image/svg+xml",
  ".svgz": "image/svg+xml",
  ".ico": "image/x-icon",
  ".cur": "image/x-icon",
  ".psd": "image/vnd.adobe.photoshop",
  ".tga": "image/x-tga",
  ".qoi": "image/qoi",
  ".ppm": "image/x-portable-pixmap",
  ".pgm": "image/x-portable-graymap",
  ".pbm": "image/x-portable-bitmap",
  ".pnm": "image/x-portable-anymap",
  ".pdf": "application/pdf",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".webm": "audio/webm",
};

const MAX_BYTES: Record<string, number> = {
  avatar: 20 * 1024 * 1024,
  image: 20 * 1024 * 1024,
  cover: 20 * 1024 * 1024,
  banner: 20 * 1024 * 1024,
  pdf: 20 * 1024 * 1024,
  audio: 25 * 1024 * 1024,
};

export function registerMediaCommands(program: Command): void {
  const media = program.command("media").description("Kelola Pustaka Media / DAM (Cloudflare R2)");

  registerDescriptor({
    name: "media.list",
    cliPath: "media list",
    description: "Cari aset media di galeri DAM beserta jumlah pemakaiannya.",
    category: "media",
    risk: "read",
    minSafetyMode: "safe",
    requiredScopes: ["studio:read"],
    inputSchema: z.object({
      q: z.string().optional(),
      kind: z.enum(["cover", "image", "pdf", "audio", "banner"]).optional(),
      folder: z.string().optional(),
    }),
    execute: async (input, client) =>
      client.request("/api/media/assets", {
        query: {
          q: input.q as string | undefined,
          kind: input.kind as string | undefined,
          folder: input.folder as string | undefined,
        },
      }),
  });

  media
    .command("upload <file>")
    .description("Unggah gambar, cover, PDF, audio, banner, atau avatar ke DAM R2")
    .option("--kind <kind>", "image | cover | pdf | audio | banner | avatar", "image")
    .option("--folder <folder>", "Folder galeri", "Umum")
    .option("--caption <text>", "Keterangan media")
    .option("--credit <text>", "Kredit fotografer/sumber", "BRH Indonesia")
    .option("--width <px>", "Lebar gambar (opsional)")
    .option("--height <px>", "Tinggi gambar (opsional)")
    .action(async (filePath: string, opts, cmd: Command) => {
      await runAction(cmd, "media.upload", async (ctx) => {
        const kind = String(opts.kind || "image");
        if (!Object.prototype.hasOwnProperty.call(MAX_BYTES, kind)) {
          throw new CliError({
            code: "INVALID_KIND",
            exitCode: EXIT_CODE.VALIDATION,
            message: `Jenis media "${kind}" tidak valid. Pilih: image, cover, pdf, audio, banner, avatar.`,
          });
        }
        let stat;
        try {
          stat = statSync(filePath);
        } catch {
          throw new CliError({
            code: "FILE_NOT_FOUND",
            exitCode: EXIT_CODE.NOT_FOUND,
            message: `File "${filePath}" tidak ditemukan.`,
          });
        }
        const limit = MAX_BYTES[kind];
        if (stat.size > limit) {
          throw new CliError({
            code: "FILE_TOO_LARGE",
            exitCode: EXIT_CODE.VALIDATION,
            message: `Ukuran file (${formatBytes(stat.size)}) melebihi batas ${formatBytes(limit)} untuk jenis "${kind}".`,
          });
        }
        const ext = path.extname(filePath).toLowerCase();
        const mime = EXT_TO_MIME[ext];
        if (!mime) {
          throw new CliError({
            code: "UNSUPPORTED_FILE",
            exitCode: EXIT_CODE.VALIDATION,
            message: `Ekstensi file "${ext}" tidak didukung.`,
          });
        }

        const fileName = path.basename(filePath);
        if (ctx.dryRun) {
          return { dryRun: true, fileName, kind, mime, size: stat.size, folder: opts.folder };
        }

        const buf = readFileSync(filePath);
        const formData = new FormData();
        formData.append("file", new Blob([buf], { type: mime }), fileName);
        formData.append("kind", kind);
        if (opts.folder) formData.append("folder", opts.folder);
        if (opts.caption) formData.append("caption", opts.caption);
        if (opts.credit) formData.append("credit", opts.credit);
        if (opts.width) formData.append("width", String(opts.width));
        if (opts.height) formData.append("height", String(opts.height));

        return ctx.client.request("/api/media/upload", {
          method: "POST",
          formData,
          timeoutMs: 60_000,
        });
      });
    });

  media
    .command("list")
    .description("Cari aset media di galeri DAM")
    .option("--q <query>", "Kata kunci")
    .option("--kind <kind>", "cover | image | pdf | audio | banner")
    .option("--folder <folder>", "Filter folder")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "media.list", async (ctx) =>
        ctx.client.request("/api/media/assets", {
          query: { q: opts.q, kind: opts.kind, folder: opts.folder },
        }),
      );
    });

  media
    .command("update <id>")
    .description("Perbarui metadata aset media (altText, caption, credit, focal, lisensi)")
    .option("--alt-text <text>", "Teks alternatif")
    .option("--caption <text>", "Keterangan")
    .option("--credit <text>", "Kredit sumber")
    .option("--folder <folder>", "Folder")
    .option("--focal-x <n>", "Titik fokus X (0-100)")
    .option("--focal-y <n>", "Titik fokus Y (0-100)")
    .option("--apply-focal", "Terapkan titik fokus ke artikel yang memakai gambar ini")
    .option("--license-type <type>", "ORIGINAL | AGENCY | CONTRIBUTOR | PUBLIC_DOMAIN")
    .option("--license-expires <iso>", "Tanggal kedaluwarsa lisensi")
    .action(async (id: string, opts, cmd: Command) => {
      await runAction(cmd, "media.update", async (ctx) => {
        const body: Record<string, unknown> = { id };
        if (opts.altText !== undefined) body.altText = opts.altText;
        if (opts.caption !== undefined) body.caption = opts.caption;
        if (opts.credit !== undefined) body.credit = opts.credit;
        if (opts.folder !== undefined) body.folder = opts.folder;
        if (opts.focalX !== undefined) body.focalX = Number(opts.focalX);
        if (opts.focalY !== undefined) body.focalY = Number(opts.focalY);
        if (opts.applyFocal) body.applyFocalToArticles = true;
        if (opts.licenseType !== undefined) body.licenseType = opts.licenseType;
        if (opts.licenseExpires !== undefined) body.licenseExpiresAt = opts.licenseExpires || null;
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/media/assets", { method: "PATCH", body });
      });
    });

  media
    .command("delete <id>")
    .description("Hapus aset media dari DAM (menolak 409 jika masih dipakai kecuali --force)")
    .option("--force", "Hapus paksa meski sedang dipakai artikel")
    .action(async (id: string, opts, cmd: Command) => {
      await runAction(cmd, "media.delete", async (ctx) => {
        const force = Boolean(opts.force);
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: force ? "full" : "editorial",
          actionLabel: force ? `media delete --force ${id}` : `media delete ${id}`,
          requiresConfirm: force ? "confirm-id" : "confirm",
          confirmFlag: ctx.confirm,
          confirmIdFlag: ctx.confirmId,
          targetId: id,
          dryRun: ctx.dryRun,
        });
        if (ctx.dryRun) return { dryRun: true, id, force };
        return ctx.client.request("/api/media/assets", {
          method: "DELETE",
          query: { id, ...(force ? { force: "1" } : {}) },
        });
      });
    });
}
