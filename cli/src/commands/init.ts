import { createInterface } from "node:readline/promises";
import type { Command } from "commander";
import { BrhidClient } from "../client.js";
import {
  getConfigPath,
  isProductionUrl,
  loadConfigFile,
  normalizeBaseUrl,
  removeProfile,
  setActiveProfile,
  upsertProfile,
} from "../config.js";
import { CliError, EXIT_CODE } from "../errors.js";
import { emitError, emitSuccess, maskToken, resolveOutputFormat } from "../output.js";
import {
  TOKEN_PRESET_LIST,
  isValidTokenPreset,
  resolveDefaultSafetyMode,
  type SafetyMode,
  type TokenPresetId,
} from "../presets.js";
import { runAction } from "../runtime.js";

function isInteractive(): boolean {
  return Boolean(process.stdin.isTTY && process.stderr.isTTY);
}

async function promptLine(
  rl: ReturnType<typeof createInterface>,
  question: string,
  defaultValue?: string,
): Promise<string> {
  const suffix = defaultValue !== undefined && defaultValue !== "" ? ` [${defaultValue}]` : "";
  const answer = await rl.question(`${question}${suffix}: `);
  const trimmed = answer.trim();
  return trimmed.length > 0 ? trimmed : (defaultValue ?? "");
}

async function verifyConnectionAndAuth(
  baseUrl: string,
  auth: { token?: string; cookie?: string },
): Promise<{
  health: Record<string, unknown> | null;
  me: Record<string, unknown>;
}> {
  const client = new BrhidClient({
    profileName: "init",
    baseUrl,
    token: auth.token,
    cookie: auth.cookie,
    safetyMode: "safe",
    production: isProductionUrl(baseUrl),
    source: "flag",
  });

  let health: Record<string, unknown> | null = null;
  try {
    health = await client.request("/api/health", { skipAuth: true, retries: 0, timeoutMs: 8000 });
  } catch {
    health = null;
  }

  const me = await client.request<Record<string, unknown>>("/api/auth/me", {
    retries: 0,
    timeoutMs: 10000,
  });

  if (!me.authenticated) {
    throw new CliError({
      code: "UNAUTHORIZED",
      httpStatus: 401,
      exitCode: EXIT_CODE.AUTH,
      message: "Kunci akses atau sesi ditolak oleh server (tidak valid, dicabut, atau kedaluwarsa).",
      hint: "Buat kunci baru di Ruang Redaksi → Pengaturan → Lanjutan → Asisten AI & CLI, lalu tempel lagi.",
    });
  }

  return { health, me };
}

