import type { EditorPermissions } from "./news-types";

export const ALL_TOKEN_SCOPES = [
  "studio:read",
  "articles:write_draft",
  "articles:submit_review",
  "articles:publish",
  "articles:placement",
  "articles:archive",
  "articles:delete_trash",
  "articles:delete_permanent",
  "articles:notes",
  "articles:revisions",
  "articles:corrections",
  "live:write",
  "live:moderate",
  "media:upload",
  "media:manage",
  "media:delete",
  "copilot:use",
  "taxonomy:write",
  "homepage:draft",
  "homepage:publish",
  "pages:write",
  "nav:write",
  "redirects:write",
  "settings:read",
  "settings:write",
  "cache:refresh",
  "community:moderate",
  "newsletter:draft",
  "newsletter:send",
  "push:send",
  "ads:manage",
  "cron:trigger",
  "analytics:read",
  "analytics:experiments",
  "audit:read",
  "users:manage",
  "experts:manage",
  "tokens:manage",
] as const;

export type TokenScope = (typeof ALL_TOKEN_SCOPES)[number];

export type SafetyMode = "safe" | "editorial" | "full";

export type TokenPresetId = "reporter" | "editor" | "moderator" | "analyst" | "admin";

export interface TokenPresetDefinition {
  id: TokenPresetId;
  label: string;
  shortLabel: string;
  recommended?: boolean;
  safetyMode: SafetyMode;
  summary: string;
  cannotDo: string;
  scopes: TokenScope[];
}

export const TOKEN_PRESETS: Record<TokenPresetId, TokenPresetDefinition> = {
  reporter: {
    id: "reporter",
    label: "Reporter AI",
    shortLabel: "Reporter",
    recommended: true,
    safetyMode: "safe",
    summary: "Menulis draf berita, unggah foto, cek EYD, dan ajukan ke redaktur.",
    cannotDo: "Tidak bisa langsung menerbitkan atau menghapus permanen.",
    scopes: [
      "studio:read",
      "articles:write_draft",
      "articles:submit_review",
      "articles:notes",
      "media:upload",
      "copilot:use",
    ],
  },
  editor: {
    id: "editor",
    label: "Redaktur AI",
    shortLabel: "Redaktur",
    safetyMode: "editorial",
    summary: "Meninjau, menyunting, menjadwalkan, menerbitkan berita, & kelola liputan langsung.",
    cannotDo: "Tidak bisa mengubah pengaturan situs, akun tim, atau mengirim buletin massal.",
    scopes: [
      "studio:read",
      "articles:write_draft",
      "articles:submit_review",
      "articles:publish",
      "articles:placement",
      "articles:archive",
      "articles:notes",
      "articles:revisions",
      "articles:corrections",
      "live:write",
      "live:moderate",
      "media:upload",
      "media:manage",
      "copilot:use",
      "homepage:draft",
    ],
  },
  moderator: {
    id: "moderator",
    label: "Moderator AI",
    shortLabel: "Moderator",
    safetyMode: "editorial",
    summary: "Menyaring komentar pembaca, menindaklanjuti aduan/hak jawab, & jajak pendapat.",
    cannotDo: "Tidak bisa mengubah berita atau pengaturan situs.",
    scopes: ["studio:read", "community:moderate"],
  },
  analyst: {
    id: "analyst",
    label: "Analis (Baca Saja)",
    shortLabel: "Analis",
    safetyMode: "safe",
    summary: "Hanya membaca daftar berita, statistik pembaca, dan jejak audit untuk laporan.",
    cannotDo: "Tidak bisa membuat, mengubah, atau menghapus data apa pun.",
    scopes: ["studio:read", "analytics:read", "audit:read"],
  },
  admin: {
    id: "admin",
    label: "Admin Penuh",
    shortLabel: "Admin",
    safetyMode: "full",
    summary: "Seluruh akses sesuai izin akun pemilik kunci (untuk otomasi senior).",
    cannotDo: "Tetap wajib konfirmasi ulang (--confirm) untuk aksi publik atau hapus permanen.",
    scopes: [...ALL_TOKEN_SCOPES],
  },
};

