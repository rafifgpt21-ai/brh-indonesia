# Rencana Pengembangan CLI `brhid` untuk Operasi AI Agent

**Nama CLI (usulan):** `brhid` (`@brhid/cli`)  
**Target aplikasi:** BRH Indonesia Newsroom OS (`brhid-web`)  
**Status:** Diimplementasikan (Fase 0–4)  

---

## 1. Ringkasan Eksekutif & Tujuan

Dokumen ini merancang **CLI *agent-first* (`brhid`)** agar AI agent (Claude Code, Codex, Gemini CLI, agen orkestrasi internal, maupun alur kerja otomatis) dapat mengoperasikan seluruh siklus kerja **BRH Indonesia Newsroom OS**—mulai dari riset & agenda liputan, penulisan naskah 16 blok, unggah media ke R2/DAM, pemeriksaan EYD, tinjauan redaksi, liputan langsung, moderasi komunitas, kurasi beranda, hingga analitik dan pemeliharaan sistem—secara **terstruktur, deterministik, hemat token, dan aman secara redaksional**.

### Mengapa HTTP API-First (Bukan Akses Langsung ke Database)?

Dari audit kode saat ini, seluruh logika bisnis krusial berada di Route Handler Next.js ([`src/app/api/`](../src/app/api/)):

- **RBAC & Clearance berlapis:** 8 peran (`EditorRole`), 19 izin granular (`EditorPermissions`), pembatasan rubrik (`allowedCategories`), dan *clearance* Kolom Pakar (`ExpertEditorClearance`) di [`src/lib/permissions.ts`](../src/lib/permissions.ts).
- **Integritas konten & SEO:** Validasi Zod, sanitasi HTML (`sanitizeRichHtml`), deduplikasi slug, pembuatan **301 `UrlRedirect` otomatis** saat slug berita terbit berubah, serta sinkronisasi indeks pencarian **FTS5** (`syncArticleSearchIndex`).
- **Tata kelola redaksi:** Snapshot revisi otomatis (`ArticleRevision`), kunci sunting 10 menit (`423 Locked`), transisi publikasi atomik, pencatatan `AuditLog`, serta distribusi Telegram/Webhook.
- **Invalidasi cache portal:** `invalidateCacheTags()` dan `revalidatePath()` di [`src/lib/cache-tags.ts`](../src/lib/cache-tags.ts) **hanya bekerja di dalam konteks server Next.js** (diabaikan jika dipanggil dari luar proses server).

> **Keputusan arsitektur utama:** CLI `brhid` wajib beroperasi melalui **HTTP REST API** aplikasi (lokal `http://localhost:3000` maupun produksi `https://brh.id`), bukan menyentuh Turso/Prisma secara langsung. Akses lokal langsung hanya dibatasi untuk utilitas infrastruktur yang memang sudah ada (`db:bootstrap`, `db:seed-placeholders`).

---

## 2. Audit Kondisi Saat Ini & Prasyarat Backend

Berdasarkan pembacaan langsung atas kode sumber saat ini, terdapat **6 celah teknis** yang perlu ditutup di sisi backend sebelum/bersamaan dengan pembangunan CLI agar operasi AI agent benar-benar aman dan stabil:

| # | Temuan di Kode Saat Ini | Risiko bagi AI Agent | Solusi Backend (Backwards-Compatible) |
| :-: | --- | --- | --- |
| 1 | [`src/lib/auth.ts`](../src/lib/auth.ts) hanya membaca cookie `brhid_session`. Login ([`/api/auth/login`](../src/app/api/auth/login/route.ts)) memerlukan kredensial manusia + TOTP 2FA dan terkena `LoginRateLimit`. | AI agent terpaksa memakai sesi manusia berizin penuh, rentan kedaluwarsa, tidak bisa dibatasi *scope*, dan tidak terbedakan di `AuditLog`. | Tambah model **`ApiToken`** di Prisma (`brhid_sk_...`, hash SHA-256) dengan dukungan header `Authorization: Bearer <token>` di `getCurrentSession()`, lengkap dengan *scope* eksplisit dan identitas agen. |
| 2 | [`/api/auth/me`](../src/app/api/auth/me/route.ts) hanya mengembalikan objek `account` mentah tanpa ringkasan izin efektif yang sudah diselesaikan. | Agen harus menebak apakah ia boleh menerbitkan, menghapus, atau menulis untuk rubrik/pakar tertentu. | Perluas respons `/api/auth/me` dengan `authType`, `effectivePermissions`, `tokenScopes`, `allowedCategories`, dan `clearedExpertIds`. |
| 3 | [`POST /api/articles`](../src/app/api/articles/route.ts) menuntut *full payload* (upsert penuh), sementara [`PATCH /api/articles/[id]`](../src/app/api/articles/%5Bid%5D/route.ts) hanya menerima `status`, `isLead`, `isBreaking`, `liveBlogStatus`, `restoreFromTrash`, dan `lockAction`. | Jika agen mengirim payload parsial ke `POST /api/articles`, kolom lain bisa tertimpa nilai default (`blocks: []`, `tags: []`, `isLead: false`). | Tambahkan dukungan **`expectedUpdatedAt`** (optimistic concurrency → `409 Conflict`) pada `POST`/`PATCH`, serta perluas `PATCH /api/articles/[id]` (atau mekanisme *safe Read-Modify-Write + Lock* di CLI) untuk pembaruan parsial metadata/blok. |
| 4 | `GET /api/articles?scope=studio` di [`src/app/api/articles/route.ts`](../src/app/api/articles/route.ts) membatasi hasil tetap `take: 250` tanpa paginasi kursor/halaman dan menyaring `q` di memori. | Boros token dan memotong arsip bila jumlah artikel > 250. | Tambahkan parameter `page`, `pageSize` (default `20`, maks `100`), `authorId`, `expertId`, dan `sort` pada `scope=studio`. |
| 5 | [`src/lib/audit.ts`](../src/lib/audit.ts) mencatat `actorId` dan `actorName`, tetapi belum membedakan apakah aksi dilakukan manusia di web atau AI agent via CLI. | Sulit melacak pertanggungjawaban editorial (Pedoman Media Siber Dewan Pers) ketika agen bekerja atas nama akun redaksi. | Isi `detailJson` otomatis dengan `{ via: "cli" \| "web", tokenId, tokenLabel, agentName }` dan dukung header opsional `X-BRHID-Agent`. |
| 6 | Belum ada endpoint *healthcheck* ringan khusus CLI (saat ini metrik kesehatan menempel di `/api/settings?scope=studio` yang mensyaratkan `canManageSettings`). | Agen dengan peran `REPORTER`/`DESK_EDITOR` tidak bisa memeriksa konektivitas server, DB, dan R2 lewat `brhid doctor`. | Tambah `GET /api/health` ringan (mengembalikan `{ ok, version, databaseConnected, r2Connected, serverTimeWib }`). |

---

## 3. Arsitektur Sistem CLI (`brhid`)