export function registerInitCommands(program: Command): void {
  program
    .command("init")
    .description("Wizard setup cepat (< 1 menit) — ramah pemula maupun mode 1-baris")
    .option("--url <url>", "Alamat server BRH Indonesia (mis. https://brh.id atau http://localhost:3000)")
    .option("--local", "Pintasan cepat untuk server lokal http://localhost:3000")
    .option("--token <token>", "Kunci akses API (brhid_sk_...) dari Ruang Redaksi")
    .option("--profile <name>", "Nama profil yang disimpan (default: local atau prod)")
    .option("--safety <mode>", "Mode keselamatan: safe | editorial | full")
    .option("--agent-name <name>", "Label nama asisten untuk Jejak Audit")
    .option("--ai-disclosure <text>", "Teks transparansi AI bawaan untuk artikel baru")
    .option("--skip-verify", "Lewati pengecekan koneksi otomatis")
    .action(async (opts, cmd: Command) => {
      const startedAt = Date.now();
      const globalOpts = cmd.optsWithGlobals();
      const fmt = resolveOutputFormat({ format: globalOpts.format, json: globalOpts.json });
      const nonInteractive = Boolean(opts.token || globalOpts.token || !isInteractive() || globalOpts.json);

      try {
        let baseUrl = opts.local
          ? "http://localhost:3000"
          : (opts.url || globalOpts.baseUrl || "").trim();
        let token = (opts.token || globalOpts.token || "").trim();
        let cookie: string | undefined;
        let profileName = (opts.profile || globalOpts.profile || "").trim();
        let safetyMode: SafetyMode | undefined =
          opts.safety === "safe" || opts.safety === "editorial" || opts.safety === "full"
            ? opts.safety
            : globalOpts.safety;
        let agentName = (opts.agentName || globalOpts.agent || "").trim() || undefined;
        let aiDisclosure = (opts.aiDisclosure || "").trim() || undefined;

        if (!nonInteractive) {
          const out = (msg = "") => process.stderr.write(`${msg}\n`);
          out("");
          out("╔══════════════════════════════════════════════════════╗");
          out("║   Selamat Datang di Setup CLI BRH Indonesia (brhid)  ║");
          out("╚══════════════════════════════════════════════════════╝");
          out("Setup ini hanya butuh 3 langkah singkat (< 1 menit).");
          out("Tekan Enter untuk menerima pilihan bawaan di dalam [...].\n");

          const rl = createInterface({ input: process.stdin, output: process.stderr });
          try {
            // Langkah 1: Alamat server
            if (!baseUrl) {
              out("Langkah 1/3 — Pilih situs BRH Indonesia yang ingin dihubungkan:");
              out("  1) Server Lokal (http://localhost:3000)");
              out("  2) Situs Resmi  (https://brh.id)");
              out("  3) Masukkan alamat situs lain");
              const choice = await promptLine(rl, "Pilihan Anda", "1");
              if (choice === "1") {
                baseUrl = "http://localhost:3000";
              } else if (choice === "2") {
                baseUrl = "https://brh.id";
              } else {
                baseUrl = await promptLine(rl, "Masukkan alamat situs", "https://brh.id");
              }
            }
            baseUrl = normalizeBaseUrl(baseUrl);

            // Cepat cek apakah server hidup
            out(`\nMemeriksa koneksi ke ${baseUrl}...`);
            const probeClient = new BrhidClient({
              profileName: "init",
              baseUrl,
              safetyMode: "safe",
              production: isProductionUrl(baseUrl),
              source: "flag",
            });
            try {
              const h = await probeClient.request<Record<string, unknown>>("/api/health", {
                skipAuth: true,
                retries: 0,
                timeoutMs: 6000,
              });
              out(
                `✓ Server aktif (Database: ${h.databaseConnected ? "OK" : "Belum siap"} · Media R2: ${h.r2Connected ? "OK" : "Belum diatur"})\n`,
              );
            } catch {
              out(`! Peringatan: server ${baseUrl} belum merespons /api/health.`);
              if (baseUrl.includes("localhost")) {
                out("  Pastikan server lokal sudah dijalankan dengan `npm run dev` (atau `npm.cmd run dev`).");
              }
              const cont = await promptLine(rl, "Tetap lanjutkan setup? (y/n)", "y");
              if (cont.toLowerCase() !== "y") {
                out("Setup dibatalkan.");
                return;
              }
              out("");
            }

            // Langkah 2: Autentikasi
            out("Langkah 2/3 — Masuk ke Ruang Redaksi:");
            out("  1) Tempel Kunci Akses (brhid_sk_...) dari Ruang Redaksi [Disarankan]");
            out("  2) Masuk pakai email/username & sandi (otomatis buatkan kunci)");
            const authChoice = await promptLine(rl, "Pilihan Anda", "1");

            if (authChoice === "2") {
              const identifier = await promptLine(rl, "Email atau username redaksi");
              const password = await promptLine(rl, "Kata sandi");
              if (!identifier || !password) {
                throw new CliError({
                  code: "MISSING_CREDENTIALS",
                  exitCode: EXIT_CODE.VALIDATION,
                  message: "Email/username dan kata sandi wajib diisi.",
                });
              }
              let loginRes = await probeClient.loginWithCookie({ identifier, password });
              if (loginRes.requiresTotp) {
                const totpCode = await promptLine(rl, "Kode autentikator 2FA (6 digit)");
                loginRes = await probeClient.loginWithCookie({ identifier, password, totpCode });
              }
              if (!loginRes.sessionCookie) {
                throw new CliError({
                  code: "LOGIN_FAILED",
                  exitCode: EXIT_CODE.AUTH,
                  message: "Gagal mendapatkan sesi login dari server.",
                });
              }
              cookie = loginRes.sessionCookie;
              out(`✓ Berhasil masuk sebagai ${String(loginRes.account.name ?? identifier)}.`);

              // Tawarkan menerbitkan API Token otomatis ber-preset
              const authedClient = new BrhidClient({
                profileName: "init",
                baseUrl,
                cookie,
                safetyMode: "safe",
                production: isProductionUrl(baseUrl),
                source: "flag",
              });
              const meData = await authedClient.request<Record<string, unknown>>("/api/auth/me");
              const perms = (meData.effectivePermissions ?? {}) as Record<string, boolean>;
              if (perms.canManageAccounts) {
                out("\nAgar lebih aman & tidak cepat kedaluwarsa, pilih peran untuk kunci otomatis:");
                TOKEN_PRESET_LIST.forEach((p, idx) => {
                  const tag = p.recommended ? " [Disarankan]" : "";
                  out(`  ${idx + 1}) ${p.label}${tag} — ${p.summary}`);
                });
                out("  6) Lewati (pakai sesi login sementara saja)");
                const pChoice = await promptLine(rl, "Pilihan preset", "1");
                const pIdx = Number(pChoice) - 1;
                if (pIdx >= 0 && pIdx < TOKEN_PRESET_LIST.length) {
                  const chosen = TOKEN_PRESET_LIST[pIdx];
                  const defaultLabel = `${chosen.label} (CLI)`;
                  const tokenLabel = await promptLine(rl, "Nama kunci", defaultLabel);
                  const minted = await authedClient.request<{
                    rawToken: string;
                    safetyMode: SafetyMode;
                  }>("/api/tokens", {
                    method: "POST",
                    body: { name: tokenLabel, preset: chosen.id, isAgent: true },
                  });
                  token = minted.rawToken;
                  cookie = undefined;
                  safetyMode = safetyMode ?? minted.safetyMode;
                  out(`✓ Kunci akses otomatis dibuat (${maskToken(token)}).\n`);
                }
              } else {
                out("  Info: akun Anda memakai sesi login sementara (untuk kunci permanen, minta Master Admin di Ruang Redaksi).\n");
              }
            } else {
              out("  (Buka Ruang Redaksi → Pengaturan → Lanjutan → Asisten AI & CLI → Buat Kunci Akses)");
              token = await promptLine(rl, "Tempel kunci akses (brhid_sk_...)");
              if (!token) {
                throw new CliError({
                  code: "MISSING_TOKEN",
                  exitCode: EXIT_CODE.VALIDATION,
                  message: "Kunci akses wajib diisi.",
                });
              }
              out("");
            }

            // Langkah 3: Profil & Safety Mode
            const autoProfile = isProductionUrl(baseUrl) ? "prod" : "local";
            out("Langkah 3/3 — Simpan profil:");
            profileName = await promptLine(rl, "Nama profil", profileName || autoProfile);
            if (!safetyMode) {
              out("  Pilih tingkat pengamanan di komputer ini:");
              out("  1) safe      — Hanya draf, review, & baca [Disarankan untuk AI]");
              out("  2) editorial — Boleh terbitkan/jadwalkan (wajib --confirm)");
              out("  3) full      — Semua izin sesuai kunci (wajib --confirm)");
              const sChoice = await promptLine(rl, "Pilihan mode", "1");
              safetyMode = sChoice === "2" ? "editorial" : sChoice === "3" ? "full" : "safe";
            }
          } finally {
            rl.close();
          }
        } else {
          if (!baseUrl) {
            throw new CliError({
              code: "MISSING_URL",
              exitCode: EXIT_CODE.VALIDATION,
              message: "Sertakan --url <alamat-server> (atau --local) saat menjalankan init non-interaktif.",
              hint: "Contoh: brhid init --url \"https://brh.id\" --token \"brhid_sk_...\"",
            });
          }
          baseUrl = normalizeBaseUrl(baseUrl);
          if (!token) {
            throw new CliError({
              code: "MISSING_TOKEN",
              exitCode: EXIT_CODE.VALIDATION,
              message: "Sertakan --token brhid_sk_... saat menjalankan init non-interaktif.",
            });
          }
          profileName = profileName || (isProductionUrl(baseUrl) ? "prod" : "local");
        }

        if (token && !token.startsWith("brhid_sk_")) {
          throw new CliError({
            code: "INVALID_TOKEN_FORMAT",
            exitCode: EXIT_CODE.VALIDATION,
            message: "Format kunci akses tidak valid (harus diawali `brhid_sk_`).",
            hint: "Salin ulang kunci utuh dari Ruang Redaksi.",
          });
        }

        let health: Record<string, unknown> | null = null;
        let me: Record<string, unknown> | null = null;

        if (!opts.skipVerify) {
          const verified = await verifyConnectionAndAuth(baseUrl, { token: token || undefined, cookie });
          health = verified.health;
          me = verified.me;
        }

        const tokenInfo = (me?.tokenInfo ?? null) as Record<string, unknown> | null;
        const account = (me?.account ?? null) as Record<string, unknown> | null;
        const preset = typeof tokenInfo?.preset === "string" ? tokenInfo.preset : undefined;
        const tokenScopes = Array.isArray(me?.tokenScopes) ? (me.tokenScopes as string[]) : undefined;
        const resolvedSafety: SafetyMode =
          safetyMode ??
          (typeof tokenInfo?.recommendedSafetyMode === "string"
            ? (tokenInfo.recommendedSafetyMode as SafetyMode)
            : resolveDefaultSafetyMode(preset, tokenScopes));

        upsertProfile(
          profileName,
          {
            baseUrl,
            ...(token ? { token } : {}),
            ...(cookie ? { cookie } : {}),
            safetyMode: resolvedSafety,
            production: isProductionUrl(baseUrl),
            ...(agentName ? { agentName } : {}),
            ...(aiDisclosure ? { defaultAiDisclosure: aiDisclosure } : {}),
            ...(preset && isValidTokenPreset(preset) ? { preset: preset as TokenPresetId } : preset ? { preset } : {}),
            ...(typeof account?.name === "string" ? { accountName: account.name } : {}),
          },
          true,
        );

        const result = {
          profile: profileName,
          baseUrl,
          configPath: getConfigPath(),
          authType: me?.authType ?? (token ? "api_token" : "session"),
          tokenPrefix: token ? maskToken(token) : undefined,
          safetyMode: resolvedSafety,
          account: account
            ? {
                id: account.id,
                name: account.name,
                username: account.username,
                role: account.role,
              }
            : undefined,
          preset: preset ?? null,
          allowedCategories: Array.isArray(me?.allowedCategories) ? me.allowedCategories : undefined,
          health: health
            ? {
                databaseConnected: Boolean(health.databaseConnected),
                r2Connected: Boolean(health.r2Connected),
              }
            : undefined,
        };

        if (fmt === "json" || fmt === "jsonl") {
          emitSuccess(result, {
            command: "init",
            format: fmt,
            json: globalOpts.json,
            compact: globalOpts.compact,
            profile: profileName,
            startedAt,
          });
        } else {
          const isWin = process.platform === "win32";
          const bin = isWin ? ".\\brhid.cmd" : "brhid";
          process.stderr.write("\n");
          process.stderr.write(`✓ Profil "${profileName}" disimpan ke ${getConfigPath()}\n`);
          if (health) {
            process.stderr.write(
              `✓ Terhubung ke ${baseUrl} (DB: ${health.databaseConnected ? "OK" : "Gagal"} · R2: ${health.r2Connected ? "OK" : "Belum diatur"})\n`,
            );
          }
          if (account) {
            const extra = preset ? ` · preset: ${preset}` : "";
            process.stderr.write(
              `✓ Masuk sebagai: ${String(account.name)} (${String(account.role)}${extra})\n`,
            );
          }
          const cats = Array.isArray(me?.allowedCategories)
            ? (me.allowedCategories as string[]).slice(0, 6).join(", ")
            : "";
          process.stderr.write(
            `✓ Safety Mode: ${resolvedSafety}${cats ? ` · Rubrik: ${cats}` : ""}\n`,
          );
          process.stderr.write("\nSiap dipakai! Coba perintah pertama:\n");
          process.stderr.write(`  ${bin} article list --limit 5\n`);
          process.stderr.write(`  ${bin} capabilities\n\n`);
        }
      } catch (err) {
        process.exitCode = emitError(err, {
          command: "init",
          format: globalOpts.format,
          json: globalOpts.json,
          compact: globalOpts.compact,
          startedAt,
        });
      }
    });

  // `brhid profile list|use|remove|show`
  const profileCmd = program
    .command("profile")
    .description("Kelola profil server (local, staging, prod)");

  profileCmd
    .command("list")
    .description("Lihat semua profil tersimpan")
    .action(async (_opts, cmd: Command) => {
      await runAction(cmd, "profile.list", async () => {
        const cfg = loadConfigFile();
        const profiles = Object.entries(cfg.profiles).map(([name, p]) => ({
          name,
          active: cfg.activeProfile === name,
          baseUrl: p.baseUrl,
          auth: p.token ? maskToken(p.token) : p.cookie ? "session-cookie" : "none",
          safetyMode: p.safetyMode ?? "safe",
          preset: p.preset ?? "—",
          accountName: p.accountName ?? "—",
          production: Boolean(p.production),
        }));
        return { activeProfile: cfg.activeProfile ?? null, configPath: getConfigPath(), profiles };
      });
    });

  profileCmd
    .command("use <name>")
    .description("Pindah ke profil aktif lain")
    .action(async (name: string, _opts, cmd: Command) => {
      await runAction(cmd, "profile.use", async () => {
        const res = setActiveProfile(name);
        if (!res.ok) {
          throw new CliError({
            code: "PROFILE_NOT_FOUND",
            exitCode: EXIT_CODE.NOT_FOUND,
            message: `Profil "${name}" tidak ditemukan.`,
            hint: "Jalankan `brhid profile list` untuk melihat daftar profil.",
          });
        }
        return { activeProfile: name };
      });
    });

  profileCmd
    .command("remove <name>")
    .description("Hapus profil tersimpan")
    .action(async (name: string, _opts, cmd: Command) => {
      await runAction(cmd, "profile.remove", async () => {
        const res = removeProfile(name);
        if (!res.removed) {
          throw new CliError({
            code: "PROFILE_NOT_FOUND",
            exitCode: EXIT_CODE.NOT_FOUND,
            message: `Profil "${name}" tidak ditemukan.`,
          });
        }
        return { removed: name, activeProfile: res.config.activeProfile ?? null };
      });
    });
}
