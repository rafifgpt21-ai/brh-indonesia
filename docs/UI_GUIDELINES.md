# BRH Indonesia — Standar Desain UI & Panduan Antarmuka

Dokumen ini adalah **standar resmi dan living document** untuk seluruh antarmuka BRH Indonesia (Portal Publik `/` & `/berita/[slug]` maupun Ruang Redaksi `/redaksi` & `/redaksi/masuk`).

> **Aturan Pembaruan Otomatis:** Setiap kali pengguna mengubah preferensi tampilan, tata letak, tipografi, interaksi, warna, atau istilah UI, agen **wajib memperbarui dokumen ini** (dan ringkasan di `AGENTS.md` jika relevan) agar standar tetap mutakhir untuk semua pekerjaan berikutnya.

---

## 1. Filosofi Inti (`matte-tactile-ui` × `no-ui-bullshit`)

1. **Pekerjaan utama selalu mendapat ruang terbesar (Work-First Full-Space Canvas).**
   - Hindari kartu kecil yang mengambang di tengah ruang kosong abu-abu.
   - Pada workspace editor/composer, kanvas menulis mengisi **seluruh lebar dan tinggi** ruang tengah secara full-bleed (kertas putih bersih `#ffffff`), dibingkai secara tenang oleh rail navigasi kiri dan panel inspektor kanan dengan garis batas `1px`.
   - Pada halaman hub, daftar, dan akun, konten memanfaatkan lebar ruang kerja secara penuh tanpa batas lebar sempit yang menyisakan ruang kosong besar.
2. **Setiap elemen yang tampil wajib punya fungsi konkret (`$no-ui-bullshit`).**
   - Hapus metadata berulang (eyebrow redundant), kartu template dinding yang menghalangi aksi utama, jargon SaaS/editorial asing (`Deck`, dll.), penghitung nol yang tidak perlu (`0 karakter`, `0 kata`), dan pembungkus kartu berlapis tanpa fungsi.
   - Penulis/pengguna harus bisa langsung mengerjakan tugas utamanya begitu halaman terbuka (mis. editor artikel baru langsung terbuka dengan 1 balok teks siap ketik, tanpa header balok ganda).
   - Opsi sekunder (seperti kerangka naskah cepat) cukup disajikan sebagai strip 1 baris tipis yang otomatis hilang saat pengguna mulai mengetik.
3. **Bahasa Indonesia literal, ringkas, dan lugas.**
   - Gunakan istilah langsung dan familiar: `Judul berita...`, `Ringkasan singkat...`, `Tulis isi berita...`, `Publikasi`, `Kualitas`, `Pratinjau`, `Simpan Draf`, `Terbitkan`.
   - Hindari nama tab teknis yang membingungkan jika ada istilah redaksional yang lebih tepat (mis. gunakan `Kualitas`, bukan `SEO`).
4. **Satu keputusan utama per konteks.**
   - Hanya **satu** tombol crimson solid (`--st-accent: #bf091c`) sebagai CTA dominan per konteks/layar (mis. `Terbitkan` / `Tulis Berita` / `Simpan`).
   - Aksi sekunder dan pemulihan (mis. `Simpan Draf`, `Pulihkan`, `Pratinjau`) memakai gaya `raised` atau `ghost`.

---

## 2. Sistem Permukaan Matte & Token Visual

### Ruang Redaksi (`src/app/redaksi/redaksi.css`, scope `.rdx-root`)
- **Layer permukaan bertingkat (Light Mode baseline, kontras WCAG AA ≥ 4.5:1 teks, ≥ 3:1 batas kontrol):**
  - Backdrop: `--st-backdrop: #e8edf2`
  - Shell (topbar, sidebar rail, bottom bar mobile): `--st-shell: #eceff3`
  - Panel (inspektor, filter bar, header kartu/balok): `--st-panel: #f4f6f9`
  - Section band (sub-header inspektor): `--st-section: #e7ebf0`
  - Paper / Canvas (kanvas naskah, tabel, kartu isi): `--st-paper: #ffffff`
  - Raised control (tombol raised, tab aktif, segmen aktif): `--st-raised: #f9fafc`
  - Recessed well (input teks, select, track segmented): `--st-well: #e2e7ee` (focus: `#eaf0f6`)