```text
┌──────────────────────────────────────────────────────────────────────┐
│                   AI Agents / Humans / CI Pipelines                  │
│   Claude Code · Codex · Gemini CLI · Antigravity · Shell · Cron      │
└──────────────────┬─────────────────────────────┬─────────────────────┘
                   │ Shell / Subprocess          │ MCP over stdio (Opsional)
                   ▼                             ▼
┌──────────────────────────────────────────────────────────────────────┐
│                       @brhid/cli (cli/)                              │
│  ┌──────────────┐  ┌────────────────┐  ┌──────────────────────────┐  │
│  │ Command Tree │  │ Safety & Policy│  │ Output Formatter         │  │
│  │ (Commander)  │  │ Engine         │  │ (JSON / JSONL / Table /  │  │
│  │ + Schema Gen │  │ (safe/editorial│  │  Markdown; stdout vs     │  │
│  │              │  │  --dry-run,    │  │  stderr terpisah ketat)  │  │
│  │              │  │  --confirm)    │  │                          │  │
│  └──────┬───────┘  └───────┬────────┘  └─────────────┬────────────┘  │
│         └──────────────────┼─────────────────────────┘               │
│                            ▼                                         │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │ Core SDK & Content Pipeline                                    │  │
│  │ · Typed HTTP Client (Node 20+ fetch/FormData, retry, backoff)  │  │
│  │ · Auth & Credential Store (Env Token / 0600 profile / Cookie)  │  │
│  │ · Markdown + Frontmatter ↔ 16-Block ArticleBlock Converter     │  │
│  │ · Article Lock Manager (acquire → RMW → release on exit/trap)  │  │
│  │ · Shared Isomorphic Schemas (Zod + src/lib/article-blocks.ts)  │  │
│  └─────────────────────────┬──────────────────────────────────────┘  │
└────────────────────────────┼─────────────────────────────────────────┘
                             │ HTTPS + Authorization: Bearer brhid_sk_...
                             │ (atau Cookie brhid_session untuk mode dev)
                             ▼
┌──────────────────────────────────────────────────────────────────────┐
│            BRH Indonesia Next.js App (/api/* — 45+ Routes)           │
│  Auth + Scoped Token · RBAC/Clearance · Zod · Sanitizer · Lock (423) │
│  Revision · 301 Redirect · FTS5 · AuditLog · Cache Revalidation      │
└──────────────┬───────────────────────────────────────┬───────────────┘
               ▼                                       ▼
      Turso Cloud (LibSQL)                      Cloudflare R2 (DAM)
```

### Prinsip Desain Arsitektur

1. **Zero-Impact terhadap Build Vercel:** Kode CLI ditempatkan di direktori terpisah (`cli/`) dengan `package.json` dan `tsconfig.json` sendiri, dibundel menggunakan `tsup` ke `cli/dist/brhid.mjs` sehingga tidak memengaruhi *bundle size* atau *cold start* Next.js.
2. **Satu Sumber Kebenaran (*Single Source of Truth*):** Tipe data & konversi blok (`ArticleBlock`, `ALL_BLOCK_TYPES`, `markdownToBlocks`, `blocksToPlainText`) dibagikan dari modul isomorfik (tanpa `"server-only"`) agar validasi lokal di CLI 100% selaras dengan server.
3. **Dual Interface dari Satu Registry:** Setiap perintah didefinisikan secara deklaratif (nama, deskripsi, Zod input schema, *risk level*, *required permissions*, handler). Dari satu definisi ini dihasilkan:
   - Subcommand CLI (`brhid <resource> <action>`),
   - JSON Schema introspeksi (`brhid schema <cmd>`),
   - Server **MCP (`brhid mcp serve`)** di fase lanjutan tanpa menulis ulang logika bisnis.

---

## 4. Model Autentikasi, RBAC, & Keamanan AI Agent

### 4.1 Skema `ApiToken` di Prisma

Tambahkan model baru di [`prisma/schema.prisma`](../prisma/schema.prisma):

```prisma
model ApiToken {
  id          String        @id @default(cuid())
  name        String        // Misal: "Agent Reporter Nasional"
  prefix      String        // 12 karakter awal untuk identifikasi, misal "brhid_sk_a1b2"
  tokenHash   String        @unique // SHA-256 hex dari raw token (tidak pernah disimpan plaintext)
  accountId   String        // Tautan ke EditorAccount (disarankan akun bot khusus)
  scopesJson  String        @default("[]") // Daftar scope izin eksplisit
  isAgent     Boolean       @default(true)
  agentName   String?       // Label agen untuk AuditLog, misal "claude-reporter-v1"
  expiresAt   DateTime?
  lastUsedAt  DateTime?
  revokedAt   DateTime?
  createdAt   DateTime      @default(now())

  account     EditorAccount @relation(fields: [accountId], references: [id], onDelete: Cascade)

  @@index([accountId, revokedAt])
  @@index([expiresAt])
}
```

Format token: `brhid_sk_<32-byte-base64url>` (hanya ditampilkan **satu kali** saat pembuatan).

### 4.2 Izin Efektif = Irisan (*Least-Privilege Intersection*)

Ketika request datang membawa `Authorization: Bearer brhid_sk_...`:

```text
EffectivePermission = AccountRolePermissions(account) ∩ TokenScopes(token)
```

- Token yang ditautkan ke `CHIEF_EDITOR` namun hanya diberi scope `["articles:read", "articles:write_draft", "media:upload"]` **tetap ditolak (`403`)** jika mencoba menerbitkan artikel, menghapus permanen, atau mengubah pengaturan situs.
- Batasan `allowedCategories` dan `ExpertEditorClearance` milik `EditorAccount` **tetap berlaku penuh** sehingga agen desk Ekonomi tidak dapat menulis di rubrik Investigasi atau mengatasnamakan Pakar tanpa *clearance*.

#### Preset Scope Siap Pakai (*Zero-Guessing*)

Agar operator tidak perlu memilih puluhan scope secara manual setiap kali membuat token, backend dan CLI menyediakan **5 preset bawaan** (tetap bisa dikustomisasi bila perlu):

| Preset (`--preset`) | Cocok Untuk | Safety Mode Default | Scope yang Diaktifkan Otomatis |
| --- | --- | :---: | --- |
| **`reporter`** | Agen penulis draf, riset, & unggah foto | `safe` | `studio:read`, `articles:write_draft`, `articles:submit_review`, `articles:notes`, `media:upload`, `copilot:use` |
| **`editor`** | Agen redaktur meja (review, jadwal, terbit) | `editorial` | Semua `reporter` + `articles:publish`, `articles:placement`, `articles:archive`, `articles:revisions`, `articles:corrections`, `live:write`, `live:moderate`, `media:manage`, `homepage:draft` |
| **`moderator`** | Agen moderasi komentar, aduan, & polling | `editorial` | `studio:read`, `community:moderate` |
| **`analyst`** | Agen pemantau metrik & laporan berkala (read-only) | `safe` | `studio:read`, `analytics:read`, `audit:read` |
| **`admin`** | Otomasi operasional senior / DevOps | `full` | Seluruh scope sesuai izin akun induk (tetap wajib `--confirm` untuk aksi destruktif/publik) |

#### Daftar Scope Token Granular (untuk Mode Kustom)

| Kelompok Scope | Nilai Scope | Cakupan |
| --- | --- | --- |
| Baca Umum | `studio:read` | Daftar/detail artikel studio, media, agenda, rubrik, tag, seri, pakar |
| Naskah | `articles:write_draft`, `articles:submit_review`, `articles:publish`, `articles:placement`, `articles:archive`, `articles:delete_trash`, `articles:delete_permanent` | Granular sesuai tahapan redaksi |
| Kolaborasi | `articles:notes`, `articles:revisions`, `articles:corrections`, `live:write`, `live:moderate` | Catatan, revisi, ralat/hak jawab, liputan langsung |
| Media & AI | `media:upload`, `media:manage`, `media:delete`, `copilot:use` | Unggah/kelola DAM R2 & Asisten AI |
| Kurasi & Situs | `taxonomy:write`, `homepage:draft`, `homepage:publish`, `pages:write`, `nav:write`, `redirects:write`, `settings:read`, `settings:write`, `cache:refresh` | Pengelolaan struktur & tampilan portal |
| Komunitas & Distribusi | `community:moderate`, `newsletter:draft`, `newsletter:send`, `push:send`, `ads:manage`, `cron:trigger` | Komentar, aduan, polling, buletin, push, iklan |
| Tata Kelola | `analytics:read`, `analytics:experiments`, `audit:read`, `users:manage`, `experts:manage`, `tokens:manage` | Analitik, audit, tim, pakar, token |

