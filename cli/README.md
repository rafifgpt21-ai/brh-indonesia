# Panduan Singkat CLI `brhid` (BRH Indonesia)

Cukup **3 langkah** (< 1 menit) — tidak perlu mengedit file konfigurasi atau hafal izin teknis.

---

## Cara Paling Mudah (Lewat Ruang Redaksi)

1. Buka **Ruang Redaksi** di browser → **Pengaturan** → **Lanjutan** → **Asisten AI & CLI**.
2. Klik **Buat Kunci Akses**, isi nama (mis. `Asisten Reporter`), pilih **Reporter AI** *(disarankan)*, lalu klik **Buat Kunci Akses**.
3. Klik **Salin Perintah**, buka **Terminal** di dalam folder proyek `brhid-web-2`, tempel, lalu tekan **Enter**.

Selesai! CLI otomatis memasang paketnya, menyimpan kunci dengan aman, dan mengecek koneksi.

---

## Cara Alternatif (Wizard di Terminal)

### Windows (PowerShell / Command Prompt)
```powershell
npm.cmd run cli:setup
.\brhid.cmd init
```
*(Kita memakai `npm.cmd` dan `.\brhid.cmd` agar tidak terhalang aturan skrip PowerShell di Windows.)*

### Mac / Linux
```bash
npm run cli:setup
brhid init
```

Ikuti 3 pertanyaan singkat (tekan **Enter** untuk menerima pilihan bawaan).

---

## Mode Tanpa Setup (untuk Server / CI / AI Sandbox)

Cukup setel 2 variabel lingkungan ini — tidak perlu menjalankan `init`:

```bash
BRHID_BASE_URL="https://brh.id"
BRHID_API_TOKEN="brhid_sk_xxxx"
BRHID_SAFETY_MODE="safe"
```

---

## Contoh Perintah Sehari-hari

```bash
# Cek koneksi & izin Anda
brhid doctor
brhid capabilities

# Lihat 5 berita terbaru
brhid article list --limit 5

# Tarik berita ke file Markdown untuk disunting
brhid article pull <id-atau-slug> --out draft.md

# Cek validasi & ejaan EYD
brhid article validate draft.md --eyd

# Simpan perubahan kembali ke Ruang Redaksi (aman dengan kunci sunting otomatis)
brhid article push draft.md --change-note "Perbaikan paragraf pembuka"

# Ajukan draf ke meja review redaktur
brhid article submit <id>

# Hubungkan ke Claude Code / Cursor / Codex otomatis
brhid agent setup --target claude
brhid agent setup --target cursor
brhid agent setup --target codex
```

*(Di Windows yang belum mengaktifkan skrip global, ganti `brhid` dengan `.\brhid.cmd` atau `node cli/dist/brhid.mjs`.)*

---

## 5 Preset Kunci Akses

| Preset | Cocok Untuk | Mode Aman |
| --- | --- | --- |
| `reporter` | Tulis draf, unggah foto, cek EYD, ajukan review | `safe` |
| `editor` | Review, jadwalkan, terbitkan berita, live blog | `editorial` |
| `moderator` | Moderasi komentar, aduan, hak jawab, polling | `editorial` |
| `analyst` | Hanya baca berita, statistik, & jejak audit | `safe` |
| `admin` | Semua izin sesuai akun pemilik | `full` |

Untuk mencabut kunci kapan saja, buka kembali **Pengaturan → Lanjutan → Asisten AI & CLI** di Ruang Redaksi dan klik **Cabut**.