- **Garis struktur tunggal `1px`:** `--st-seam: rgb(15 23 42 / 9%)`, `--st-seam-strong: rgb(15 23 42 / 14%)`, `--st-seam-well: rgb(15 23 42 / 18%)`. Tanpa double border dan tanpa drop shadow pada region yang ter-dock (drop shadow hanya untuk true floating layers: popover, modal, bottom sheet, toast).
- **Tinta & status:**
  - Primer `#1e293b`, sekunder `#334155`, muted `#475569`, disabled `#6b7b91`.
  - Aksen brand primer: `--st-accent: #bf091c` (hover `#a60818`, pressed `#8b0714`, ink `#ffffff`).
  - Seleksi & fokus keyboard terpisah: `--st-selection: #1d4ed8` (`outline: 1px solid var(--st-selection); outline-offset: 2px`).
  - Semantik: danger `#b91c1c`, warning `#92400e`, success `#166534` (selalu berpasangan dengan teks/ikon).
- **Radius konsentris & gerak:** `4px / 6px / 10px` (`--st-r-sm / md / lg`), transisi permukaan `120ms ease-out`, tanpa animasi scale/bounce atau pergeseran geometri.
- **Tipografi:** `Inter` (`--font-ui`, bobot `400` & `600`, angka `tabular-nums`), `Newsreader` (`--font-editorial`) khusus untuk judul/kutipan editorial, `Plus Jakarta Sans` (`--font-brand`) untuk wordmark.

### Portal Publik (`src/app/globals.css`)
- **Selaras 1:1 dengan Ruang Redaksi:** Memakai palet cool-slate matte yang sama (`Backdrop #e8edf2`, `Shell #eceff3`, `Panel #f4f6f9`, `Section #e7ebf0`, `Paper #ffffff`, tinta `#1e293b`, garis batas tunggal `1px`, dan header kaca matte `52px` di desktop / `48px` di mobile).
- **Arsitektur Broadsheet Penuh Tanpa Ruang Kosong & Tanpa Duplikasi:**
  - Header portal tidak memakai tombol merah mencolok untuk tautan utilitas (`Redaksi` memakai gaya `btn-raised` tenang agar BRH Crimson `#bf091c` tetap eksklusif untuk identitas brand, dot `Kilas`, dan tag rubrik).
  - Pita `Kilas` hanya tampil jika beritanya berbeda dari berita utama; jika sama, cukup dot `● Kilas` inline di metadata berita utama.
  - Daftar `Terkini` di rail matte kanan mengecualikan berita utama agar judul tidak berulang di atas lipatan layar.
  - Kolom kiri kertas putih menggabungkan **Berita Utama** + **3 Pilihan Utama** bersekat garis `1px` Swiss broadsheet, diseimbangkan dengan **rail matte kanan** (`Terkini` + `Terpopuler`) yang mencerminkan panel inspektor Ruang Redaksi.
  - Foto editorial memakai bingkai `1px inset` archival halus dan transisi zoom lembut (`scale(1.018)`).
  - Bagian kosong (seperti `Indeks Berita` tanpa sisa artikel) tidak pernah dirender sebagai teks pengisi.
  - Scrollbar minimalis (`6px` desktop / `4px` mobile, tanpa tombol panah) diterapkan secara global pada `html, body` sehingga konsisten antara Portal dan Ruang Redaksi.

---

## 3. Arsitektur Tata Letak (Desktop & Mobile)

### Desktop (`>= 1024px`)
- **Locked `100dvh` app shell** (`html:has(.rdx-shell), body:has(.rdx-shell) { overflow: hidden; height: 100dvh; }`) — tidak ada double scrollbar.
- **Proporsi Ruang Redaksi:**
  - Sidebar kiri: `224px` (Shell Layer 1).
  - Area utama: `minmax(0, 1fr)`.
  - Pada Composer: kanvas naskah full-bleed `minmax(0, 1fr)` + inspektor kanan `clamp(320px, 24vw, 380px)` (dapat disembunyikan).
- **Kanvas Editor Full-Bleed:**
  - Stage menulis berlatar kertas putih penuh (`padding: 0`), banner status/pemulihan menempel rata penuh di atas, toolbar format teks `sticky` di `top: 0`, area ketik teks terakhir meregang penuh (`flex: 1`) hingga ke dock bawah `Tambah` (`sticky` di `bottom: 0`).
  - Mode `Pratinjau` kembali memakai latar matte backdrop agar bingkai pratinjau Web/Ponsel terlihat jelas.