### 4.3 Mode Keselamatan CLI (*Safety Profiles*)

Selain pembatasan server-side, CLI menerapkan lapisan *client-side guardrail* yang dapat dikunci via env `BRHID_SAFETY_MODE`:

| Mode | Peruntukan | Perilaku |
| --- | --- | --- |
| **`safe` (Default AI Agent)** | Agen otonom (penulis draf, riset, moderasi ringan) | Mengizinkan baca, buat/ubah `DRAFT` & `IN_REVIEW`, catatan, unggah media, copilot, buat agenda. **Memblokir di klien** sebelum HTTP dikirim untuk `publish`, `retract`, `delete --permanent`, `homepage publish`, `newsletter send`, `push broadcast`, `settings set`, `users` mutasi, dan `media delete --force`. |
| **`editorial`** | Agen redaktur dengan pengawasan / CI redaksi | Membuka `publish`, `schedule`, `archive`, `homepage save-draft`, moderasi komunitas, dan `cron tick`, tetapi tetap mewajibkan `--confirm` untuk aksi publikasi/siaran. |
| **`full`** | Operator senior / skrip administrasi eksplisit | Membuka seluruh perintah sesuai izin token server; aksi destruktif/publik tetap mewajibkan `--confirm` (atau `--confirm-id <id>` untuk hapus permanen). |

### 4.4 Guardrail Operasional Wajib

1. **`--dry-run` di semua perintah mutasi:** Melakukan validasi Zod lokal, mengecek izin dari cache kapabilitas, mengecek status kunci sunting (`lockedBy`), menampilkan diff/ringkasan dampak, dan **keluar dengan kode `0` tanpa mengubah data**.
2. **Konfirmasi eksplisit tanpa prompt interaktif:** AI agent tidak boleh terjebak prompt `y/N`! Jika aksi berisiko tinggi dijalankan tanpa `--confirm`, CLI langsung gagal dengan **exit code `8`** dan memberi pesan JSON yang menjelaskan dampak dan flag tepat yang dibutuhkan (misal: `"Memerlukan --confirm karena akan mengirim email ke 1.240 pelanggan aktif"`).
3. **Kepatuhan kunci sunting (`423 Locked`):** Sebelum mengubah artikel, CLI memanggil `lockAction: "lock"`, mengeksekusi pembaruan, lalu melepas `unlock` di blok `finally`. Jika sedang disunting manusia, CLI gagal bersih dengan **exit code `6`** beserta nama editor pemegang kunci. Tidak pernah otomatis memanggil `force_lock` kecuali `--force-lock` diberikan eksplisit.
4. **Transparansi AI (`aiDisclosure`):** Konfigurasi profil dapat menetapkan `defaultAiDisclosure` (misal `"Disusun dengan bantuan AI dan diverifikasi redaksi BRH Indonesia"`) yang otomatis terisi pada naskah buatan agen bila belum diisi.
5. **Konfigurasi & Penyimpanan Kredensial:**
   - Prioritas konfigurasi: Flag CLI (`--base-url`, `--token`) → Environment (`BRHID_BASE_URL`, `BRHID_API_TOKEN`, `BRHID_PROFILE`, `BRHID_SAFETY_MODE`) → File profil `~/.config/brhid/config.json` (izin `0600`).
   - Mendukung multi-profil (`local`, `staging`, `prod`) dengan penanda `production: true` yang mengaktifkan pengamanan ekstra.
   - Token dan field rahasia (`integrations.*`) selalu disensor (`brhid_sk_••••`) di log dan `stderr`.

---

## 5. Setup & Onboarding Super Mudah (< 60 Detik)

Target pengalaman instalasi: **manusia atau AI agent harus bisa terhubung, terverifikasi, dan siap menjalankan perintah pertama dalam waktu kurang dari 1 menit** tanpa mengedit file JSON secara manual atau menghafal daftar scope.

### 5.1 Jalur 1 — Setup 1-Klik via Ruang Redaksi (Paling Mudah untuk Manusia)

Di Ruang Redaksi (**Pengaturan / Akun → Token API & Agen**), Master Admin cukup:
1. Klik **"Buat Token Agen"**.
2. Pilih akun redaksi/bot, isi nama agen, dan pilih **Preset** (`Reporter AI`, `Redaktur AI`, `Moderator AI`, `Analis Read-Only`, atau `Admin`).
3. Klik **"Terbitkan"** — sistem langsung menampilkan **3 tab siap salin-tempel** (token hanya tampil sekali):
   - **Tab Terminal (1 baris):**
     ```bash
     brhid init --url https://brh.id --token brhid_sk_xxxx --profile prod
     ```
   - **Tab Environment (`.env` / CI / Sandbox Agent):**
     ```bash
     BRHID_BASE_URL=https://brh.id
     BRHID_API_TOKEN=brhid_sk_xxxx
     BRHID_SAFETY_MODE=safe
     ```
   - **Tab MCP (Claude Code / Cursor / T3 Code):** blok JSON konfigurasi `mcpServers` siap tempel.

### 5.2 Jalur 2 — Instalasi & Wizard Interaktif di Terminal

Dari dalam repositori `brhid-web-2`, cukup jalankan **1 perintah setup**:

```bash
# 1. Build CLI dan daftarkan perintah global `brhid` sekaligus (1 kali saja)
npm run cli:setup

# 2. Jalankan wizard setup interaktif (atau tempel 1 baris dari Ruang Redaksi)
brhid init
```

Apa yang otomatis dilakukan `brhid init`:
1. Menanyakan (atau membaca dari flag): **URL server** (default `http://localhost:3000` untuk lokal atau `https://brh.id`), **metode autentikasi** (tempel `BRHID_API_TOKEN` *atau* login akun redaksi untuk langsung menerbitkan token agen otomatis), **nama profil** (`local`/`prod`), dan **safety mode** (`safe`/`editorial`/`full`).
2. Menyimpan profil secara aman ke `~/.config/brhid/config.json` dengan izin `0600` (di Windows: ACL khusus user aktif).
3. **Otomatis menjalankan pengecekan koneksi (`doctor`) + kapabilitas (`capabilities`)** di akhir wizard, lalu mencetak ringkasan siap pakai:
   ```text
   ✓ Terhubung ke https://brh.id (DB: OK · R2: OK)
   ✓ Masuk sebagai: Bot Reporter Nasional (REPORTER · preset: reporter)
   ✓ Safety Mode: safe · Rubrik: Nasional, Ekonomi
   → Coba perintah pertama: brhid article list --limit 5
   ```

> **Untuk pengembangan lokal (`localhost:3000`):** tersedia pintasan `brhid init --local` yang langsung menargetkan `http://localhost:3000`, meminta login redaksi lokal, dan otomatis menerbitkan token dev ber-preset tanpa harus membuka browser.

### 5.3 Jalur 3 — Mode *Zero-Config* untuk AI Agent, CI, & Container

AI agent di sandbox/CI **tidak perlu menjalankan `brhid init` maupun membuat file konfigurasi**. Cukup sediakan 2 variabel lingkungan:

```bash
export BRHID_BASE_URL="https://brh.id"
export BRHID_API_TOKEN="brhid_sk_xxxx"
# Opsional (default otomatis "safe" bila tidak disetel):
export BRHID_SAFETY_MODE="safe"

# Langsung bisa dipakai:
brhid capabilities
```

### 5.4 Setup Otomatis Ekosistem AI Agent (`brhid agent setup`)

Agar AI agent (Claude Code, Codex, Gemini CLI, Cursor, T3 Code) langsung memahami cara kerja `brhid` tanpa pengguna menyalin dokumentasi manual, disediakan perintah:

```bash
# Pilih target agen secara otomatis/eksplisit:
brhid agent setup --target claude   # Pasang skill/instruksi + opsional MCP
brhid agent setup --target codex
brhid agent setup --target cursor
brhid agent setup --print           # Cetak panduan ringkas ke stdout untuk ditempel manual
```

