import { z } from "zod";
import { registerDescriptor } from "../registry.js";
import { assertSafety } from "../safety.js";

/** Registers additional registry descriptors so `brhid schema` & `brhid mcp serve` expose all domains. */
export function registerExtraDescriptors(): void {
  const readTools: Array<{
    name: string;
    cliPath: string;
    description: string;
    category: string;
    endpoint: string;
    scopes: string[];
    query?: Record<string, string>;
  }> = [
    { name: "expert.list", cliPath: "expert list", description: "Daftar profil Kolom Pakar.", category: "expert", endpoint: "/api/experts", scopes: ["studio:read"], query: { scope: "studio" } },
    { name: "category.list", cliPath: "category list", description: "Daftar rubrik aktif berita.", category: "taxonomy", endpoint: "/api/categories", scopes: [] },
    { name: "tag.list", cliPath: "tag list", description: "Daftar topik/tag portal.", category: "taxonomy", endpoint: "/api/tags", scopes: [] },
    { name: "series.list", cliPath: "series list", description: "Daftar Liputan Khusus (SpecialSeries).", category: "taxonomy", endpoint: "/api/series", scopes: [] },
    { name: "location.list", cliPath: "location list", description: "Daftar preset kota/lokasi liputan.", category: "taxonomy", endpoint: "/api/locations", scopes: [] },
    { name: "template.list", cliPath: "template list", description: "Daftar templat blok artikel.", category: "taxonomy", endpoint: "/api/templates", scopes: ["studio:read"] },
    { name: "homepage.get", cliPath: "homepage get", description: "Ambil konfigurasi beranda (published, draft, history).", category: "homepage", endpoint: "/api/homepage", scopes: ["studio:read"] },
    { name: "page.list", cliPath: "page list", description: "Daftar halaman statis CMS.", category: "site", endpoint: "/api/pages", scopes: [] },
    { name: "nav.list", cliPath: "nav list", description: "Daftar menu navigasi Header & Footer.", category: "site", endpoint: "/api/navigation", scopes: [] },
    { name: "redirect.list", cliPath: "redirect list", description: "Daftar pengalihan URL 301/302.", category: "site", endpoint: "/api/redirects", scopes: ["studio:read"] },
    { name: "settings.get", cliPath: "settings get", description: "Baca konfigurasi situs studio (rahasia disensor).", category: "site", endpoint: "/api/settings", scopes: ["settings:read"], query: { scope: "studio" } },
    { name: "poll.list", cliPath: "poll list", description: "Daftar jajak pendapat pembaca.", category: "community", endpoint: "/api/polls", scopes: [] },
    { name: "newsletter.list", cliPath: "newsletter list", description: "Daftar pelanggan & kampanye buletin.", category: "distribute", endpoint: "/api/newsletter", scopes: ["newsletter:draft"] },
    { name: "push.list", cliPath: "push list", description: "Daftar riwayat notifikasi kilas.", category: "distribute", endpoint: "/api/push", scopes: ["push:send"] },
    { name: "ads.list", cliPath: "ads list", description: "Daftar slot iklan & kampanye sponsor.", category: "ads", endpoint: "/api/ads", scopes: ["ads:manage"] },
    { name: "users.list", cliPath: "users list", description: "Daftar akun tim redaksi.", category: "users", endpoint: "/api/users", scopes: ["studio:read"] },
    { name: "token.list", cliPath: "token list", description: "Daftar kunci akses API & agen (metadata saja).", category: "auth", endpoint: "/api/tokens", scopes: ["tokens:manage"] },
    { name: "feed.list", cliPath: "feed list", description: "Umpan publik portal BRH Indonesia.", category: "feed", endpoint: "/api/public/feed", scopes: [] },
  ];

  for (const t of readTools) {
    registerDescriptor({
      name: t.name,
      cliPath: t.cliPath,
      description: t.description,
      category: t.category,
      risk: "read",
      minSafetyMode: "safe",
      requiredScopes: t.scopes as never,
      inputSchema: z.object({}),
      execute: async (_input, client) => client.request(t.endpoint, { query: t.query }),
    });
  }

  registerDescriptor({
    name: "article.note.add",
    cliPath: "article note add <articleId>",
    description: "Tambah catatan internal redaksi pada artikel.",
    category: "article",
    risk: "low",
    minSafetyMode: "safe",
    requiredScopes: ["articles:notes"],
    inputSchema: z.object({
      articleId: z.string().min(1),
      message: z.string().min(1).max(1000),
    }),
    execute: async (input, client, ctx) => {
      if (ctx.dryRun) return { dryRun: true, ...input };
      return client.request(`/api/articles/${encodeURIComponent(String(input.articleId))}/notes`, {
        method: "POST",
        body: { message: input.message },
      });
    },
  });

  registerDescriptor({
    name: "article.schedule",
    cliPath: "article schedule <id>",
    description: "Jadwalkan berita tayang pada waktu ISO-8601 tertentu.",
    category: "article",
    risk: "high",
    minSafetyMode: "editorial",
    requiredScopes: ["articles:publish"],
    requiresConfirm: "confirm",
    inputSchema: z.object({
      id: z.string().min(1),
      scheduledAt: z.string().min(1),
    }),
    execute: async (input, client, ctx) => {
      assertSafety({
        currentMode: client.config.safetyMode,
        minMode: "editorial",
        actionLabel: `article schedule ${input.id}`,
        requiresConfirm: "confirm",
        confirmFlag: ctx.confirm,
        dryRun: ctx.dryRun,
      });
      if (ctx.dryRun) return { dryRun: true, ...input };
      return client.request(`/api/articles/${encodeURIComponent(String(input.id))}`, {
        method: "PATCH",
        body: { status: "SCHEDULED", scheduledAt: input.scheduledAt },
      });
    },
  });

  registerDescriptor({
    name: "article.trash",
    cliPath: "article trash <id>",
    description: "Pindahkan artikel ke Tempat Sampah (soft-delete idempoten).",
    category: "article",
    risk: "medium",
    minSafetyMode: "editorial",
    requiredScopes: ["articles:delete_trash"],
    requiresConfirm: "confirm",
    inputSchema: z.object({ id: z.string().min(1) }),
    execute: async (input, client, ctx) => {
      assertSafety({
        currentMode: client.config.safetyMode,
        minMode: "editorial",
        actionLabel: `article trash ${input.id}`,
        requiresConfirm: "confirm",
        confirmFlag: ctx.confirm,
        dryRun: ctx.dryRun,
      });
      if (ctx.dryRun) return { dryRun: true, id: input.id };
      return client.request(`/api/articles/${encodeURIComponent(String(input.id))}`, {
        method: "DELETE",
      });
    },
  });

  registerDescriptor({
    name: "live.post",
    cliPath: "live post <articleId>",
    description: "Kirim pembaruan liputan langsung baru.",
    category: "live",
    risk: "medium",
    minSafetyMode: "safe",
    requiredScopes: ["live:write"],
    inputSchema: z.object({
      articleId: z.string().min(1),
      content: z.string().min(4).max(3000),
      title: z.string().optional(),
      imageUrl: z.string().optional(),
      imageCaption: z.string().optional(),
      isPinned: z.boolean().optional(),
    }),
    execute: async (input, client, ctx) => {
      if (ctx.dryRun) return { dryRun: true, ...input };
      const { articleId, ...body } = input;
      return client.request(`/api/articles/${encodeURIComponent(String(articleId))}/live`, {
        method: "POST",
        body,
      });
    },
  });

  registerDescriptor({
    name: "submission.update",
    cliPath: "submission update <id>",
    description: "Perbarui status aduan warga / hak jawab / koreksi.",
    category: "community",
    risk: "medium",
    minSafetyMode: "editorial",
    requiredScopes: ["community:moderate"],
    inputSchema: z.object({
      id: z.string().min(1),
      status: z.enum(["NEW", "IN_REVIEW", "RESOLVED", "ARCHIVED"]).optional(),
      assignedToId: z.string().nullable().optional(),
      resolutionNote: z.string().nullable().optional(),
    }),
    execute: async (input, client, ctx) => {
      assertSafety({
        currentMode: client.config.safetyMode,
        minMode: "editorial",
        actionLabel: `submission update ${input.id}`,
        dryRun: ctx.dryRun,
      });
      if (ctx.dryRun) return { dryRun: true, ...input };
      return client.request("/api/submissions", { method: "PATCH", body: input });
    },
  });

  registerDescriptor({
    name: "cron.tick",
    cliPath: "cron tick",
    description: "Terbitkan artikel terjadwal jatuh tempo & jalankan housekeeping.",
    category: "distribute",
    risk: "medium",
    minSafetyMode: "editorial",
    requiredScopes: ["cron:trigger"],
    inputSchema: z.object({}),
    execute: async (_input, client, ctx) => {
      assertSafety({
        currentMode: client.config.safetyMode,
        minMode: "editorial",
        actionLabel: "cron tick",
        dryRun: ctx.dryRun,
      });
      if (ctx.dryRun) return { dryRun: true };
      return client.request("/api/cron/publish-tick", { method: "POST" });
    },
  });
}
