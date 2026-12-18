import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const cliDir = path.join(rootDir, "cli");
const isWin = process.platform === "win32";
const npmBin = isWin ? "npm.cmd" : "npm";
const args = new Set(process.argv.slice(2));
const skipLink = args.has("--no-link");
const forceInstall = args.has("--force");

function checkNodeVersion() {
  const [major, minor] = process.versions.node.split(".").map(Number);
  if (major < 20 || (major === 20 && minor < 19)) {
    console.error(
      `\nNode.js versi ${process.versions.node} terlalu lama.\n` +
        `Pasang Node.js minimal versi 20.19.0 dari https://nodejs.org lalu jalankan ulang perintah ini.\n`,
    );
    process.exit(1);
  }
}

function run(cmd, cmdArgs, options = {}) {
  const actualCmd = isWin ? (process.env.ComSpec || "cmd.exe") : cmd;
  const actualArgs = isWin ? ["/d", "/s", "/c", [cmd, ...cmdArgs].join(" ")] : cmdArgs;
  return spawnSync(actualCmd, actualArgs, {
    stdio: options.silent ? "pipe" : "inherit",
    shell: false,
    cwd: options.cwd ?? rootDir,
    encoding: "utf8",
  });
}

function main() {
  checkNodeVersion();

  console.log("\n=== Setup CLI BRH Indonesia (brhid) ===\n");

  const nodeModulesPath = path.join(cliDir, "node_modules");
  if (forceInstall || !existsSync(nodeModulesPath)) {
    console.log("[1/3] Memasang paket pendukung CLI (butuh koneksi internet pertama kali)...");
    const installRes = run(npmBin, ["install", "--no-audit", "--no-fund"], { cwd: cliDir });
    if (installRes.status !== 0) {
      console.error("\nGagal memasang paket CLI. Periksa koneksi internet lalu coba lagi.");
      process.exit(installRes.status ?? 1);
    }
  } else {
    console.log("[1/3] Paket pendukung CLI sudah terpasang.");
  }

  console.log("\n[2/3] Membangun file executable CLI (cli/dist/brhid.mjs)...");
  const buildRes = run(npmBin, ["run", "build"], { cwd: cliDir });
  if (buildRes.status !== 0) {
    console.error("\nGagal membangun CLI.");
    process.exit(buildRes.status ?? 1);
  }

  let linked = false;
  if (!skipLink) {
    console.log("\n[3/3] Mendaftarkan perintah global `brhid`...");
    const linkRes = run(npmBin, ["link", "--no-audit", "--no-fund"], { cwd: cliDir, silent: true });
    if (linkRes.status === 0) {
      linked = true;
      console.log("      Berhasil! Perintah `brhid` siap dipakai dari folder mana saja.");
    } else {
      console.log(
        "      Catatan: pendaftaran global dilewati (tidak butuh izin admin). Anda tetap bisa memakai CLI langsung!",
      );
    }
  } else {
    console.log("\n[3/3] Pendaftaran global dilewati (--no-link).");
  }

  console.log("\n✓ Setup selesai!\n");
  if (isWin) {
    console.log("Langkah berikutnya (pilih salah satu):");
    console.log("  • Jalankan wizard interaktif:  node cli/dist/brhid.mjs init");
    console.log("  • Atau pintasan Windows:       .\\brhid.cmd init");
    console.log("  • Jika sudah punya kunci:      node cli/dist/brhid.mjs init --url \"https://brh.id\" --token \"brhid_sk_...\"");
  } else if (linked) {
    console.log("Langkah berikutnya:");
    console.log("  • Jalankan wizard interaktif:  brhid init");
    console.log("  • Jika sudah punya kunci:      brhid init --url \"https://brh.id\" --token \"brhid_sk_...\"");
  } else {
    console.log("Langkah berikutnya:");
    console.log("  • Jalankan wizard interaktif:  node cli/dist/brhid.mjs init");
    console.log("  • Jika sudah punya kunci:      node cli/dist/brhid.mjs init --url \"https://brh.id\" --token \"brhid_sk_...\"");
  }
  console.log("");
}

main();