### 5.5 Pergantian Profil Tanpa Ribet

Untuk berpindah antara `local`, `staging`, dan `prod` cukup 1 perintah (atau override per perintah dengan `--profile prod`):

```bash
brhid profile list
brhid profile use local
brhid profile use prod
```

---

## 6. Kontrak *Agent-First* (Dirancang Khusus untuk AI Agent)

### 6.1 Output Terstruktur & Pemisahan Stream

- **Auto-JSON untuk non-TTY:** Jika `!process.stdout.isTTY` (yaitu saat dipanggil AI agent lewat shell) atau flag `--json` aktif, `stdout` **hanya** mencetak JSON valid. Progress, peringatan, dan log debug hanya dikirim ke `stderr`.
- **Format didukung:** `--format json` (default non-TTY), `--format jsonl` (streaming baris-per-baris untuk daftar panjang), `--format table` (default TTY manusia), `--format markdown` (untuk membaca/mengekspor artikel).
- **Amplop respons standar:**

```json
{
  "ok": true,
  "command": "article.create",
  "data": {
    "id": "cm4x9abc...",
    "slug": "pemerintah-percepat-transisi-energi",
    "status": "DRAFT",
    "url": "https://brh.id/berita/pemerintah-percepat-transisi-energi"
  },
  "meta": {
    "profile": "prod",
    "dryRun": false,
    "durationMs": 184,
    "warnings": []
  }
}
```

Amplop error standar yang memandu pemulihan agen:

```json
{
  "ok": false,
  "command": "article.publish",
  "error": {
    "code": "ARTICLE_LOCKED",
    "httpStatus": 423,
    "message": "Naskah sedang disunting oleh Budi Santoso.",
    "retryable": true,
    "hint": "Tunggu hingga kunci sunting dilepas (maks. 10 menit tidak aktif) atau gunakan --force-lock jika diizinkan."
  },
  "meta": {
    "profile": "prod",
    "durationMs": 92
  }
}
```

### 6.2 Peta Exit Code Semantik

| Exit Code | Arti | Tindakan yang Harus Diambil AI Agent |
| :-: | --- | --- |
| `0` | Sukses (termasuk `--dry-run` valid) | Lanjutkan langkah berikutnya |
| `1` | Error tak terduga / kesalahan internal CLI | Laporkan error & hentikan operasi berantai |
| `2` | Argumen / validasi Zod / format Markdown salah | Baca `error.issues`, perbaiki input/flag, lalu ulangi |
| `3` | Tidak terautentikasi / token kedaluwarsa (`401`) | Berhenti; minta operator memperbarui `BRHID_API_TOKEN` |
| `4` | Ditolak izin RBAC / Rubrik / Clearance Pakar (`403`) | Berhenti atau turunkan aksi (misal simpan ke `IN_REVIEW` alih-alih `PUBLISHED`) |
| `5` | Resource tidak ditemukan (`404`) | Cek ulang `id`/`slug` melalui perintah `list` |
| `6` | Konflik data / slug bentrok / kunci sunting aktif (`409`/`423`) | Tarik ulang versi terbaru (`article pull`) atau tunggu editor melepas kunci |
| `7` | Rate limit / jaringan / server error sementara (`429`/`5xx`) | Boleh *retry* otomatis dengan *exponential backoff* |
| `8` | Diblokir *Safety Mode* atau perlu `--confirm` | Jalankan `--dry-run`, minta persetujuan manusia, atau eskalasi ke mode sesuai kebijakan |

### 6.3 Introspeksi Diri (*Self-Discovery*) & Efisiensi Token

1. **`brhid capabilities`** — Satu panggilan ringkas yang menggabungkan `/api/auth/me`, daftar rubrik aktif (`/api/categories`), lokasi (`/api/locations`), templat (`/api/templates`), serta daftar pakar yang dapat ditulis agen (`/api/experts?scope=studio`). Agen cukup memanggil perintah ini sekali di awal sesi agar tidak pernah salah menebak rubrik, format, atau izin.
2. **`brhid schema [command]`** — Mengeluarkan JSON Schema lengkap (argumen, flag, enum valid seperti 16 tipe blok, contoh pemanggilan, level risiko) agar agen bisa memverifikasi sintaks tanpa *hallucination*.
3. **`brhid agent guide`** — Mencetak panduan ringkas (< 1.200 token) berformat Markdown yang menjelaskan alur kerja standar, *safety mode*, dan larangan keras (juga disimpan sebagai file skill di repo agar otomatis dimuat agen pengembang).
4. **Proyeksi field & hemat konteks:** Semua perintah `list` mendukung `--fields id,slug,title,status,category`, `--limit N` (default `20`), `--page N`, dan `--compact`. Secara default, daftar artikel **tidak menyertakan** `blocks` dan `content` penuh.

---

## 7. Alur Penulisan Naskah & Pemetaan 16 Tipe Blok

BRH Indonesia memakai model konten terstruktur **16 tipe blok** (`ALL_BLOCK_TYPES` di [`src/lib/article-blocks.ts`](../src/lib/article-blocks.ts)):
`text`, `image`, `quote`, `callout`, `video`, `pdf`, `link`, `contact`, `gallery`, `comparison`, `chart`, `timeline`, `social`, `audio`, `related`, `poll`.

Karena AI agent paling akurat menulis dalam **Markdown + YAML Frontmatter**, CLI menyediakan konverter dua arah (**lossless untuk blok standar** dan mendukung JSON penuh untuk blok kompleks):

### 7.1 Contoh Format File Naskah Agen (`draft.md`)

```markdown
---
title: "Pemerintah Percepat Integrasi Transportasi Publik Jabodetabek"
summary: "Kementerian Perhubungan menyiapkan integrasi tarif dan jadwal antarmoda mulai kuartal kedua tahun depan."
category: "Nasional"
format: "DEEP_DIVE"
status: "DRAFT"
location: "Jakarta"
tags: ["Transportasi", "Jabodetabek", "Kebijakan Publik"]
coverImage: "/api/media/uploads/cover/2026-12/commuter-line.webp"
coverCaption: "Penumpang memadati stasiun transit utama Jakarta pada jam sibuk pagi."
coverCredit: "BRH Indonesia / Tim Liputan"
keyTakeaways:
  - "Tarif terintegrasi ditargetkan memangkas biaya komuter hingga 22%."
  - "Uji coba tahap pertama mencakup KRL, MRT, LRT, dan Transjakarta."
  - "Evaluasi dilakukan berkala setiap 90 hari bersama pemda."
seoTitle: "Integrasi Tarif Transportasi Jabodetabek Mulai Tahun Depan"
seoDescription: "Skema tarif terintegrasi antarmoda Jabodetabek memangkas biaya harian penumpang hingga 22 persen."
aiDisclosure: "Draf awal dirangkum dengan bantuan AI dan disunting oleh meja redaksi BRH Indonesia."
---

:::callout{tone="accent" title="Fakta Kunci"}
- Target uji coba: Kuartal II 2027.
- Cakupan awal: 4 moda utama Jabodetabek.
- Estimasi penghematan: hingga 22% per perjalanan pulang-pergi.
:::

**JAKARTA —** Kementerian Perhubungan bersama pemerintah daerah penyangga menyepakati skema integrasi tarif antarmoda...

## Dampak bagi Komuter Harian

Penyatuan sistem pembayaran memungkinkan penumpang berpindah moda tanpa dikenai tarif dasar berulang.

:::quote{title="Dr. Rina Kusuma" caption="Pengamat Transportasi Perkotaan"}
Integrasi tarif hanya efektif bila dibarengi kepastian waktu tunggu dan rute pengumpan di kawasan permukiman.
:::

:::chart{type="bar" unit="%" title="Porsi Pengguna Angkutan Umum Jabodetabek" caption="Sumber: Survei Komuter 2024–2026"}
2024: 24
2025: 29
2026: 35
:::

:::timeline{title="Tahapan Implementasi"}
- 2026 Q4 | Finalisasi Regulasi | Penetapan skema subsidi silang antardaerah.
- 2027 Q2 | Uji Coba Terbatas | Integrasi tiket digital pada 12 stasiun hub.
- 2027 Q4 | Penerapan Penuh | Berlaku di seluruh koridor Jabodetabek.
:::

:::related{title="Baca Juga"}
- proyek-mrt-fase-2-jakarta
- evaluasi-subsidi-transportasi-publik
:::
```