export const TOKEN_PRESET_LIST: TokenPresetDefinition[] = [
  TOKEN_PRESETS.reporter,
  TOKEN_PRESETS.editor,
  TOKEN_PRESETS.moderator,
  TOKEN_PRESETS.analyst,
  TOKEN_PRESETS.admin,
];

export interface TokenScopeGroup {
  label: string;
  items: Array<{ scope: TokenScope; label: string }>;
}

export const TOKEN_SCOPE_GROUPS: TokenScopeGroup[] = [
  {
    label: "Baca Umum",
    items: [{ scope: "studio:read", label: "Baca daftar & detail naskah, media, agenda" }],
  },
  {
    label: "Naskah & Redaksi",
    items: [
      { scope: "articles:write_draft", label: "Buat & sunting draf berita" },
      { scope: "articles:submit_review", label: "Ajukan draf ke meja review" },
      { scope: "articles:publish", label: "Terbitkan & jadwalkan berita" },
      { scope: "articles:placement", label: "Atur Berita Utama & Kilas" },
      { scope: "articles:archive", label: "Arsipkan & cabut berita" },
      { scope: "articles:delete_trash", label: "Pindahkan ke & pulihkan dari Sampah" },
      { scope: "articles:delete_permanent", label: "Hapus berita secara permanen" },
      { scope: "articles:notes", label: "Tambah catatan internal redaksi" },
      { scope: "articles:revisions", label: "Lihat & pulihkan riwayat revisi" },
      { scope: "articles:corrections", label: "Tambah/hapus ralat & hak jawab" },
    ],
  },
  {
    label: "Liputan Langsung",
    items: [
      { scope: "live:write", label: "Kirim pembaruan liputan langsung" },
      { scope: "live:moderate", label: "Setujui, sematkan, & hapus entri live" },
    ],
  },
  {
    label: "Media & Asisten AI",
    items: [
      { scope: "media:upload", label: "Unggah foto, PDF, & audio" },
      { scope: "media:manage", label: "Ubah keterangan, kredit, & titik fokus media" },
      { scope: "media:delete", label: "Hapus aset media dari galeri" },
      { scope: "copilot:use", label: "Gunakan asisten EYD, judul, tag, & intisari" },
    ],
  },
  {
    label: "Kurasi & Situs",
    items: [
      { scope: "taxonomy:write", label: "Kelola rubrik, tag, seri, kota, & templat" },
      { scope: "homepage:draft", label: "Simpan draf tata letak beranda" },
      { scope: "homepage:publish", label: "Terbitkan & rollback tata letak beranda" },
      { scope: "pages:write", label: "Kelola halaman statis CMS" },
      { scope: "nav:write", label: "Kelola menu header & footer" },
      { scope: "redirects:write", label: "Kelola pengalihan URL 301/302" },
      { scope: "settings:read", label: "Baca pengaturan situs & cadangan" },
      { scope: "settings:write", label: "Ubah pengaturan situs" },
      { scope: "cache:refresh", label: "Segarkan cache portal publik" },
    ],
  },
  {
    label: "Komunitas & Distribusi",
    items: [
      { scope: "community:moderate", label: "Moderasi komentar, aduan, & polling" },
      { scope: "newsletter:draft", label: "Buat draf buletin email" },
      { scope: "newsletter:send", label: "Kirim buletin massal ke pelanggan" },
      { scope: "push:send", label: "Kirim notifikasi kilas (push)" },
      { scope: "ads:manage", label: "Kelola slot & kampanye iklan" },
      { scope: "cron:trigger", label: "Jalankan penerbitan terjadwal (cron tick)" },
    ],
  },
  {
    label: "Analitik & Tata Kelola",
    items: [
      { scope: "analytics:read", label: "Lihat laporan analitik pembaca" },
      { scope: "analytics:experiments", label: "Tetapkan pemenang uji judul A/B" },
      { scope: "audit:read", label: "Lihat jejak audit redaksi" },
      { scope: "users:manage", label: "Kelola akun tim redaksi" },
      { scope: "experts:manage", label: "Kelola profil & clearance pakar" },
      { scope: "tokens:manage", label: "Buat & cabut kunci akses CLI/agen" },
    ],
  },
];

