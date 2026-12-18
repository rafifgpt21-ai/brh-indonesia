import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Command } from "commander";
import { z } from "zod";
import { ALL_BLOCK_TYPES } from "../../../src/lib/article-blocks.js";
import { CliError, EXIT_CODE } from "../errors.js";
import { ALL_TOKEN_SCOPES, TOKEN_PRESET_LIST } from "../presets.js";
import { descriptorToJsonSchema, findDescriptor, listDescriptors, registerDescriptor } from "../registry.js";
import { runAction } from "../runtime.js";

const AGENT_GUIDE_MD = `# Panduan Operasional CLI \`brhid\` (BRH Indonesia)

## Prinsip Utama
1. Panggil \`brhid capabilities\` **sekali** di awal sesi untuk mengetahui peran, izin efektif, rubrik aktif, lokasi, dan pakar yang boleh ditulis.
2. Saat dijalankan non-TTY (shell agen), \`stdout\` **selalu** berupa JSON valid dengan amplop \`{ ok, command, data, meta }\`.
3. Gunakan \`--fields\` dan \`--limit\` pada perintah \`list\` agar hemat konteks/token.
4. Gunakan \`--dry-run\` sebelum mutasi berisiko tinggi.
5. Jangan pernah melewati prompt interaktif — aksi publik/destruktif memerlukan \`--confirm\` (atau \`--confirm-id <id>\`).

## Alur Menulis Berita Aman
\`\`\`bash
brhid capabilities
brhid assignment list --fields id,title,category,status
brhid assignment start-draft <assignmentId>
brhid article pull <id> --out ./draft.md
brhid media upload ./foto.webp --kind cover --folder "Nasional" --caption "..." --credit "BRH Indonesia"
brhid article validate ./draft.md --eyd
brhid article diff ./draft.md
brhid article push ./draft.md --dry-run
brhid article push ./draft.md --change-note "Draf awal"
brhid article submit <id>
brhid article note add <id> --message "Ringkasan sumber verifikasi"
\`\`\`

## Mode Keselamatan
- \`safe\` (default): baca, buat/ubah \`DRAFT\` & \`IN_REVIEW\`, catatan, unggah media, copilot, agenda.
- \`editorial\`: + \`publish\`, \`schedule\`, \`archive\`, \`homepage save-draft\`, moderasi, \`cron tick\` (wajib \`--confirm\`).
- \`full\`: seluruh perintah sesuai izin server (wajib \`--confirm\` / \`--confirm-id <id>\`).

## Peta Exit Code
- \`0\`: Sukses (termasuk \`--dry-run\` valid)
- \`2\`: Argumen / validasi / Markdown salah
- \`3\`: Tidak terautentikasi (\`401\`)
- \`4\`: Ditolak izin RBAC / scope (\`403\`)
- \`5\`: Tidak ditemukan (\`404\`)
- \`6\`: Konflik data / terkunci editor lain (\`409\`/\`423\`)
- \`7\`: Jaringan / rate limit / server error sementara (boleh retry)
- \`8\`: Diblokir Safety Mode atau butuh \`--confirm\`

## Introspeksi
- \`brhid schema\` — daftar semua perintah & metadata risiko
- \`brhid schema <command>\` — JSON Schema lengkap satu perintah
- \`brhid doctor\` — cek koneksi API, database Turso, media R2, & token
`;

function resolveCliEntryPath(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidate = path.resolve(here, "brhid.mjs");
  if (existsSync(candidate)) return candidate;
  return path.resolve(process.cwd(), "cli", "dist", "brhid.mjs");
}

