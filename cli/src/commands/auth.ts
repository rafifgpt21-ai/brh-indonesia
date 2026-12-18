import { createInterface } from "node:readline/promises";
import type { Command } from "commander";
import { z } from "zod";
import {
  getConfigPath,
  isProductionUrl,
  loadConfigFile,
  normalizeBaseUrl,
  saveConfigFile,
  upsertProfile,
} from "../config.js";
import { CliError, EXIT_CODE } from "../errors.js";
import { parseCsv } from "../io.js";
import { maskToken } from "../output.js";
import { TOKEN_PRESET_LIST, isValidTokenPreset, type SafetyMode } from "../presets.js";
import { registerDescriptor } from "../registry.js";
import { assertSafety } from "../safety.js";
import { runAction } from "../runtime.js";

export function registerAuthCommands(program: Command): void {
  const auth = program.command("auth").description("Autentikasi, sesi, & profil akun");

  registerDescriptor({
    name: "auth.whoami",
    cliPath: "auth whoami",
    description: "Tampilkan akun aktif, peran, tipe auth, izin efektif, dan scope token.",
    category: "auth",
    risk: "read",
    minSafetyMode: "safe",
    requiredScopes: [],
    inputSchema: z.object({}),
    execute: async (_input, client) => client.request("/api/auth/me"),
  });

  auth
    .command("login")
    .description("Masuk dengan email/username & sandi (mendukung 2FA)")
    .option("--identifier <id>", "Email atau username")
    .option("--password <pass>", "Kata sandi (jika kosong akan diminta interaktif)")
    .option("--totp <code>", "Kode 2FA (6 digit)")
    .option("--url <url>", "Alamat server")
    .option("--profile <name>", "Nama profil untuk menyimpan sesi")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "auth.login", async (ctx) => {
        const baseUrl = normalizeBaseUrl(opts.url || ctx.config.baseUrl);
        let identifier = (opts.identifier || "").trim();
        let password = (opts.password || "").trim();
        let totpCode = (opts.totp || "").trim() || undefined;

        if ((!identifier || !password) && process.stdin.isTTY) {
          const rl = createInterface({ input: process.stdin, output: process.stderr });
          try {
            if (!identifier) identifier = (await rl.question("Email/username: ")).trim();
            if (!password) password = (await rl.question("Kata sandi: ")).trim();
          } finally {
            rl.close();
          }
        }
        if (!identifier || !password) {
          throw new CliError({
            code: "MISSING_CREDENTIALS",
            exitCode: EXIT_CODE.VALIDATION,
            message: "Email/username dan kata sandi wajib diisi.",
          });
        }

        let res = await ctx.client.loginWithCookie({ identifier, password, totpCode });
        if (res.requiresTotp && !totpCode) {
          if (!process.stdin.isTTY) {
            throw new CliError({
              code: "TOTP_REQUIRED",
              exitCode: EXIT_CODE.AUTH,
              message: "Akun ini mengaktifkan 2FA. Sertakan --totp <kode>.",
            });
          }
          const rl = createInterface({ input: process.stdin, output: process.stderr });
          try {
            totpCode = (await rl.question("Kode 2FA (6 digit): ")).trim();
          } finally {
            rl.close();
          }
          res = await ctx.client.loginWithCookie({ identifier, password, totpCode });
        }

        if (!res.sessionCookie) {
          throw new CliError({
            code: "LOGIN_FAILED",
            exitCode: EXIT_CODE.AUTH,
            message: "Login gagal atau cookie sesi tidak dikembalikan server.",
          });
        }

        const profileName = opts.profile || ctx.global.profile || (isProductionUrl(baseUrl) ? "prod" : "local");
        upsertProfile(
          profileName,
          {
            baseUrl,
            cookie: res.sessionCookie,
            safetyMode: ctx.config.safetyMode,
            production: isProductionUrl(baseUrl),
            accountName: typeof res.account.name === "string" ? res.account.name : undefined,
          },
          true,
        );

        return {
          profile: profileName,
          baseUrl,
          account: {
            id: res.account.id,
            name: res.account.name,
            username: res.account.username,
            role: res.account.role,
          },
        };
      });
    });

  auth
    .command("token-set <token>")
    .description("Simpan BRHID_API_TOKEN ke profil lokal (izin file 0600)")
    .option("--url <url>", "Alamat server")
    .option("--profile <name>", "Nama profil")
    .option("--safety <mode>", "Mode keselamatan: safe | editorial | full")
    .action(async (token: string, opts, cmd: Command) => {
      await runAction(cmd, "auth.token-set", async (ctx) => {
        if (!token.trim().startsWith("brhid_sk_")) {
          throw new CliError({
            code: "INVALID_TOKEN_FORMAT",
            exitCode: EXIT_CODE.VALIDATION,
            message: "Token harus diawali `brhid_sk_`.",
          });
        }
        const baseUrl = normalizeBaseUrl(opts.url || ctx.config.baseUrl);
        const profileName = opts.profile || ctx.global.profile || (isProductionUrl(baseUrl) ? "prod" : "local");
        const rawSafety = opts.safety || ctx.global.safety;
        const safetyMode: SafetyMode =
          rawSafety === "safe" || rawSafety === "editorial" || rawSafety === "full"
            ? rawSafety
            : ctx.config.safetyMode;

        upsertProfile(
          profileName,
          {
            baseUrl,
            token: token.trim(),
            safetyMode,
            production: isProductionUrl(baseUrl),
          },
          true,
        );
        return {
          profile: profileName,
          baseUrl,
          tokenPrefix: maskToken(token.trim()),
          safetyMode,
          configPath: getConfigPath(),
        };
      });
    });

  auth
    .command("whoami")
    .description("Tampilkan akun aktif, peran, tipe auth, & izin efektif")
    .action(async (_opts, cmd: Command) => {
      await runAction(cmd, "auth.whoami", async (ctx) => {
        return ctx.client.request("/api/auth/me");
      });
    });

  auth
    .command("logout")
    .description("Keluar dari sesi aktif dan hapus kredensial profil lokal")
    .action(async (_opts, cmd: Command) => {
      await runAction(cmd, "auth.logout", async (ctx) => {
        if (ctx.config.cookie) {
          await ctx.client.request("/api/auth/logout", { method: "POST" }).catch(() => {});
        }
        const cfg = loadConfigFile();
        if (cfg.profiles[ctx.config.profileName]) {
          delete cfg.profiles[ctx.config.profileName].cookie;
          delete cfg.profiles[ctx.config.profileName].token;
          saveConfigFile(cfg);
        }
        return { loggedOut: true, profile: ctx.config.profileName };
      });
    });

  const sessions = auth.command("sessions").description("Pantau & cabut sesi perangkat");
  sessions
    .command("list")
    .description("Lihat sesi aktif akun Anda")
    .action(async (_opts, cmd: Command) => {
      await runAction(cmd, "auth.sessions.list", async (ctx) =>
        ctx.client.request("/api/account/sessions"),
      );
    });
  sessions
    .command("revoke [id]")
    .description("Cabut satu sesi atau semua sesi lain (--all-others)")
    .option("--all-others", "Cabut semua sesi perangkat lain")
    .action(async (id: string | undefined, opts, cmd: Command) => {
      await runAction(cmd, "auth.sessions.revoke", async (ctx) => {
        if (opts.allOthers) {
          return ctx.client.request("/api/account/sessions", {
            method: "DELETE",
            query: { allOthers: "true" },
          });
        }
        if (!id) {
          throw new CliError({
            code: "MISSING_ID",
            exitCode: EXIT_CODE.VALIDATION,
            message: "Berikan ID sesi atau gunakan --all-others.",
          });
        }
        return ctx.client.request("/api/account/sessions", {
          method: "DELETE",
          query: { id },
        });
      });
    });

  const profileSub = auth.command("profile").description("Ubah profil akun sendiri");
  profileSub
    .command("update")
    .description("Perbarui biodata akun aktif")
    .requiredOption("--name <name>", "Nama lengkap")
    .requiredOption("--username <username>", "Username")
    .requiredOption("--email <email>", "Email")
    .requiredOption("--desk <desk>", "Desk / rubrik")
    .requiredOption("--job-title <title>", "Jabatan")
    .option("--phone <phone>", "Nomor telepon")
    .option("--bio <bio>", "Biografi singkat")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "auth.profile.update", async (ctx) => {
        const body = {
          name: opts.name,
          username: opts.username,
          email: opts.email,
          desk: opts.desk,
          jobTitle: opts.jobTitle,
          ...(opts.phone !== undefined ? { phone: opts.phone } : {}),
          ...(opts.bio !== undefined ? { bio: opts.bio } : {}),
        };
        if (ctx.dryRun) return { dryRun: true, payload: body };
        return ctx.client.request("/api/account/profile", { method: "PATCH", body });
      });
    });

  // `brhid token list|create|update|revoke|delete|presets`
  const tokenCmd = program.command("token").description("Kelola kunci akses API & AI agent");

  tokenCmd
    .command("presets")
    .description("Lihat 5 preset kunci siap pakai")
    .action(async (_opts, cmd: Command) => {
      await runAction(cmd, "token.presets", async () => ({
        presets: TOKEN_PRESET_LIST.map((p) => ({
          id: p.id,
          label: p.label,
          safetyMode: p.safetyMode,
          scopeCount: p.scopes.length,
          summary: p.summary,
          cannotDo: p.cannotDo,
        })),
      }));
    });

  tokenCmd
    .command("list")
    .description("Lihat semua kunci akses API & agen")
    .action(async (_opts, cmd: Command) => {
      await runAction(cmd, "token.list", async (ctx) => ctx.client.request("/api/tokens"));
    });

  tokenCmd
    .command("create")
    .description("Buat kunci akses baru dengan preset aman")
    .requiredOption("--name <name>", "Nama kunci (mis. Asisten Reporter)")
    .option("--preset <preset>", "Preset: reporter | editor | moderator | analyst | admin", "reporter")
    .option("--scopes <csv>", "Daftar scope kustom dipisah koma (menimpa preset)")
    .option("--account-id <id>", "ID akun pemilik kunci (default: akun sendiri)")
    .option("--agent-name <name>", "Label agen di Jejak Audit")
    .option("--expires-days <n>", "Masa berlaku dalam hari")
    .action(async (opts, cmd: Command) => {
      await runAction(
        cmd,
        "token.create",
        async (ctx) => {
          const scopes = parseCsv(opts.scopes);
          if (!scopes && opts.preset && !isValidTokenPreset(opts.preset)) {
            throw new CliError({
              code: "INVALID_PRESET",
              exitCode: EXIT_CODE.VALIDATION,
              message: `Preset "${opts.preset}" tidak dikenal. Pilih: reporter, editor, moderator, analyst, admin.`,
            });
          }
          assertSafety({
            currentMode: ctx.config.safetyMode,
            minMode: "editorial",
            actionLabel: "token create",
            requiresConfirm: "confirm",
            confirmFlag: ctx.confirm,
            dryRun: ctx.dryRun,
          });
          const body = {
            name: opts.name,
            preset: scopes ? "custom" : opts.preset,
            ...(scopes ? { scopes } : {}),
            ...(opts.accountId ? { accountId: opts.accountId } : {}),
            ...(opts.agentName ? { agentName: opts.agentName } : {}),
            ...(opts.expiresDays ? { expiresInDays: Number(opts.expiresDays) } : {}),
          };
          if (ctx.dryRun) return { dryRun: true, payload: body };
          const res = await ctx.client.request<Record<string, unknown>>("/api/tokens", {
            method: "POST",
            body,
          });
          ctx.warnings.push("Simpan `rawToken` sekarang — nilai ini tidak dapat dilihat lagi.");
          return res;
        },
        { allowRawToken: true },
      );
    });

  tokenCmd
    .command("revoke <id>")
    .description("Cabut kunci akses agar tidak bisa dipakai lagi")
    .option("--permanent", "Hapus permanen dari database")
    .action(async (id: string, opts, cmd: Command) => {
      await runAction(cmd, "token.revoke", async (ctx) => {
        assertSafety({
          currentMode: ctx.config.safetyMode,
          minMode: "editorial",
          actionLabel: opts.permanent ? "token delete --permanent" : "token revoke",
          requiresConfirm: opts.permanent ? "confirm-id" : "confirm",
          confirmFlag: ctx.confirm,
          confirmIdFlag: ctx.confirmId,
          targetId: id,
          dryRun: ctx.dryRun,
        });
        if (ctx.dryRun) return { dryRun: true, id, permanent: Boolean(opts.permanent) };
        return ctx.client.request(`/api/tokens/${encodeURIComponent(id)}`, {
          method: "DELETE",
          query: opts.permanent ? { permanent: "1" } : undefined,
        });
      });
    });
}