const VALID_SCOPE_SET = new Set<string>(ALL_TOKEN_SCOPES);

export function isValidTokenScope(value: string): value is TokenScope {
  return VALID_SCOPE_SET.has(value);
}

export function isValidTokenPreset(value: string): value is TokenPresetId {
  return Object.prototype.hasOwnProperty.call(TOKEN_PRESETS, value);
}

export function parseTokenScopes(raw: string | null | undefined): TokenScope[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(parsed.filter((item): item is TokenScope => typeof item === "string" && VALID_SCOPE_SET.has(item))),
    );
  } catch {
    return [];
  }
}

export function resolveDefaultSafetyMode(
  preset: string | null | undefined,
  scopes?: readonly string[] | null,
): SafetyMode {
  if (preset && isValidTokenPreset(preset)) {
    return TOKEN_PRESETS[preset].safetyMode;
  }
  if (!scopes || scopes.length === 0) return "safe";
  const set = new Set(scopes);
  if (
    set.has("settings:write") ||
    set.has("users:manage") ||
    set.has("articles:delete_permanent") ||
    set.has("newsletter:send") ||
    set.has("push:send") ||
    set.has("tokens:manage")
  ) {
    return "full";
  }
  if (
    set.has("articles:publish") ||
    set.has("articles:archive") ||
    set.has("community:moderate") ||
    set.has("homepage:publish")
  ) {
    return "editorial";
  }
  return "safe";
}

function hasAny(set: ReadonlySet<string>, candidates: readonly TokenScope[]): boolean {
  for (const c of candidates) {
    if (set.has(c)) return true;
  }
  return false;
}

export function intersectPermissionsWithScopes(
  perms: EditorPermissions,
  scopes: readonly string[],
): EditorPermissions {
  const set = new Set(scopes);
  return {
    canManageAccounts: perms.canManageAccounts && hasAny(set, ["users:manage"]),
    canEditAnyArticle:
      perms.canEditAnyArticle &&
      hasAny(set, ["articles:write_draft", "articles:publish", "articles:corrections", "articles:revisions"]),
    canPublish: perms.canPublish && hasAny(set, ["articles:publish"]),
    canArchive: perms.canArchive && hasAny(set, ["articles:archive"]),
    canSetPlacement: perms.canSetPlacement && hasAny(set, ["articles:placement"]),
    canDeleteArticle:
      perms.canDeleteArticle && hasAny(set, ["articles:delete_trash", "articles:delete_permanent"]),
    canAssignAuthor: perms.canAssignAuthor && hasAny(set, ["articles:publish", "users:manage"]),
    canWriteExpertColumn:
      perms.canWriteExpertColumn && hasAny(set, ["articles:write_draft", "experts:manage"]),
    canManageExperts: perms.canManageExperts && hasAny(set, ["experts:manage"]),
    canUploadMedia: perms.canUploadMedia && hasAny(set, ["media:upload", "media:manage", "media:delete"]),
    canManageRubrics: perms.canManageRubrics && hasAny(set, ["taxonomy:write"]),
    canManageHomepage: perms.canManageHomepage && hasAny(set, ["homepage:draft", "homepage:publish"]),
    canManagePages: perms.canManagePages && hasAny(set, ["pages:write", "nav:write", "redirects:write"]),
    canManageAds: perms.canManageAds && hasAny(set, ["ads:manage"]),
    canDistribute: perms.canDistribute && hasAny(set, ["newsletter:draft", "newsletter:send", "push:send"]),
    canModerateCommunity: perms.canModerateCommunity && hasAny(set, ["community:moderate"]),
    canViewAnalytics: perms.canViewAnalytics && hasAny(set, ["analytics:read", "analytics:experiments"]),
    canManageSettings:
      perms.canManageSettings &&
      hasAny(set, ["settings:read", "settings:write", "cache:refresh", "redirects:write"]),
    canViewAuditLog: perms.canViewAuditLog && hasAny(set, ["audit:read"]),
  };
}