### 7.2 Alur Sunting Aman (*Pull → Validate → Diff → Push*)

```bash
# 1. Tarik artikel ke file lokal (menyimpan metadata id + updatedAt untuk optimistic lock)
brhid article pull <id-atau-slug> --out ./draft.md

# 2. Validasi lokal (panjang judul/ringkasan, tipe blok, ketersediaan rubrik, cek EYD)
brhid article validate ./draft.md --eyd

# 3. Lihat perubahan sebelum mengirim ke server
brhid article diff ./draft.md

# 4. Simulasi penyimpanan tanpa mengubah server
brhid article push ./draft.md --dry-run

# 5. Simpan perubahan (otomatis: acquire lock → cek updatedAt → POST → release lock)
brhid article push ./draft.md --change-note "Perbaikan data statistik paragraf 3"
```

---

## 8. Taksonomi Lengkap Perintah CLI (`brhid`)

Seluruh **45 API route** di [`src/app/api/`](../src/app/api/) dipetakan ke 17 domain perintah yang konsisten (`brhid <domain> <aksi>`):

### 8.1 Setup, Autentikasi, Profil, & Introspeksi

| Perintah | Endpoint API | Izin / Guardrail | Kegunaan |
| --- | --- | --- | --- |
| `brhid init` | `/api/health` + `/api/auth/me` (+ opsional `/api/tokens`) | Interaktif / 1-baris flag | Wizard setup cepat (< 60 detik), simpan profil `0600`, & auto-verifikasi koneksi |
| `brhid profile list\|use\|remove` | Lokal (`0600`) | — | Lihat, pindah aktif, atau hapus profil (`local`/`staging`/`prod`) |
| `brhid auth login` | `POST /api/auth/login` | Cookie/Session (dev/manusia) | Masuk interaktif/TOTP & simpan sesi atau buat token otomatis |
| `brhid auth token-set` | Lokal (`0600`) | — | Simpan `BRHID_API_TOKEN` ke profil bernama |
| `brhid auth whoami` | `GET /api/auth/me` | Autentikasi | Tampilkan akun aktif, peran, tipe auth, izin |
| `brhid auth logout` | `POST /api/auth/logout` | Autentikasi | Hapus sesi aktif |
| `brhid auth sessions list\|revoke` | `GET, DELETE /api/account/sessions` | Autentikasi | Pantau & cabut sesi perangkat |
| `brhid auth profile update` | `PATCH /api/account/profile` | Autentikasi | Ubah profil akun sendiri |
| `brhid token list\|create\|revoke` | `GET, POST, DELETE /api/tokens` *(baru)* | `tokens:manage` / `SUPER_ADMIN` | Kelola token agen dengan `--preset reporter\|editor\|moderator\|analyst\|admin` atau `--scopes` |
| `brhid capabilities` | Multi-GET (`/auth/me`, `/categories`, `/experts`, `/locations`, `/templates`) | Autentikasi | Ringkasan kapabilitas agen sekali panggil |
| `brhid schema [cmd]` | Lokal | Publik | Keluarkan JSON Schema perintah & enum |
| `brhid doctor` | `GET /api/health` *(baru)* + `/api/auth/me` | Publik/Auth | Cek koneksi API, DB Turso, R2, dan validitas token |
| `brhid agent guide` | Lokal | Publik | Cetak instruksi operasional ringkas untuk LLM |
| `brhid agent setup` | Lokal | Publik | Pasang otomatis skill/config untuk Claude Code, Codex, Gemini CLI, Cursor, atau cetak snippet |

### 8.2 Berita & Siklus Redaksi (`article`)

| Perintah | Endpoint API | Izin / Guardrail | Kegunaan |
| --- | --- | --- | --- |
| `brhid article list` | `GET /api/articles?scope=studio` | Autentikasi | Filter `--status`, `--category`, `--q`, `--trash`, `--fields`, `--limit` |
| `brhid article get <id\|slug>` | `GET /api/articles/[id]` | Autentikasi / Publik | Ambil detail lengkap artikel & catatan redaksi |
| `brhid article create` | `POST /api/articles` | `canUseCategory`, Clearance | Buat draf dari `--from-markdown`, `--from-json`, stdin, atau `--template` |
| `brhid article update <id>` | `POST /api/articles` (via RMW + Lock) | `canEditArticle` | Ubah sebagian field/blok tanpa menimpa field lain |
| `brhid article pull\|push\|diff\|validate` | `GET` / `POST /api/articles` + `lock` | `canEditArticle` | Alur sunting berbasis file Markdown/JSON lokal |
| `brhid article submit <id>` | `PATCH /api/articles/[id]` (`status: IN_REVIEW`) | Penulis / Editor | Ajukan draf ke meja review |
| `brhid article publish <id>` | `PATCH /api/articles/[id]` (`status: PUBLISHED`) | `canPublish` + **`--confirm`** | Terbitkan langsung (termasuk webhook/Telegram) |
| `brhid article schedule <id> --at <ISO>` | `POST` + `PATCH /api/articles/[id]` | `canPublish` + **`--confirm`** | Jadwalkan tayang pada waktu WIB tertentu |
| `brhid article placement <id>` | `PATCH /api/articles/[id]` | `canSetPlacement` + `--confirm` | Atur `--lead true\|false` dan `--breaking true\|false` |
| `brhid article archive <id>` | `PATCH /api/articles/[id]` (`status: ARCHIVED`) | `canArchive` + `--confirm` | Tarik artikel ke arsip |
| `brhid article retract <id> --reason "..."` | `PATCH /api/articles/[id]` (`status: RETRACTED`) | `canArchive` + **`--confirm`** | Cabut berita resmi sesuai Pedoman Dewan Pers |
| `brhid article trash <id>` | `DELETE /api/articles/[id]` | `canDeleteSpecificArticle` | Soft-delete idempoten ke Tempat Sampah |
| `brhid article restore <id>` | `PATCH /api/articles/[id]` (`restoreFromTrash: true`) | Pemilik / `canDeleteArticle` | Pulihkan naskah dari Sampah ke `DRAFT` |
| `brhid article delete <id> --permanent` | `DELETE /api/articles/[id]?permanent=1` | `canDeleteArticle` + **`--confirm-id <id>`** | Hapus permanen (+ bersihkan media R2 tak terpakai) |
| `brhid article lock\|unlock\|force-lock <id>` | `PATCH /api/articles/[id]` (`lockAction`) | Editor | Kelola kunci sunting kolaboratif |
| `brhid article note add <id> --message "..."` | `POST /api/articles/[id]/notes` | Autentikasi | Tambah catatan internal redaksi |
| `brhid article revision list\|restore <id>` | `GET, POST /api/articles/[id]/revisions` | `canEditArticle` + `--confirm` | Lihat riwayat versi & pulihkan revisi sebelumnya |
| `brhid article correction list\|add\|delete <id>` | `GET, POST, DELETE /api/articles/[id]/corrections` | `canEditAnyArticle` / `canPublish` | Tambah catatan `UPDATE`, `CORRECTION`, atau `RIGHT_OF_REPLY` |