function mergeMcpJson(filePath: string, entry: Record<string, unknown>, dryRun: boolean): { updated: boolean; path: string } {
  let current: Record<string, unknown> = {};
  if (existsSync(filePath)) {
    try {
      current = JSON.parse(readFileSync(filePath, "utf8")) as Record<string, unknown>;
    } catch {
      current = {};
    }
  }
  const existingServers =
    current.mcpServers && typeof current.mcpServers === "object"
      ? (current.mcpServers as Record<string, unknown>)
      : {};
  const next = {
    ...current,
    mcpServers: {
      ...existingServers,
      brhid: entry,
    },
  };
  if (!dryRun) {
    const dir = path.dirname(filePath);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    writeFileSync(filePath, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  }
  return { updated: true, path: filePath };
}

export function registerCapabilityCommands(program: Command): void {
  registerDescriptor({
    name: "capabilities",
    cliPath: "capabilities",
    description: "Ringkasan kapabilitas agen sekali panggil (akun, izin, rubrik, lokasi, templat, pakar).",
    category: "system",
    risk: "read",
    minSafetyMode: "safe",
    requiredScopes: [],
    inputSchema: z.object({}),
    execute: async (_input, client) => {
      const [me, categories, locations, templates, experts] = await Promise.all([
        client.request<Record<string, unknown>>("/api/auth/me"),
        client.request<{ categories?: unknown[] }>("/api/categories").catch(() => ({ categories: [] })),
        client.request<{ locations?: unknown[] }>("/api/locations").catch(() => ({ locations: [] })),
        client.request<{ templates?: unknown[] }>("/api/templates").catch(() => ({ templates: [] })),
        client
          .request<{ experts?: unknown[] }>("/api/experts", { query: { scope: "studio" } })
          .catch(() => ({ experts: [] })),
      ]);
      return {
        authenticated: Boolean(me.authenticated),
        authType: me.authType ?? null,
        safetyMode: client.config.safetyMode,
        baseUrl: client.config.baseUrl,
        account: me.account ?? null,
        tokenInfo: me.tokenInfo ?? null,
        tokenScopes: me.tokenScopes ?? null,
        effectivePermissions: me.effectivePermissions ?? null,
        allowedCategories: me.allowedCategories ?? [],
        clearedExpertIds: me.clearedExpertIds ?? [],
        categories: (categories.categories ?? []).map((c) => {
          const r = c as Record<string, unknown>;
          return { id: r.id, slug: r.slug, name: r.name };
        }),
        locations: (locations.locations ?? []).map((l) => (l as Record<string, unknown>).name),
        templates: (templates.templates ?? []).map((t) => {
          const r = t as Record<string, unknown>;
          return { id: r.id, name: r.name, format: r.format };
        }),
        experts: (experts.experts ?? []).map((e) => {
          const r = e as Record<string, unknown>;
          return { id: r.id, slug: r.slug, name: r.name, clearanceMode: r.clearanceMode };
        }),
      };
    },
  });

  program
    .command("capabilities")
    .description("Ringkasan identitas, izin, rubrik, lokasi, templat, & pakar dalam 1 panggilan")
    .action(async (_opts, cmd: Command) => {
      await runAction(cmd, "capabilities", async (ctx) => {
        const desc = findDescriptor("capabilities")!;
        return desc.execute!({}, ctx.client, { dryRun: false, confirm: false });
      });
    });

  registerDescriptor({
    name: "doctor",
    cliPath: "doctor",
    description: "Cek konektivitas server API, database Turso, media R2, dan validitas token.",
    category: "system",
    risk: "read",
    minSafetyMode: "safe",
    requiredScopes: [],
    inputSchema: z.object({
      deep: z.boolean().optional().describe("Uji HeadBucket langsung ke Cloudflare R2"),
    }),
    execute: async (input, client) => {
      const health = await client.request<Record<string, unknown>>("/api/health", {
        query: input.deep ? { deep: "1" } : undefined,
        skipAuth: true,
        retries: 0,
      });
      let auth: Record<string, unknown> = { authenticated: false };
      if (client.config.token || client.config.cookie) {
        auth = await client
          .request<Record<string, unknown>>("/api/auth/me", { retries: 0 })
          .catch(() => ({ authenticated: false }));
      }
      return {
        ok: Boolean(health.ok) && Boolean(auth.authenticated || (!client.config.token && !client.config.cookie)),
        baseUrl: client.config.baseUrl,
        profile: client.config.profileName,
        safetyMode: client.config.safetyMode,
        health,
        authenticated: Boolean(auth.authenticated),
        authType: auth.authType ?? null,
        account: auth.account
          ? {
              name: (auth.account as Record<string, unknown>).name,
              role: (auth.account as Record<string, unknown>).role,
            }
          : null,
        tokenInfo: auth.tokenInfo ?? null,
      };
    },
  });

  program
    .command("doctor")
    .description("Cek koneksi API, database Turso, media R2, & validitas kunci akses")
    .option("--deep", "Uji koneksi R2 secara langsung (HeadBucket)")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "doctor", async (ctx) => {
        const desc = findDescriptor("doctor")!;
        return desc.execute!({ deep: Boolean(opts.deep) }, ctx.client, { dryRun: false, confirm: false });
      });
    });

  program
    .command("schema [command]")
    .description("Keluarkan JSON Schema perintah & daftar enum (16 blok, preset, scope)")
    .action(async (commandQuery: string | undefined, _opts, cmd: Command) => {
      await runAction(cmd, "schema", async () => {
        if (!commandQuery) {
          return {
            version: "0.1.0",
            blockTypes: ALL_BLOCK_TYPES,
            tokenPresets: TOKEN_PRESET_LIST.map((p) => p.id),
            tokenScopes: ALL_TOKEN_SCOPES,
            commands: listDescriptors().map((d) => ({
              name: d.name,
              cliPath: d.cliPath,
              category: d.category,
              risk: d.risk,
              minSafetyMode: d.minSafetyMode,
              requiresConfirm: d.requiresConfirm ?? null,
              requiredScopes: d.requiredScopes,
              description: d.description,
            })),
          };
        }

        const desc = findDescriptor(commandQuery);
        if (!desc) {
          throw new CliError({
            code: "COMMAND_NOT_FOUND",
            exitCode: EXIT_CODE.NOT_FOUND,
            message: `Perintah "${commandQuery}" tidak ditemukan di registry schema.`,
            hint: "Jalankan `brhid schema` tanpa argumen untuk melihat semua perintah.",
          });
        }
        return {
          name: desc.name,
          cliPath: desc.cliPath,
          description: desc.description,
          category: desc.category,
          risk: desc.risk,
          minSafetyMode: desc.minSafetyMode,
          requiresConfirm: desc.requiresConfirm ?? null,
          requiredScopes: desc.requiredScopes,
          examples: desc.examples ?? [],
          inputSchema: descriptorToJsonSchema(desc),
        };
      });
    });

  const agentCmd = program.command("agent").description("Panduan & pemasangan otomatis untuk AI agent");

  agentCmd
    .command("guide")
    .description("Cetak panduan operasional ringkas (< 1.200 token) untuk AI agent")
    .action(async (_opts, cmd: Command) => {
      const globalOpts = cmd.optsWithGlobals();
      await runAction(
        cmd,
        "agent.guide",
        async () => AGENT_GUIDE_MD,
        { formatOverride: globalOpts.json ? "json" : "markdown" },
      );
    });

  agentCmd
    .command("setup")
    .description("Pasang konfigurasi MCP/skill otomatis untuk Claude Code, Cursor, Codex, atau T3 Code")
    .option("--target <target>", "Target: claude | cursor | codex | print", "print")
    .action(async (opts, cmd: Command) => {
      await runAction(cmd, "agent.setup", async (ctx) => {
        const target = String(opts.target || "print").toLowerCase();
        const entryPath = resolveCliEntryPath();
        const mcpEntry = {
          command: "node",
          args: [entryPath, "mcp", "serve"],
          env: {
            BRHID_BASE_URL: ctx.config.baseUrl,
            ...(ctx.config.profileName !== "default" && ctx.config.profileName !== "env"
              ? { BRHID_PROFILE: ctx.config.profileName }
              : {}),
            BRHID_SAFETY_MODE: ctx.config.safetyMode,
          },
        };

        if (target === "print") {
          return {
            target: "print",
            cliEntry: entryPath,
            note: "Salin blok mcpServers ini ke pengaturan Claude Desktop / Cursor / T3 Code. Kunci diambil otomatis dari profil brhid Anda.",
            mcpConfig: { mcpServers: { brhid: mcpEntry } },
          };
        }

        if (target === "claude") {
          const dest = path.resolve(process.cwd(), ".mcp.json");
          const res = mergeMcpJson(dest, mcpEntry, ctx.dryRun);
          return { target, ...res, dryRun: ctx.dryRun };
        }

        if (target === "cursor") {
          const dest = path.resolve(process.cwd(), ".cursor", "mcp.json");
          const res = mergeMcpJson(dest, mcpEntry, ctx.dryRun);
          return { target, ...res, dryRun: ctx.dryRun };
        }

        if (target === "codex") {
          const dest = path.join(os.homedir(), ".codex", "skills", "brhid", "SKILL.md");
          if (!ctx.dryRun) {
            mkdirSync(path.dirname(dest), { recursive: true });
            const skillContent = `---\nname: brhid\ndescription: Operasikan BRH Indonesia Newsroom OS lewat CLI brhid.\n---\n\n${AGENT_GUIDE_MD}`;
            writeFileSync(dest, skillContent, "utf8");
          }
          return { target, updated: true, path: dest, dryRun: ctx.dryRun };
        }

        throw new CliError({
          code: "INVALID_TARGET",
          exitCode: EXIT_CODE.VALIDATION,
          message: `Target "${target}" tidak dikenal. Pilih: claude, cursor, codex, atau print.`,
        });
      });
    });
}
