import { Command } from "commander";
import { resolveConfig } from "./config.js";
import { registerAdsCommands } from "./commands/ads.js";
import { registerAnalyticsCommands } from "./commands/analytics.js";
import { registerArticleCommands } from "./commands/article.js";
import { registerAssignmentCommands } from "./commands/assignment.js";
import { registerAuditAndFeedCommands } from "./commands/audit.js";
import { registerAuthCommands } from "./commands/auth.js";
import { registerCapabilityCommands } from "./commands/capabilities.js";
import { registerCommunityCommands } from "./commands/community.js";
import { registerCopilotCommands } from "./commands/copilot.js";
import { registerDistributeCommands } from "./commands/distribute.js";
import { registerExpertCommands } from "./commands/expert.js";
import { registerHomepageCommands } from "./commands/homepage.js";
import { registerInitCommands } from "./commands/init.js";
import { registerLiveCommands } from "./commands/live.js";
import { registerMediaCommands } from "./commands/media.js";
import { registerExtraDescriptors } from "./commands/more-descriptors.js";
import { registerSiteCommands } from "./commands/site.js";
import { registerTaxonomyCommands } from "./commands/taxonomy.js";
import { registerUsersCommands } from "./commands/users.js";

const program = new Command();

program
  .name("brhid")
  .description("CLI agent-first & server MCP untuk BRH Indonesia Newsroom OS")
  .version("0.1.0")
  .option("--profile <name>", "Gunakan profil konfigurasi tertentu (local/staging/prod)")
  .option("--base-url <url>", "Override alamat server API")
  .option("--token <token>", "Override kunci akses API (brhid_sk_...)")
  .option("--safety <mode>", "Override mode keselamatan: safe | editorial | full")
  .option("--agent <name>", "Label nama asisten untuk Jejak Audit (X-BRHID-Agent)")
  .option("--format <fmt>", "Format output: json | jsonl | table | markdown")
  .option("--json", "Paksa output JSON terstruktur")
  .option("--fields <csv>", "Proyeksikan hanya field tertentu (mis. id,slug,title,status)")
  .option("--compact", "JSON 1 baris tanpa spasi")
  .option("--quiet", "Jangan cetak output sukses ke stdout")
  .option("--dry-run", "Simulasi mutasi tanpa mengubah data server")
  .option("--confirm", "Konfirmasi eksplisit untuk aksi berisiko tinggi (tanpa prompt)")
  .option("--confirm-id <id>", "Konfirmasi ID eksplisit untuk aksi hapus permanen");

// Register all command domains
registerInitCommands(program);
registerAuthCommands(program);
registerCapabilityCommands(program);
registerArticleCommands(program);
registerMediaCommands(program);
registerCopilotCommands(program);
registerAssignmentCommands(program);
registerLiveCommands(program);
registerExpertCommands(program);
registerTaxonomyCommands(program);
registerHomepageCommands(program);
registerSiteCommands(program);
registerCommunityCommands(program);
registerDistributeCommands(program);
registerAdsCommands(program);
registerAnalyticsCommands(program);
registerUsersCommands(program);
registerAuditAndFeedCommands(program);
registerExtraDescriptors();

// Fase 4: MCP stdio bridge (lazy loaded so regular CLI commands stay instant)
const mcpCmd = program.command("mcp").description("Server Model Context Protocol (MCP) untuk AI agent");
mcpCmd
  .command("serve")
  .description("Jalankan server MCP over stdio (untuk Claude Desktop, Cursor, T3 Code)")
  .action(async (_opts, cmd: Command) => {
    const g = cmd.optsWithGlobals();
    const config = resolveConfig({
      profile: g.profile,
      baseUrl: g.baseUrl,
      token: g.token,
      safetyMode: g.safety,
      agentName: g.agent,
    });
    const { startMcpServer } = await import("./mcp/server.js");
    await startMcpServer(config);
  });

// Friendly hint when invoked with no arguments in TTY
if (process.argv.length <= 2) {
  if (process.stdout.isTTY) {
    process.stdout.write(
      "\nBRH Indonesia CLI (brhid v0.1.0)\n" +
        "Baru pertama kali? Jalankan wizard setup 3 langkah:\n\n" +
        `  ${process.platform === "win32" ? ".\\brhid.cmd init" : "brhid init"}\n\n`,
    );
  }
  program.outputHelp();
  process.exit(0);
}

program.parseAsync(process.argv).catch((err) => {
  process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exitCode = 1;
});