### 8.3 Liputan Langsung (`live`)

| Perintah | Endpoint API | Izin / Guardrail | Kegunaan |
| --- | --- | --- | --- |
| `brhid live list <articleId\|slug>` | `GET /api/articles/[id]/live` | Publik / Auth | Lihat entri liputan langsung (termasuk `PENDING` jika auth) |
| `brhid live post <articleId>` | `POST /api/articles/[id]/live` | Autentikasi | Kirim pembaruan baru (`--title`, `--content`, `--image-url`, `--pin`) |
| `brhid live approve\|pin\|edit <articleId> <entryId>` | `PATCH /api/articles/[id]/live` | `canPublish` / `canEditAnyArticle` | Setujui entri reporter, sematkan, atau sunting |
| `brhid live delete <articleId> <entryId>` | `DELETE /api/articles/[id]/live?entryId=...` | Penulis entri / Editor | Hapus entri |
| `brhid live status <articleId> --state LIVE\|ENDED` | `PATCH /api/articles/[id]` | `canEditArticle` | Tandai liputan masih berlangsung atau selesai |

### 8.4 Pustaka Media / DAM (`media`)

| Perintah | Endpoint API | Izin / Guardrail | Kegunaan |
| --- | --- | --- | --- |
| `brhid media upload <file>` | `POST /api/media/upload` | `canUploadMedia` | Unggah `image`, `cover`, `pdf`, `audio`, `banner`, `avatar` beserta `--folder`, `--caption`, `--credit` (otomatis validasi ukuran & MIME lokal sebelum kirim) |
| `brhid media list` | `GET /api/media/assets` | Autentikasi | Cari aset (`--q`, `--kind`, `--folder`) beserta `usageCount` dan daftar artikel pemakai |
| `brhid media update <id>` | `PATCH /api/media/assets` | `canUploadMedia` | Perbarui `altText`, `caption`, `credit`, `focalX/Y`, `licenseType`, `licenseExpiresAt`, `folder`, `--apply-focal` |
| `brhid media delete <id>` | `DELETE /api/media/assets?id=...` | `canUploadMedia` + `--confirm` | Hapus aset (otomatis menolak `409` jika sedang dipakai artikel kecuali `--force --confirm`) |

### 8.5 Asisten AI Redaksi (`copilot`)

| Perintah | Endpoint API | Izin / Guardrail | Kegunaan |
| --- | --- | --- | --- |
| `brhid copilot takeaways` | `POST /api/ai/copilot` (`task: takeaways`) | Autentikasi | Hasilkan 3 poin intisari dari file/artikel/stdin |
| `brhid copilot headlines` | `POST /api/ai/copilot` (`task: headlines`) | Autentikasi | Sarankan 3 alternatif judul optimal SEO/Discover |
| `brhid copilot tags` | `POST /api/ai/copilot` (`task: tags`) | Autentikasi | Sarankan 5 topik/tag relevan |
| `brhid copilot eyd` | `POST /api/ai/copilot` (`task: eyd_check`) | Autentikasi | Pemeriksaan ejaan KBBI/EYD V & keterbacaan |
| `brhid copilot summary` | `POST /api/ai/copilot` (`task: summary`) | Autentikasi | Ringkasan 1 kalimat padat (120–180 karakter) |

### 8.6 Agenda Liputan & Kolom Pakar (`assignment`, `expert`)

| Perintah | Endpoint API | Izin / Guardrail | Kegunaan |
| --- | --- | --- | --- |
| `brhid assignment list\|create\|update\|delete` | `GET, POST, PATCH, DELETE /api/assignments` | Autentikasi (`canModerateCommunity` jika dari `sourceSubmissionId`) | Kelola pitch, penugasan reporter, prioritas, tenggat |
| `brhid assignment start-draft <id>` | `PATCH /api/assignments` (`action: start_draft`) | Autentikasi | 1-klik konversi agenda menjadi draf artikel tertaut (idempoten) |
| `brhid expert list\|get\|create\|update\|delete` | `GET, POST /api/experts`, `GET, PATCH, DELETE /api/experts/[id]` | Baca: Auth/Publik; Mutasi: `canManageExperts` | Kelola profil Kolom Pakar & daftar `clearedEditorIds` |

### 8.7 Taksonomi & Templat (`category`, `tag`, `series`, `location`, `template`)

| Perintah | Endpoint API | Izin | Kegunaan |
| --- | --- | --- | --- |
| `brhid category list\|create\|update\|delete` | `/api/categories` | `canManageRubrics` | Kelola rubrik, hierarki, warna aksen, dan lead editor |
| `brhid tag list\|create\|update\|delete` | `/api/tags` | `canManageRubrics` | Kelola tag & penanda `isTrending` |
| `brhid series list\|create\|update\|delete` | `/api/series` | `canManageRubrics` | Kelola Liputan Khusus (`SpecialSeries`) & urutan bab artikel |
| `brhid location list\|create\|delete` | `/api/locations` | `canManageRubrics` | Kelola preset lokasi/kota liputan |
| `brhid template list\|create\|delete` | `/api/templates` | Editor | Kelola templat blok artikel |

### 8.8 Tata Letak Beranda, Halaman Statis, Navigasi, Redirect, & Pengaturan (`homepage`, `page`, `nav`, `redirect`, `settings`)

| Perintah | Endpoint API | Izin / Guardrail | Kegunaan |
| --- | --- | --- | --- |
| `brhid homepage get` | `GET /api/homepage` | Autentikasi | Ambil konfigurasi `published`, `draft`, dan `history` |
| `brhid homepage save-draft --from-json <file>` | `POST /api/homepage` (`save_draft`) | `canManageHomepage` | Simpan draf zona beranda, *breaking ticker*, & *announcement* |
| `brhid homepage publish --from-json <file>` | `POST /api/homepage` (`publish`) | `canManageHomepage` + **`--confirm`** | Terbitkan tata letak baru (arsipkan sebelumnya ke `HISTORY`) |
| `brhid homepage restore <layoutId>` | `POST /api/homepage` (`restore`) | `canManageHomepage` + **`--confirm`** | Rollback cepat ke versi beranda sebelumnya |
| `brhid page list\|save\|delete` | `/api/pages` | `canManagePages` | Kelola halaman statis CMS (Tentang, Pedoman, Redaksi, dll.) |
| `brhid nav list\|create\|update\|delete` | `/api/navigation` | `canManagePages` | Kelola menu Header & Footer |
| `brhid redirect list\|create\|delete` | `/api/redirects` | `canManagePages` | Kelola pengalihan URL 301/302 |
| `brhid settings get` | `GET /api/settings?scope=studio` | `canManageSettings` | Baca konfigurasi `brand`, `company`, `seo`, `features`, `integrations` (masked) |
| `brhid settings set <group> --from-json <file>` | `PATCH /api/settings` | `canManageSettings` + **`--confirm`** | Perbarui grup pengaturan tertentu |
| `brhid settings cache-refresh` | `PATCH /api/settings` (`cache_refresh`) | `canManageSettings` | Segarkan cache seluruh portal publik |
| `brhid settings backup --out backup.json` | `GET /api/settings?action=export` | `canManageSettings` | Unduh arsip JSON penuh konten & konfigurasi |

### 8.9 Komunitas, Distribusi, Iklan, Analitik, Tim, & Audit

