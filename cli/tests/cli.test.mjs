import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cliEntry = path.resolve(__dirname, "..", "dist", "brhid.mjs");
const SECRET_TOKEN = "brhid_sk_TEST_SUPER_SECRET_TOKEN_VALUE_1234567890";

function runCli(args, env = {}, input = undefined) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [cliEntry, ...args], {
      env: {
        ...process.env,
        ...env,
      },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => { stdout += d.toString("utf8"); });
    child.stderr.on("data", (d) => { stderr += d.toString("utf8"); });
    const timer = setTimeout(() => child.kill(), 8000);
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ status: code ?? 1, stdout, stderr });
    });
    if (input !== undefined) {
      child.stdin.write(input);
    }
    child.stdin.end();
  });
}

describe("@brhid/cli — unit, contract, guardrail, & MCP tests", () => {
  let server;
  let baseUrl;
  let tmpDir;
  let configDir;
  const recordedRequests = [];
  let forceArticleLocked = false;
  let forceConflict = false;

  const sampleArticle = {
    id: "art-test-1",
    slug: "uji-coba-berita-nasional",
    title: "Uji Coba Integrasi Transportasi Publik Nasional",
    summary: "Ringkasan resmi uji coba integrasi tarif transportasi publik di kota besar.",
    content: "Paragraf pembuka uji coba.",
    category: "Nasional",
    format: "DEEP_DIVE",
    status: "DRAFT",
    isLead: false,
    isBreaking: false,
    coverImage: "/api/media/uploads/cover/test.webp",
    coverCaption: "Suasana stasiun transit.",
    coverCredit: "BRH Indonesia",
    coverFocalX: 50,
    coverFocalY: 50,
    tags: ["Transportasi", "Nasional"],
    location: "Jakarta",
    readMinutes: 3,
    views: 120,
    authorId: "acc-1",
    expertId: null,
    reviewedById: null,
    publishedAt: null,
    scheduledAt: null,
    unpublishAt: null,
    deletedAt: null,
    isLiveBlog: false,
    liveBlogStatus: "LIVE",
    keyTakeaways: ["Tarif turun 22%", "Mencakup 4 moda"],
    aiDisclosure: null,
    seoTitle: "SEO Uji Coba",
    seoDescription: "Deskripsi SEO uji coba.",
    allowComments: true,
    createdAt: "2026-12-18T01:00:00.000Z",
    updatedAt: "2026-12-18T02:00:00.000Z",
    blocks: [
      { id: "b1", type: "text", content: "<p><strong>JAKARTA —</strong> Paragraf pembuka.</p><h2>Subjudul</h2><ul><li>Poin A</li><li>Poin B</li></ul>" },
      { id: "b2", type: "callout", title: "Fakta Kunci", tone: "accent", content: "<p>Isi callout.</p>" },
      { id: "b3", type: "quote", title: "Dr. Rina", caption: "Pengamat", content: "Kutipan penting." },
      { id: "b4", type: "image", url: "/api/media/uploads/img1.webp", caption: "Foto 1", credit: "BRH", content: "" },
      { id: "b5", type: "video", url: "https://youtu.be/abc123", title: "Video", content: "" },
      { id: "b6", type: "pdf", url: "/api/media/uploads/doc.pdf", title: "Dokumen", content: "" },
      { id: "b7", type: "link", url: "https://brh.id", title: "Tautan", content: "" },
      { id: "b8", type: "contact", title: "Redaksi", content: "redaksi@brh.id" },
      { id: "b9", type: "gallery", title: "Galeri", items: [{ url: "/g1.webp", caption: "G1", credit: "BRH" }], content: "" },
      { id: "b10", type: "comparison", title: "Banding", url: "/a.webp", secondaryUrl: "/b.webp", caption: "Sebelum", secondaryCaption: "Sesudah", content: "" },
      { id: "b11", type: "chart", title: "Grafik", chartType: "bar", chartUnit: "%", chartData: [{ label: "2025", value: 30 }, { label: "2026", value: 55 }], content: "" },
      { id: "b12", type: "timeline", title: "Kronologi", timeline: [{ date: "2026 Q1", title: "Mulai", description: "Tahap awal" }], content: "" },
      { id: "b13", type: "social", platform: "x", url: "https://x.com/brh/status/1", title: "Post X", content: "" },
      { id: "b14", type: "audio", url: "/a.mp3", title: "Podcast", content: "" },
      { id: "b15", type: "related", title: "Baca Juga", relatedSlugs: ["berita-a", "berita-b"], content: "" },
      { id: "b16", type: "poll", title: "Polling", pollId: "poll-1", content: "" },
    ],
  };

  before(async () => {
    tmpDir = mkdtempSync(path.join(os.tmpdir(), "brhid-cli-test-"));
    configDir = path.join(tmpDir, "config");

    server = http.createServer(async (req, res) => {
      const url = new URL(req.url, "http://127.0.0.1");
      const chunks = [];
      for await (const ch of req) chunks.push(ch);
      const rawBody = Buffer.concat(chunks).toString("utf8");
      let jsonBody = null;
      if (rawBody.trim().startsWith("{")) {
        try {
          jsonBody = JSON.parse(rawBody);
        } catch {
          jsonBody = null;
        }
      }

      recordedRequests.push({
        method: req.method,
        pathname: url.pathname,
        query: Object.fromEntries(url.searchParams.entries()),
        headers: req.headers,
        body: jsonBody,
      });

      const send = (status, data) => {
        res.writeHead(status, { "Content-Type": "application/json" });
        res.end(JSON.stringify(data));
      };

      if (url.pathname === "/api/health") {
        return send(200, { ok: true, version: "0.1.0", databaseConnected: true, r2Connected: true });
      }

      const auth = req.headers.authorization || "";
      if (url.pathname === "/api/auth/me") {
        if (auth === `Bearer ${SECRET_TOKEN}`) {
          return send(200, {
            authenticated: true,
            authType: "api_token",
            account: { id: "acc-1", name: "Bot Reporter", username: "bot", role: "REPORTER" },
            tokenInfo: { id: "tok-1", name: "Bot", prefix: "brhid_sk_TEST_", preset: "reporter", recommendedSafetyMode: "safe" },
            tokenScopes: ["studio:read", "articles:write_draft", "articles:submit_review"],
            effectivePermissions: { canUploadMedia: true, canPublish: false },
            allowedCategories: ["Nasional", "Ekonomi"],
            clearedExpertIds: [],
          });
        }
        return send(200, { authenticated: false, account: null });
      }

      if (auth !== `Bearer ${SECRET_TOKEN}`) {
        return send(401, { ok: false, error: "Token tidak valid" });
      }

      if (url.pathname === "/api/categories") return send(200, { ok: true, categories: [{ id: "c1", slug: "nasional", name: "Nasional" }] });
      if (url.pathname === "/api/locations") return send(200, { ok: true, locations: [{ id: "l1", name: "Jakarta" }] });
      if (url.pathname === "/api/templates") return send(200, { ok: true, templates: [] });
      if (url.pathname === "/api/experts") return send(200, { ok: true, experts: [] });
      if (url.pathname === "/api/settings" && req.method === "PATCH") {
        return send(403, { ok: false, error: "Ditolak RBAC" });
      }
      if (url.pathname === "/api/articles/missing") {
        return send(404, { ok: false, error: "Artikel tidak ditemukan" });
      }
      if (url.pathname === "/api/articles" && req.method === "GET") {
        return send(200, { ok: true, articles: [sampleArticle], total: 1, page: 1, pageSize: 20, totalPages: 1 });
      }
      if (url.pathname === "/api/articles" && req.method === "POST") {
        if (forceConflict) {
          return send(409, { ok: false, code: "CONFLICT", error: "Bentrok updatedAt" });
        }
        const saved = {
          ...sampleArticle,
          ...jsonBody,
          id: sampleArticle.id,
          updatedAt: "2026-12-18T03:00:00.000Z",
        };
        return send(200, { ok: true, article: saved });
      }
      if (url.pathname === "/api/articles/art-test-1" && req.method === "GET") {
        return send(200, { ok: true, article: sampleArticle, notes: [] });
      }
      if (url.pathname === "/api/articles/art-test-1" && req.method === "PATCH") {
        if (jsonBody?.lockAction === "lock" && forceArticleLocked) {
          return send(423, { ok: false, lockedBy: "Budi Santoso", error: "Naskah sedang disunting oleh Budi Santoso." });
        }
        if (jsonBody?.lockAction === "lock") return send(200, { ok: true, lockedById: "acc-1" });
        if (jsonBody?.lockAction === "unlock") return send(200, { ok: true });
        return send(200, { ok: true, article: { ...sampleArticle, ...jsonBody } });
      }

      return send(404, { ok: false, error: `Unhandled ${url.pathname}` });
    });

    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it("outputs valid JSON schema with all 16 block types and 5 presets", async () => {
    const res = await runCli(["schema", "--json"], { BRHID_CONFIG_DIR: configDir });
    assert.equal(res.status, 0);
    const parsed = JSON.parse(res.stdout);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.data.blockTypes.length, 16);
    assert.deepEqual(parsed.data.tokenPresets, ["reporter", "editor", "moderator", "analyst", "admin"]);
  });

  it("supports 1-line `brhid init`, redacts secret tokens, and manages profiles", async () => {
    const res = await runCli(
      ["init", "--url", baseUrl, "--token", SECRET_TOKEN, "--profile", "test", "--json"],
      { BRHID_CONFIG_DIR: configDir },
    );
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.equal(res.stdout.includes(SECRET_TOKEN), false, "Secret token leaked to stdout!");
    assert.equal(res.stderr.includes(SECRET_TOKEN), false, "Secret token leaked to stderr!");

    const parsed = JSON.parse(res.stdout);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.data.profile, "test");
    assert.equal(parsed.data.safetyMode, "safe");
    assert.equal(parsed.data.preset, "reporter");

    const listRes = await runCli(["profile", "list"], { BRHID_CONFIG_DIR: configDir });
    assert.equal(listRes.status, 0);
    assert.equal(listRes.stdout.includes(SECRET_TOKEN), false);
    const listJson = JSON.parse(listRes.stdout);
    assert.equal(listJson.data.activeProfile, "test");
  });

  it("enforces zero-config env mode & projects --fields cleanly", async () => {
    const res = await runCli(["article", "list", "--fields", "id,title", "--agent", "test-agent-1"], {
      BRHID_BASE_URL: baseUrl,
      BRHID_API_TOKEN: SECRET_TOKEN,
      BRHID_CONFIG_DIR: path.join(tmpDir, "empty-cfg"),
    });
    assert.equal(res.status, 0);
    const parsed = JSON.parse(res.stdout);
    assert.equal(parsed.ok, true);
    assert.deepEqual(Object.keys(parsed.data.articles[0]), ["id", "title"]);
    const last = recordedRequests.at(-1);
    assert.equal(last.headers["x-brhid-agent"], "test-agent-1");
  });

  it("maps HTTP errors to semantic exit codes (401->3, 403->4, 404->5, 423->6)", async () => {
    const r401 = await runCli(["article", "list"], {
      BRHID_BASE_URL: baseUrl,
      BRHID_API_TOKEN: "brhid_sk_INVALID_TOKEN_123456789012345",
      BRHID_CONFIG_DIR: configDir,
    });
    assert.equal(r401.status, 3);

    const payloadPath = path.join(tmpDir, "s.json");
    writeFileSync(payloadPath, JSON.stringify({ siteName: "X" }));
    const r403 = await runCli(["settings", "set", "brand", "--from-json", payloadPath, "--safety", "full", "--confirm"], {
      BRHID_BASE_URL: baseUrl,
      BRHID_API_TOKEN: SECRET_TOKEN,
      BRHID_CONFIG_DIR: configDir,
    });
    assert.equal(r403.status, 4);

    const r404 = await runCli(["article", "get", "missing"], {
      BRHID_BASE_URL: baseUrl,
      BRHID_API_TOKEN: SECRET_TOKEN,
      BRHID_CONFIG_DIR: configDir,
    });
    assert.equal(r404.status, 5);
  });

  it("blocks risky commands via Safety Mode and requires --confirm / --confirm-id (exit code 8)", async () => {
    const env = { BRHID_BASE_URL: baseUrl, BRHID_API_TOKEN: SECRET_TOKEN, BRHID_CONFIG_DIR: configDir };

    // Blocked in safe mode
    const blocked = await runCli(["article", "publish", "art-test-1"], { ...env, BRHID_SAFETY_MODE: "safe" });
    assert.equal(blocked.status, 8);
    assert.equal(JSON.parse(blocked.stdout).error.code, "SAFETY_MODE_BLOCKED");

    // Dry-run succeeds even in safe mode (exit 0)
    const dry = await runCli(["article", "publish", "art-test-1", "--dry-run"], { ...env, BRHID_SAFETY_MODE: "safe" });
    assert.equal(dry.status, 0);
    assert.equal(JSON.parse(dry.stdout).meta.dryRun, true);

    // Editorial mode without --confirm -> exit 8
    const noConfirm = await runCli(["article", "publish", "art-test-1"], { ...env, BRHID_SAFETY_MODE: "editorial" });
    assert.equal(noConfirm.status, 8);
    assert.equal(JSON.parse(noConfirm.stdout).error.code, "CONFIRMATION_REQUIRED");

    // Permanent delete without --confirm-id -> exit 8
    const noId = await runCli(["article", "delete", "art-test-1", "--permanent", "--confirm"], {
      ...env,
      BRHID_SAFETY_MODE: "full",
    });
    assert.equal(noId.status, 8);
  });

  it("round-trips all 16 ArticleBlock types through pull -> validate -> diff -> push with lock/unlock", async () => {
    const env = { BRHID_BASE_URL: baseUrl, BRHID_API_TOKEN: SECRET_TOKEN, BRHID_CONFIG_DIR: configDir };
    const mdPath = path.join(tmpDir, "draft.md");

    const pull = await runCli(["article", "pull", "art-test-1", "--out", mdPath], env);
    assert.equal(pull.status, 0, pull.stderr);
    const md = readFileSync(mdPath, "utf8");
    assert.ok(md.includes(":::callout"));
    assert.ok(md.includes(":::chart"));
    assert.ok(md.includes(":::timeline"));
    assert.ok(md.includes(":::related"));
    assert.ok(md.includes(":::poll"));

    const val = await runCli(["article", "validate", mdPath], env);
    assert.equal(val.status, 0, val.stdout);
    assert.equal(JSON.parse(val.stdout).data.blockCount, 16);

    // Modify title and push
    writeFileSync(mdPath, md.replace("Uji Coba Integrasi", "Pembaruan Integrasi"));
    const diff = await runCli(["article", "diff", mdPath], env);
    assert.equal(diff.status, 0);
    assert.equal(JSON.parse(diff.stdout).data.changed, true);

    recordedRequests.length = 0;
    const push = await runCli(["article", "push", mdPath, "--change-note", "Uji push"], env);
    assert.equal(push.status, 0, push.stdout + push.stderr);

    // Verify lock -> POST -> unlock order and 16 blocks preserved
    const methods = recordedRequests.map((r) => `${r.method} ${r.pathname} ${r.body?.lockAction ?? ""}`.trim());
    assert.ok(methods.includes("PATCH /api/articles/art-test-1 lock"));
    assert.ok(methods.includes("POST /api/articles"));
    assert.ok(methods.includes("PATCH /api/articles/art-test-1 unlock"));
    const postReq = recordedRequests.find((r) => r.method === "POST" && r.pathname === "/api/articles");
    assert.equal(postReq.body.blocks.length, 16);

    // Verify unlock still runs when POST returns 409 Conflict
    recordedRequests.length = 0;
    forceConflict = true;
    const conflictPush = await runCli(["article", "push", mdPath], env);
    forceConflict = false;
    assert.equal(conflictPush.status, 6);
    assert.ok(recordedRequests.some((r) => r.body?.lockAction === "unlock"), "Lock must be released on error!");

    // Verify 423 Locked returns exit code 6
    forceArticleLocked = true;
    const lockedPush = await runCli(["article", "push", mdPath], env);
    forceArticleLocked = false;
    assert.equal(lockedPush.status, 6);
    assert.equal(JSON.parse(lockedPush.stdout).error.code, "ARTICLE_LOCKED");
  });

  it("serves MCP JSON-RPC 2.0 over stdio and enforces safety gates", async () => {
    const child = spawn(process.execPath, [cliEntry, "mcp", "serve"], {
      env: {
        ...process.env,
        BRHID_BASE_URL: baseUrl,
        BRHID_API_TOKEN: SECRET_TOKEN,
        BRHID_SAFETY_MODE: "safe",
        BRHID_CONFIG_DIR: configDir,
      },
      stdio: ["pipe", "pipe", "pipe"],
    });

    const responses = [];
    let buf = "";
    child.stdout.on("data", (chunk) => {
      buf += chunk.toString("utf8");
      while (buf.includes("\n")) {
        const idx = buf.indexOf("\n");
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (line) responses.push(JSON.parse(line));
      }
    });

    const waitFor = async (count) => {
      const start = Date.now();
      while (responses.length < count && Date.now() - start < 5000) {
        await new Promise((r) => setTimeout(r, 25));
      }
    };

    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} })}\n`);
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} })}\n`);
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "brhid_doctor", arguments: {} } })}\n`);
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "brhid_article_publish", arguments: { id: "art-test-1" } } })}\n`);

    await waitFor(4);
    child.stdin.end();
    await new Promise((r) => child.on("close", r));

    assert.equal(responses.length, 4);
    const byId = (id) => responses.find((r) => r.id === id);
    assert.equal(byId(1).result.serverInfo.name, "brhid-mcp");
    assert.ok(byId(2).result.tools.length >= 25);
    const doctorPayload = JSON.parse(byId(3).result.content[0].text);
    assert.equal(doctorPayload.ok, true);
    assert.equal(doctorPayload.data.authenticated, true);
    assert.equal(byId(4).result.isError, true);
    assert.ok(byId(4).result.content[0].text.includes("SAFETY_MODE_BLOCKED"));
  });
});
