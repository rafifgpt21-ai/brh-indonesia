---
name: brhid
description: Operasikan BRH Indonesia Newsroom OS secara terstruktur, aman, dan hemat token melalui CLI `brhid` atau server MCP `brhid mcp serve`.
---

# BRH Indonesia CLI (`brhid`) — Skill Pack untuk AI Agent

## Aturan Emas
1. **Selalu mulai dengan `brhid capabilities`** sekali di awal sesi untuk membaca peran, izin efektif, `allowedCategories`, `clearedExpertIds`, lokasi, dan templat aktif.
2. **Jangan pernah mengasumsikan izin.** Jika operasi mengembalikan exit code `4` (`403`), turunkan aksi (mis. simpan ke `IN_REVIEW` alih-alih `PUBLISHED`) atau hentikan dan laporkan.
3. **Output non-TTY selalu JSON:** `stdout` berisi `{ ok, command, data, meta }` (atau `{ ok: false, error }` saat gagal). Progress/log hanya ke `stderr`.
4. **Hemat konteks:** Gunakan `--fields id,slug,title,status,category`, `--limit 20`, dan `--compact` pada perintah `list`.
5. **Simulasi dulu:** Jalankan `--dry-run` sebelum mutasi berisiko (`publish`, `schedule`, `archive`, `retract`, `delete`, `homepage publish`, `newsletter send`, `push send`, `settings set`).
6. **Konfirmasi eksplisit tanpa prompt:** Tambahkan `--confirm` (atau `--confirm-id <id>` untuk hapus permanen) hanya setelah disetujui kebijakan/manusia.
7. **Hormati kunci sunting (`423` / exit code `6`):** Jangan pernah memakai `--force-lock` kecuali diminta eksplisit oleh operator manusia.

## Alur Kerja Standar (≤ 8 Perintah)

### 1. Agen Reporter (`preset: reporter`, `BRHID_SAFETY_MODE=safe`)
```bash
brhid capabilities
brhid assignment list --fields id,title,category,priority,status
brhid assignment start-draft <assignmentId>
brhid media upload ./foto.webp --kind cover --folder "Nasional" --caption "..." --credit "BRH Indonesia"
brhid article pull <articleId> --out ./draft.md
brhid article validate ./draft.md --eyd
brhid article push ./draft.md --change-note "Draf awal 5W+1H"
brhid article submit <articleId>
```

### 2. Agen Redaktur (`preset: editor`, `BRHID_SAFETY_MODE=editorial`)
```bash
brhid article list --status IN_REVIEW --category Ekonomi --fields id,slug,title,author.name,updatedAt
brhid article get <id>
brhid copilot eyd --article <id>
brhid copilot headlines --article <id>
brhid article schedule <id> --at "2026-12-20T07:00:00+07:00" --dry-run
brhid article schedule <id> --at "2026-12-20T07:00:00+07:00" --confirm
```

### 3. Agen Moderator & Analis (`preset: moderator` / `analyst`)
```bash
brhid comment list --status PENDING --limit 30 --fields id,authorName,body,articleTitle
brhid submission list --status NEW --limit 20 --fields id,type,subject,name
brhid analytics report --days 7 --json
```

## Contoh Konfigurasi MCP (Claude Desktop / Cursor / T3 Code)

Jalankan `brhid agent setup --target claude` atau tempel:

```json
{
  "mcpServers": {
    "brhid": {
      "command": "node",
      "args": ["/path/to/brhid-web-2/cli/dist/brhid.mjs", "mcp", "serve"],
      "env": {
        "BRHID_BASE_URL": "https://brh.id",
        "BRHID_API_TOKEN": "brhid_sk_xxxx",
        "BRHID_SAFETY_MODE": "safe"
      }
    }
  }
}
```

## Format Blok Markdown (`draft.md`)
Direktif didukung untuk seluruh **16 tipe blok** BRH Indonesia:
`callout`, `quote`, `chart`, `timeline`, `related`, `image`, `video`, `pdf`, `link`, `contact`, `gallery`, `comparison`, `social`, `audio`, `poll` (serta teks/heading/daftar/blockquote Markdown standar).
Blok kompleks juga menerima payload JSON langsung di dalam blok `:::<tipe>\n{ ... }\n:::`.

## Exit Code
- `0` Sukses (termasuk `--dry-run`)
- `1` Error internal CLI
- `2` Validasi argumen / Markdown salah
- `3` Tidak terautentikasi (`401`)
- `4` Ditolak izin RBAC / scope (`403`)
- `5` Tidak ditemukan (`404`)
- `6` Konflik versi / terkunci editor lain (`409` / `423`)
- `7` Rate limit / jaringan / 5xx sementara (boleh retry)
- `8` Diblokir Safety Mode atau perlu `--confirm`