| Perintah | Endpoint API | Izin / Guardrail | Kegunaan |
| --- | --- | --- | --- |
| `brhid comment list\|moderate\|delete` | `/api/comments` | `canModerateCommunity` | Moderasi komentar (`APPROVED`, `HIDDEN`, `SPAM`) |
| `brhid submission list\|update` | `/api/submissions` | `canModerateCommunity` / `canEditAnyArticle` / `canManageAds` | Tindak lanjuti aduan warga, hak jawab, rilis pers, kontak iklan |
| `brhid poll list\|create\|update\|delete` | `/api/polls` | `canModerateCommunity` / `canEditAnyArticle` | Kelola jajak pendapat pembaca |
| `brhid newsletter list\|save-draft` | `GET, POST /api/newsletter` | `canDistribute` | Lihat pelanggan & buat draf buletin |
| `brhid newsletter send` | `POST /api/newsletter` (`send_campaign`) | `canDistribute` + **`--confirm`** | Kirim email massal via Resend ke pelanggan aktif |
| `brhid push list\|send` | `GET, POST /api/push` | `canDistribute` + **`--confirm`** | Kirim notifikasi kilas ke perangkat terdaftar |
| `brhid cron tick` | `POST /api/cron/publish-tick` | Auth / `CRON_SECRET` | Terbitkan artikel terjadwal jatuh tempo, arsipkan kedaluwarsa, bersihkan sampah > 30 hari |
| `brhid ads list\|save\|delete` | `/api/ads` | `canManageAds` | Kelola slot iklan & kampanye |
| `brhid analytics report` | `GET /api/analytics?days=30` | `canViewAnalytics` | Ringkasan tayangan, *completion rate*, sumber trafik, tren harian, `--format csv` |
| `brhid analytics experiment-resolve <id> --winner A\|B` | `PATCH /api/analytics` | `canPublish` + `--confirm` | Tetapkan judul pemenang uji A/B |
| `brhid users list\|authors\|contacts\|create\|update\|delete` | `/api/users`, `/api/users/[id]` | `canManageAccounts` (penuh) + `--confirm` | Kelola akun redaksi, peran, *custom permissions*, dan rubrik |
| `brhid audit list` | `GET /api/audit` | `canViewAuditLog` | Telusuri jejak audit (`--entity-type`, `--limit`) |
| `brhid feed list` | `GET /api/public/feed` | Publik | Verifikasi tampilan umpan publik portal |
| `brhid mcp serve` | Lokal (stdio) | Sesuai profil/token | Ekspos seluruh perintah sebagai tool MCP (Fase 4) |

---

## 9. Contoh Skenario Operasi AI Agent End-to-End

### Skenario A: Agen Reporter Menulis Berita & Mengirim ke Meja Review (`mode: safe`)

```bash
# 1. Agen memeriksa identitas, rubrik yang diizinkan, & koneksi
brhid capabilities

# 2. Ambil agenda liputan yang ditugaskan
brhid assignment list --fields id,title,category,priority,dueDate,status

# 3. Konversi agenda menjadi draf tertaut secara idempoten
brhid assignment start-draft cm4assign01

# 4. Unggah foto liputan ke DAM R2
brhid media upload ./lapangan.webp --kind cover --folder "Nasional" \
  --caption "Suasana rapat koordinasi di Jakarta" --credit "BRH Indonesia"

# 5. Tarik draf, susun isi Markdown + blok kutipan/callout, lalu validasi EYD
brhid article pull cm4art09 --out ./draft.md
brhid copilot eyd --from-markdown ./draft.md
brhid copilot takeaways --from-markdown ./draft.md

# 6. Simulasikan & simpan perubahan draf
brhid article push ./draft.md --dry-run
brhid article push ./draft.md --change-note "Lengkapi naskah 5W+1H dan intisari"

# 7. Kirim ke meja review & tinggalkan catatan sumber untuk redaktur
brhid article submit cm4art09
brhid article note add cm4art09 --message "Data kutipan sudah dicocokkan dengan rilis resmi Kemenhub."
```

### Skenario B: Agen Desk Editor Meninjau & Menjadwalkan Tayang (`mode: editorial`)

```bash
# 1. Lihat antrean IN_REVIEW di rubrik Ekonomi
brhid article list --status IN_REVIEW --category Ekonomi --fields id,slug,title,author,updatedAt

# 2. Baca naskah lengkap + catatan reporter
brhid article get cm4art09

# 3. Cek kualitas judul & saran tag
brhid copilot headlines --article cm4art09
brhid copilot eyd --article cm4art09

# 4. Jadwalkan tayang esok pagi pukul 07:00 WIB (simulasi dulu lalu eksekusi)
brhid article schedule cm4art09 --at "2026-12-17T07:00:00+07:00" --dry-run
brhid article schedule cm4art09 --at "2026-12-17T07:00:00+07:00" --confirm
```

### Skenario C: Agen Moderator Komunitas & Laporan Mingguan

```bash
# 1. Tinjau komentar PENDING & aduan warga baru
brhid comment list --status PENDING --limit 30
brhid submission list --status NEW --limit 20

# 2. Teruskan aduan layak liput ke Agenda Liputan (atomik + idempoten)
brhid assignment create --title "Investigasi Layanan Air Bersih Utara" \
  --category "Kota & Daerah" --priority HIGH --source-submission cm4sub12

# 3. Tarik laporan performa 7 hari terakhir untuk ringkasan rapat redaksi
brhid analytics report --days 7 --json
```

---

## 10. Struktur Direktori & Stack Teknis

### Pilihan Dependensi Minimalis

- **Runtime:** Node.js `>=20.19.0` (selaras dengan `engines` di [`package.json`](../package.json)) memanfaatkan `fetch`, `FormData`, `Blob`, dan `node:fs/promises` bawaan tanpa *HTTP library* berat.
- **Parser CLI:** `commander` (stabil, ringan, mendukung subcommand bertingkat dan auto-help).
- **Validasi & Schema:** `zod` v4 (sudah ada di repo) + konversi ke JSON Schema bawaan Zod v4 (`z.toJSONSchema`) untuk `brhid schema`.
- **Frontmatter Markdown:** `gray-matter` (ringan untuk parsing YAML frontmatter `draft.md`).
- **Bundler:** `tsup` (menghasilkan satu file ESM executable `cli/dist/brhid.mjs` dengan shebang `#!/usr/bin/env node`).
- **MCP (Fase 4):** `@modelcontextprotocol/sdk` (dipasang opsional atau di sub-entrypoint `mcp` agar perintah CLI biasa tetap super cepat saat *startup* < 80 ms).

### Tata Letak File Usulan

```text
brhid-web-2/
├── docs/
│   ├── RENCANA_CLI_AI_AGENT.md        # Dokumen rencana ini
│   └── CLI_AGENT_SKILL.md             # Panduan ringkas siap-muat bagi AI agent
├── prisma/
│   └── schema.prisma                  # + model ApiToken
├── src/
│   ├── lib/
│   │   ├── auth.ts                    # + dukungan Bearer ApiToken + authType
│   │   ├── permissions.ts             # + intersectPermissionsWithScopes() & preset scope
│   │   ├── audit.ts                   # + metadata via: "cli" / tokenId / agentName
│   │   └── article-blocks.ts          # Tetap isomorfik, dipakai ulang oleh CLI
│   └── app/api/
│       ├── health/route.ts            # Baru: healthcheck ringan
│       ├── tokens/route.ts            # Baru: manajemen API/Agent token + preset
│       ├── tokens/[id]/route.ts       # Baru: revoke/update token
│       ├── auth/me/route.ts           # Diperluas: effectivePermissions & scopes
│       └── articles/route.ts          # Diperluas: paginasi studio & expectedUpdatedAt
└── cli/
    ├── package.json                   # bin: { "brhid": "./dist/brhid.mjs" }
    ├── tsconfig.json
    ├── tsup.config.ts
    └── src/
        ├── index.ts                   # Entrypoint CLI, global flags, error/exit-code handler
        ├── config.ts                  # Profil multi-env, env vars, 0600 credential store
        ├── presets.ts                 # Definisi 5 preset token (reporter/editor/moderator/analyst/admin)
        ├── client.ts                  # Typed HTTP client, Bearer/Cookie auth, retry/backoff
        ├── output.ts                  # Amplop JSON/JSONL/Table/Markdown + stdout/stderr guard
        ├── safety.ts                  # Safety Mode (safe/editorial/full), dry-run, confirm gate
        ├── schema-registry.ts         # Registry deklaratif command + Zod → JSON Schema
        ├── content/
        │   ├── markdown-codec.ts      # Frontmatter + custom directives ↔ 16 ArticleBlock
        │   └── article-rmw.ts         # Lock → GET → Merge/Diff → POST → Unlock
        ├── commands/
        │   ├── init.ts                # Wizard `brhid init`, `profile`, & auto-verifikasi
        │   ├── auth.ts
        │   ├── capabilities.ts        # + `doctor`, `schema`, `agent guide|setup`
        │   ├── article.ts
        │   ├── live.ts
        │   ├── media.ts
        │   ├── copilot.ts
        │   ├── assignment.ts
        │   ├── expert.ts
        │   ├── taxonomy.ts
        │   ├── homepage.ts
        │   ├── site.ts
        │   ├── community.ts
        │   ├── distribute.ts
        │   ├── ads.ts
        │   ├── analytics.ts
        │   ├── users.ts
        │   └── audit.ts
        └── mcp/
            └── server.ts              # Fase 4: bridge MCP stdio dari schema-registry
```