### Mobile & Layar Sempit (`< 1024px` & `< 768px`)
- **Single-mount responsif:** Jangan pernah me-render dua salinan editor/form secara bersamaan dengan CSS `display: none`. Gunakan deteksi viewport (`useIsMobile` / `useSyncExternalStore`) agar hanya satu pohon DOM & satu instance editor yang aktif.
- **App-shell `100dvh` pada Mobile:**
  - `.rdx-shell` dan `.rdx-main` tetap `height: 100dvh; overflow: hidden;` dengan bar atas (`48px`), tab mode (`40px`), dan bar bawah (`flex-shrink: 0`) tersusun native dalam flex column (tanpa `position: fixed` yang bertabrakan dengan keyboard atau menutupi konten).
  - Konten bergulir di dalam panel gulir internal (`.rdx-hub-pane`, `.rdx-composer-stage`, `.rdx-account-scroll`) dengan `-webkit-overflow-scrolling: touch`.
- **Editor & Kontrol Mobile:**
  - Toolbar Tiptap tampil 1 baris geser horizontal (`flex-wrap: nowrap; overflow-x: auto; position: sticky; top: 0`) — jangan gunakan toolbar `position: fixed; bottom: 0` yang bertabrakan dengan keyboard virtual.
  - Input form memakai `font-size: 16px` di `< 768px` untuk mencegah iOS auto-zoom.
  - Target sentuh (`@media (pointer: coarse)`) nyaman namun aman terhadap lebar `360px` (tombol aksi header balok `32×32px`, tombol inline `.rdx-btn-xs` `30px`, konfirmasi hapus balok menyembunyikan tombol urutan sementara agar tidak meluber).
  - Bebas horizontal overflow: selalu terapkan `min-width: 0`, `overflow-wrap: anywhere` pada email/URL/meta panjang, dan `overflow-x: auto` pada tabel di lebar tablet (`768px–1023px`).

---

## 4. Standar Scrollbar Minimalis (Desktop & Mobile)

Scrollbar **wajib konsisten, tipis, tanpa tombol panah, dan tidak mengganggu UI** di semua viewport (desktop, tablet, mobile, maupun DevTools responsive view):
- Terapkan pada `html:has(.rdx-root)`, `body:has(.rdx-root)`, `.rdx-root`, dan `.rdx-root *`:
  - Lebar `6px` di desktop dan `4px` di `< 1024px`.
  - Sembunyikan tombol panah native (`::-webkit-scrollbar-button { display: none; width: 0; height: 0; }`).
  - Track dan corner transparan (`background: transparent`).
  - Thumb berbentuk pil (`border-radius: 999px`), transparan saat diam, lalu muncul halus (`rgb(15 23 42 / 14%)`, hover `28%`, active `38%`).
  - Gunakan fallback `scrollbar-width: thin; scrollbar-color: rgb(15 23 42 / 16%) transparent;` hanya di dalam `@supports not selector(::-webkit-scrollbar)` agar tidak menonaktifkan styling WebKit di Chromium.

---

## 5. Riwayat Preferensi Pengguna
- **2026-12-06:** Tab inspektor `SEO` diganti menjadi `Kualitas`.
- **2026-12-06:** Area naskah baru disederhanakan (`$no-ui-bullshit`): langsung 1 balok teks siap ketik, tanpa dinding 4 kartu kerangka, tanpa label jargon `Ringkasan / Deck` & metadata berulang, header balok disembunyikan jika hanya 1 balok teks.
- **2026-12-06:** Tata letak desktop & mobile memanfaatkan 100% ruang yang tersedia (kanvas kertas full-bleed & container akun penuh), serta mobile mengikuti gaya scrollbar minimalis yang sama seperti desktop melalui arsitektur app-shell `100dvh` dan aturan WebKit/scrollbar terpadu.
- **2026-12-06:** Portal Publik (`/` & `/berita/[slug]`) diselaraskan penuh dengan palet dan arsitektur Ruang Redaksi (`Matte Tactile UI × Swiss Broadsheet`), menghilangkan duplikasi judul di atas lipatan (Kilas/Hero/Terkini), mengganti tombol `Ruang Redaksi` merah di header pembaca menjadi `btn-raised` yang tenang, menghilangkan ruang kosong di bawah hero lewat grid broadsheet terpadu + rail matte kanan, serta menyeragamkan scrollbar minimalis di seluruh portal.