Di [`package.json`](../package.json) root, tambahkan skrip kenyamanan:
- `"cli:build": "npm --prefix cli run build"`
- `"cli:setup": "npm --prefix cli install && npm --prefix cli run build && npm --prefix cli link"`
- `"cli": "node cli/dist/brhid.mjs"`

---

## 11. Peta Jalan Implementasi Bertahap

### Fase 0 — Fondasi Backend, Keamanan Token, & Onboarding 1-Klik (Prasyarat)
- Tambah model `ApiToken` di `prisma/schema.prisma` dan buat migrasi SQLite/Turso.
- Perluas `getCurrentSession()` di `src/lib/auth.ts` agar menerima `Authorization: Bearer brhid_sk_...` selain cookie `brhid_session`.
- Implementasikan `intersectPermissionsWithScopes()` dan **5 preset scope** (`reporter`, `editor`, `moderator`, `analyst`, `admin`) di `src/lib/permissions.ts` serta metadata agen di `recordAuditLog()`.
- Bangun `/api/tokens`, `/api/tokens/[id]`, dan `/api/health`, serta lengkapi respons `/api/auth/me`.
- Tambah paginasi `scope=studio` dan guard `expectedUpdatedAt` pada `/api/articles`.
- **UI Ruang Redaksi ("Token API & Agen"):** Tambah panel di menu Pengaturan/Akun agar Master Admin bisa membuat token dengan **1-klik preset** dan langsung menyalin snippet setup (`brhid init ...`, `.env`, dan MCP) tanpa menyentuh terminal/SQL.

### Fase 1 — Core CLI, Setup Instan, & MVP Redaksi (Nilai Tertinggi bagi AI Agent)
- Inisialisasi paket `cli/` (`commander`, `zod`, `gray-matter`, `tsup`) beserta skrip `npm run cli:setup`.
- Implementasikan `config.ts`, `presets.ts`, `client.ts` (retry + timeout + masking secret), `output.ts` (amplop JSON + exit codes `0–8`), `safety.ts` (`safe`/`editorial`/`full`, `--dry-run`, `--confirm`).
- Implementasikan alur onboarding super mudah: `brhid init` (wizard interaktif + mode 1-baris + `--local` + auto-`doctor`), `brhid profile list|use|remove`, dan zero-config env (`BRHID_BASE_URL` + `BRHID_API_TOKEN`).
- Implementasikan perintah inti:
  - `auth`, `token` (dengan `--preset`), `capabilities`, `schema`, `doctor`, `agent guide|setup`
  - `article` lengkap (termasuk `pull`/`push`/`diff`/`validate`, `markdown-codec` 16 blok, `lock`/`unlock`, `notes`, `revisions`, `corrections`)
  - `media` (`upload`, `list`, `update`, `delete`)
  - `copilot` (`takeaways`, `headlines`, `tags`, `eyd`, `summary`)
  - `assignment` (termasuk `start-draft`)

### Fase 2 — Operasi Newsroom Lengkap
- Implementasikan `live` (liputan langsung), `expert` (Kolom Pakar & clearance), dan seluruh taksonomi (`category`, `tag`, `series`, `location`, `template`).
- Implementasikan `homepage` (`get`, `save-draft`, `publish`, `restore`) dan `site` (`page`, `nav`, `redirect`, `settings`, `cache-refresh`, `backup`).

### Fase 3 — Komunitas, Distribusi, Monetisasi, & Tata Kelola
- Implementasikan `community` (`comment`, `submission`, `poll`).
- Implementasikan `distribute` (`newsletter`, `push`, `cron tick`).
- Implementasikan `ads`, `analytics` (termasuk A/B headline), `users`, `audit`, dan `feed`.

### Fase 4 — Integrasi Ekosistem AI Agent (MCP & Skill Pack)
- Bangun `brhid mcp serve` di atas `schema-registry.ts` agar klien berbasis MCP (Claude Desktop, Cursor, T3 Code, dll.) bisa memanggil tool BRH Indonesia langsung tanpa wrapper bash.
- Terbitkan `docs/CLI_AGENT_SKILL.md` (format `SKILL.md` ringkas) serta contoh konfigurasi agen untuk peran spesifik (Agen Reporter, Agen Editor, Agen Moderator).
- Tambahkan profil *audit replay* dan pengujian *end-to-end* dengan simulasi agen nyata di lingkungan staging.

---

## 12. Strategi Pengujian & Kriteria Selesai (*Definition of Done*)

### Lapisan Pengujian
1. **Unit test konverter & guardrail:** Uji round-trip 16 tipe blok `Markdown ↔ ArticleBlock[]`, pemblokiran `Safety Mode`, validasi `--confirm`, dan masking token.
2. **Contract & RBAC integration test:** Uji token dengan berbagai kombinasi peran + scope + `allowedCategories` + `ExpertEditorClearance` terhadap server lokal; pastikan pelanggaran selalu menghasilkan status HTTP & exit code yang tepat (`401→3`, `403→4`, `404→5`, `409/423→6`).
3. **Concurrency & lock test:** Simulasikan dua aktor (editor web + agen CLI) menyunting artikel yang sama; pastikan agen tidak menimpa perubahan manusia dan melepas kunci saat terjadi error.
4. **Agent usability test:** Jalankan tugas nyata ("buat draf dari brief, unggah gambar, cek EYD, ajukan review") menggunakan AI agent yang hanya diberi akses `brhid --help`, `brhid capabilities`, dan `brhid schema` tanpa membaca kode sumber aplikasi.

### Kriteria Selesai
- Semua perintah mengeluarkan JSON valid yang seragam pada `stdout` saat dijalankan non-TTY, dengan `0` kebocoran log non-JSON ke `stdout`.
- Tidak ada kredensial atau nilai rahasia yang muncul dalam *stdout*, *stderr*, maupun *stack trace*.
- Token agen tidak pernah dapat melampaui izin akun induk maupun scope tokennya, dan setiap mutasi tercatat di `AuditLog` dengan penanda asal CLI/agen.
- Agen baru dapat menyelesaikan siklus *buat draf → unggah media → validasi → kirim review* dalam ≤ 8 pemanggilan perintah tanpa campur tangan manual dan tanpa merusak data yang sedang dikunci editor manusia.
- Pengguna baru atau AI agent dapat menyelesaikan setup hingga perintah pertama berhasil (`brhid capabilities`) dalam **< 60 detik** melalui `brhid init` atau 2 env var tanpa mengedit file JSON secara manual.
- `npm run build` Next.js tetap bersih dan tidak membundel kode di dalam `cli/`.
