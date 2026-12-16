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
- **Radius konsentris Apple squircle & gerak:** `6px / 10px / 14px / 999px` (`--st-r-sm / md / lg / pill`), transisi permukaan `120ms ease-out`, transisi segmen/switch/panel `220ms cubic-bezier(0.22, 1, 0.36, 1)` (`--st-spring`, tanpa perubahan geometri dan langsung dimatikan pada `prefers-reduced-motion`).
- **Kontrol taktil seragam:** Tidak memakai checkbox, `<select>`, maupun pemilih tanggal/waktu bawaan browser (`type="date"` / `type="datetime-local"`). Gunakan `TactileSwitch` (`36×20px` track dalam area sentuh `44×44px`), `TactileSelect` (menu dropdown frosted matte ber-portal dengan kolom pencarian inline bawaan, label bebas terpotong, dan navigasi keyboard penuh), `TactileDatePicker` (kalender lokal berbahasa Indonesia + pemilih jam untuk `datetime`), `SegmentedControl` (track pil recessed dengan segmen aktif mengambang), `CommandPalette` (`⌘K`), `StoryPreviewDrawer` (panel baca tanpa kunci sunting), `StudioSheet` (panel geser kanan desktop `420/500/720px` & bottom sheet mobile `90dvh`), dan `DynamicToast` (pil umpan balik mengambang dengan aksi lanjutan).
- **Pola Koleksi Penuh + `StudioSheet` (Larangan Total Split ERP 50/50):**
  - **Dilarang keras** membagi halaman CRUD menjadi 2 kartu 50/50 permanen (`Daftar Kiri | Form Tambah Permanen Kanan`). Pola tersebut menciptakan kartu kosong canggung saat data kosong dan membuang 50% layar pada form yang jarang disentuh.
  - Gunakan **koleksi lebar penuh (`.rdx-col-surface` / `.rdx-poll-grid` / `.rdx-slot-grid`)** dengan satu tombol aksi ringkas di header kanan atas (mis. `+ Rubrik`, `+ Buat Polling`, `+ Tugas Baru`) yang membuka **`StudioSheet`** saat menambah/mengubah.
  - **Dilarang** tombol submit merah selebar kartu (`700px+` full-width crimson bar). Seluruh aksi simpan form wajib ringkas dan rata kanan (`.rdx-form-actions`) atau berada di footer `StudioSheet`.
  - **Sembunyikan lencana default berulang & kode teknis:** jangan tampilkan pil yang sama di setiap baris (mis. `Menu Atas` pada semua rubrik aktif—tampilkan lencana hanya untuk pengecualian seperti `Tersembunyi`/`Nonaktif`) dan jangan tampilkan nama enum mentah (`BROADSHEET`) kepada pengguna; gunakan istilah manusiawi (`Surat Kabar`, `Kronologis`, `Galeri`).
  - Saat daftar kosong, tampilkan **empty state terpusat yang tenang** (`.rdx-col-empty`) dengan pesan singkat dan 1 tombol aksi langsung, bukan kotak putih kosong melompong.
- **Arsitektur Ruang Redaksi (5 Ruang Utama + Pengaturan):** Desktop rail ramping hanya memuat **Hari Ini · Naskah · Portal · Media · Pembaca** (disesuaikan izin peran) + **Pengaturan** (dengan sub-bagian **Lanjutan** untuk menu situs, daftar kota, indeks Google/301, sakelar fitur, integrasi, umpan publik, cadangan, dan jejak audit) serta pemicu cepat `⌘K`. Mobile memakai 5 posisi bar bawah yang disesuaikan peran (tanpa drawer "Lainnya" penuh ubin) dan avatar pojok kanan atas untuk Pengaturan.
- **Tipografi:** `Inter` (`--font-ui`, judul ruang `24/30 600` tracking `-0.025em`, judul objek `15-16/22 600`, isi `13-14/20 400`, meta `12/16`, angka `tabular-nums`), `Newsreader` (`--font-editorial`) khusus untuk judul/kutipan editorial, `Plus Jakarta Sans` (`--font-brand`) untuk wordmark.

### Portal Publik (`src/app/globals.css`)
- **Kanvas Terbuka Editorial · Soft-Edge · Tactile · Purposeful Frosted Glass (Anti *Card-itis*):**
  - **Buka kanvas, kurangi kotak pembungkus:** Halaman publik memakai kanvas bersih penuh (`--surface-stage`: `#ffffff` Light / `#141922` Dark / `#fbf7ee` Sepia, `--container-max: 100%`) dengan hierarki dari tipografi, ruang lega, dan garis tunggal `1px`. Lead, Pilihan Utama, rail kanan terbuka (`Terpopuler` di paling atas diikuti `Kolom Pakar` berukuran lebih besar di bawahnya pada zona broadsheet, serta `Terkini` menempel sticky di samping `Indeks Berita` pada rail bawah), Spotlight, Opini, baris Indeks, Ringkasan Hari Ini, header sub-halaman, formulir publik, serta lembar baca artikel & kontrol audio inline **tidak dibungkus kartu berbingkai**.
  - **Permukaan khusus hanya untuk modul yang layak:** Foto editorial (`R=22px` utama/lebar, `R=18px` kartu, `R=12px` thumbnail), modul fungsional terpisah (Intisari 30 Detik, catatan ralat/pencabutan, polling, iklan berlabel, panel Akun Pembaca, buletin tertanam), serta kontrol taktil (*well*, *raised*, *ghost*).
  - **Rumus radius konsentris matematis (`r = max(0, R - inset - border)`):** Berlaku ketat di seluruh Portal Publik dan Ruang Redaksi (contoh: foto utama `22px` → badge inset `8px` beradius `14px`; foto kartu `18px` → badge inset `8px` beradius `10px`; popover `18 − 5 − 1 = 12px`; polling `26 − 12 − 1 = 13px`; dialog kutipan `26 − 14 − 1 = 11px`; iklan `22 − 12 − 1 = 9px`; panel akun `25 − 12 − 1 = 12px`; di Redaksi: story/poll/mobile card `19 − 12 − 1 = 6px`, settings rail `14 − 6 − 1 = 7px`, segmented `10 − 2 = 8px`).
  - **Frosted glass hanya pada elemen yang efeknya terlihat (1 lapis blur per overlay):** Sticky `.portal-header`, sticky `.mobile-desk-bar`, `.mobile-glass-dock`, `.reader-floating-dock`, `.portal-search-modal`, `.quote-modal-card`, `.popover-menu`, dan maksimal 1 `.glass-media-badge` di atas foto kartu. Backdrop modal memakai tint saja tanpa blur ganda.
  - **Label status editorial menyatu dengan teks:** Kilas memakai teks beraksen dengan garis awal `1px` pada pita berita dan baris metadata berita utama, tanpa kapsul, isian warna, atau titik dekoratif. Pada berita utama, tampilkan Kilas dan rubrik di atas judul agar foto tetap terbuka.
  - **Halaman baca terbuka, terpusat & bebas duplikasi:** `.article-measure` tampil tanpa kotak pembungkus dan **secara default terpusat (`margin-inline: auto`)** tanpa rail samping; fitur **Intisari 30 Detik** dimatikan secara default dan dikendalikan melalui sakelar `Pengaturan → Lanjutan → Sakelar Fitur` (`showArticleTakeaways`), sementara pada layar lebar (`>= 1200px`) rail kanan terbuka bersekat `1px` hanya muncul bila Intisari diaktifkan (dan artikel memiliki poin intisari) atau artikel berformat `DEEP_DIVE` dengan Daftar Isi, dengan prosa terjaga di `72ch`. Audio TTS tampil ringkas inline (`fit-content`) di ujung byline. Format artikel disembunyikan bila sama dengan rubrik (mencegah `Opini · Opini`).
  - **Wordmark BRH Indonesia & Top Bar proporsional:** Top bar portal memakai tinggi `--portal-header-h: 68px` di desktop (`58px` mobile) dengan kontrol sejajar `38px` (`34px` nav pill dalam track `4px`, tombol ikon/cari/Redaksi `38px`). Logo `BrandWordmark` berukuran `30px` di desktop (`26px` tablet, `clamp(19px, 5.2vw, 23px)` mobile, `24px` compact, `19px` di sidebar slim Redaksi) dengan tinggi huruf kapital `"Indonesia"`/`"Redaksi"` (`font-size = 1.295 × --brand-mark-h`, `Plus Jakarta Sans 700` cap-height `0.745em`) menyamai tinggi visual huruf `BRH` (`0.964 × --brand-mark-h`) dan sejajar baseline.
  - **Tanpa label pintasan khusus Mac (`⌘K`):** Pintasan keyboard cepat (`Ctrl+K` / `Cmd+K` / `/`) tetap aktif di belakang layar tanpa label visual `⌘K`.
  - **Kontras Mode Gelap & Scrollbar Minimalis:** Mode gelap memakai garis struktural `12%/18%`, batas kontrol `#69778c` (`>= 3.4:1`), fokus `#60a5fa`, serta scrollbar minimalis (`6px` desktop / `4px` mobile, tanpa panah) seragam dengan Ruang Redaksi.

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

### Panel Koleksi (Desktop & Mobile)
- Letakkan pencarian dan filter tepat di atas daftar, dengan tinggi sesuai isi. Mulai hasil dari bagian atas panel meski daftar pendek atau kosong.
- Pertahankan tinggi alami daftar, tabel, dan grid. Gunakan panel konten sebagai area gulir vertikal agar baris terakhir selalu terjangkau tanpa memotong isi koleksi. Di Ruang Redaksi, `.rdx-os-pane` menangani gulir layar utama, sementara daftar tim bergulir melalui `.rdx-hub-scroll` di desktop dan `.rdx-hub-pane` di mobile.

### Mobile & Layar Sempit (`< 1024px` & `< 768px`)
- **Single-mount responsif:** Jangan pernah me-render dua salinan editor/form secara bersamaan dengan CSS `display: none`. Gunakan deteksi viewport (`useIsMobile` / `useSyncExternalStore`) agar hanya satu pohon DOM & satu instance editor yang aktif.
- **App-shell `100dvh` pada Mobile:**
  - `.rdx-shell` dan `.rdx-main` tetap `height: 100dvh; overflow: hidden;` dengan bar atas (`48px`), tab mode (`40px`), dan bar bawah (`flex-shrink: 0`) tersusun native dalam flex column (tanpa `position: fixed` yang bertabrakan dengan keyboard atau menutupi konten).
  - Konten bergulir di dalam panel gulir internal (`.rdx-os-pane`, `.rdx-hub-pane`, `.rdx-composer-stage`, `.rdx-account-scroll`) dengan `-webkit-overflow-scrolling: touch`.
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

## 5. Standar Navigasi Instan, Skeleton & Efisiensi Server (Default Wajib)

Acuan teknis & checklist lengkap: [`docs/NAVIGATION_AND_PERFORMANCE_GUIDELINES.md`](NAVIGATION_AND_PERFORMANCE_GUIDELINES.md).

- **Top Navigation Bar Persisten + Animasi Pill Geser Optimistik (Anti-Unload):** Seluruh halaman publik Portal berada di dalam grup rute `src/app/(portal)/layout.tsx` yang me-mount `<PortalChrome>` satu kali secara persisten. Saat berpindah antar-halaman portal (Beranda, Rubrik, Kolom, Berita, Indeks, Cari, Profil, dll.), **top bar desktop (`.portal-header`) maupun strip rubrik mobile (`.mobile-desk-bar`) tidak pernah ter-unload atau tertutupi overlay skeleton**. Klik pada top bar langsung menggerakkan indikator pil geser (`.nav-pill-slider`, `280ms cubic-bezier(0.22, 1, 0.36, 1)` dengan reservasi lebar bold bebas jitter `.nav-link-label`) secara optimistik di 0 ms sambil menukar hanya area `<main className="portal-main-stage">` menjadi skeleton konten-saja (`RouteContentSkeleton`) lalu memunculkan halaman asli dengan *opacity-only fade* (`175ms`, bebas transform agar `position: fixed`/`sticky` dan LCP awal tetap utuh). Overlay penuh `.instant-nav-overlay` hanya digunakan saat lintas shell (`Portal` ↔ `Ruang Redaksi` / `Login`).
- **Respon klik 0 ms dengan skeleton seragam:** Setiap klik tautan internal, pencarian, filter indeks, maupun transisi Portal ↔ Ruang Redaksi / Login wajib langsung menampilkan top progress bar 2px BRH Crimson dan **skeleton matte yang bentuknya identik dengan halaman tujuan** melalui `InstantNavigationProvider` + `RouteSkeletons.tsx` + `loading.tsx` di setiap segmen rute (`*ContentSkeleton` untuk rute di dalam `src/app/(portal)/`, dan skeleton penuh hanya untuk lintas shell/root).
- **Visual skeleton Matte Tactile:** Skeleton portal (`.portal-skel`) dan Ruang Redaksi (`.rdx-skel` / `.rdx-skel-*`) memakai permukaan matte bertingkat dengan sapuan shimmer halus (otomatis mati pada `prefers-reduced-motion`), garis `1px`, dan radius konsentris, mendukung tema Light, Dark, dan Sepia. Dilarang menampilkan teks polos `"Memuat..."` atau flash empty state saat data sedang dimuat.
- **Anti Prefetch Storm (`SmartLink`):** Seluruh tautan internal wajib menggunakan `SmartLink` (`prefetch={false}` default, prefetch berdasarkan niat nyata: hover `65 ms` / fokus / `touchstart` dengan deduplikasi dan ramah mode hemat data; `prefetchStrategy="none"` untuk tautan ke `/redaksi`).
- **Ringan di Server & Database:** Memakai `experimental.staleTimes` (`dynamic: 30s`, `static: 300s`), deduplikasi `React.cache()` + `unstable_cache`, proyeksi Prisma ringan (`ARTICLE_CARD_SELECT` / `STUDIO_ARTICLE_LIST_SELECT` tanpa `content`/`blocksJson`), konsolidasi view beacon di `POST /api/analytics`, lazy-load komentar via `IntersectionObserver`, code-splitting `next/dynamic` + SWR client cache (`studioDataCache.ts`) di Ruang Redaksi, serta `loading="lazy"` pada gambar non-LCP.

---

## 6. Riwayat Preferensi Pengguna
- **2026-12-16 (Susunan Rail Beranda: Terpopuler Paling Atas, Kolom Pakar Lebih Besar di Bawahnya, Terkini di Rail Bawah):**
  - Pada rail kanan atas beranda (`.broadsheet-rail`), **Terpopuler** ditempatkan paling atas dan **Kolom Pakar** dipindahkan tepat di bawahnya dengan skala visual lebih besar & lega (lebar rail seragam `--portal-rail-w: clamp(348px, 28vw, 448px)` sejajar garis batas `1px` dengan `.index-rail-shell`, judul seksi `20–23px` dengan aksen crimson `46×3.5px`, potret bulat pakar `72–84px` desktop / `66px` mobile, nama pakar `14.5px`, dan judul serif `18–20px`).
  - **Terkini** dipindahkan ke rail kanan bawah (`.index-side-rail` sticky di sebelah `Indeks Berita`, dengan header sejajar garis bawah `zone-section-head`), dan otomatis kembali sebagai fallback di bawah Kolom Pakar bila `Indeks Berita` tidak aktif.
  - Skeleton pemuatan beranda (`HomeContentSkeleton`) disinkronkan menampilkan susunan `Terpopuler` di atas dan `Kolom Pakar` besar di bawahnya.
- **2026-12-16 (Balok `Baca Juga` — Search & Multi-Add Picker):**
  - Balok `Baca Juga` (`related`) di Composer mengganti input slug manual dipisah koma menjadi **pemilih pencarian & tambah instan (`RelatedArticlesBlockEditor`)**: kolom `Judul Kotak` + kolom `Cari & Tambah Berita` berdampingan (menumpuk otomatis di layar `< 640px`), popover hasil ber-portal frosted matte dengan rekomendasi otomatis berita rubrik sejenis/terbaru, pencarian instan lokal + pencarian server latar belakang, dukungan tempel URL/slug `/berita/...` (termasuk opsi tambah manual bila slug belum ada), multi-tambah 1-klik tanpa menutup dropdown (`+ Tambah` ↔ `✓ Ditambahkan`), navigasi keyboard penuh (`↑`/`↓`/`Enter`/`Esc`), serta daftar berita terpilih lengkap dengan thumbnail, rubrik, tanggal, penanda status non-terbit, pengurutan `↑`/`↓`, dan hapus 1-klik.
  - Halaman baca publik dan pratinjau menampilkan **judul berita asli** (tersimpan di `relatedItems` dan dihidrasi langsung dari database pada `queryArticleBySlug`), bukan teks slug mentah.
- **2026-12-16 (Composer Block Inserter, Dock Desktop/Mobile, Dropdown & Kartu WA):**
  - Popover sisip balok antar-bagian (`.rdx-inserter-menu`) dirender melalui **Portal** (`position: fixed; z-index: 70`, grid 4×4 seragam, auto-flip atas/bawah dengan jarak `8px` dari pemicu `+`) sehingga tidak pernah terpotong toolbar format teks sticky maupun menutupi tombol `+`.
  - Bar `Tambah` bawah desktop (`.rdx-add-dock`) tampil **1 baris rapi tanpa wrap orphan**: 6 balok utama langsung + pemicu raised `Lainnya` (membuka popover portal 2 kolom untuk 10 balok lainnya) + tombol `Dikte` sejajar kanan dengan tinggi setara (`28px`).
  - Bar tambah balok mobile (`.rdx-mobile-composer-bar`) memakai gaya **`$matte-tactile-ui` sejati**: 3 aksi cepat ghost dengan ikon semantik asli (`Teks`, `Foto`, `Kutipan`, tinggi sentuh `40px`, rata penuh tanpa ruang kosong canggung) dipisah garis `1px` dari pemicu raised `+ Lainnya`; lembar bawah `Tambah Balok` dikelompokkan dalam 3 kategori editorial dengan ubin matte raised radius konsentris `10px` (`--st-r-md`) dan wadah ikon persegi terkunci `28×28px` (`flex-shrink: 0`) agar tidak pernah gepeng.
  - Pratinjau **Kartu Bagikan (WhatsApp & Facebook)** di tab `Kualitas` editor menampilkan foto sampul/balok asli (`1200/630`, mengikuti focal point) atau pratinjau langsung kanvas putih terbuka Open Graph terbaru (tanpa pita merah, tanpa kapsul/titik dekoratif, menyertakan potret pakar bila dipilih) tanpa pernah tertahan cache `/og/site` lama.
  - Opsi multi-baris pada `TactileSelect` memakai `flex: 0 0 auto` agar tinggi baris selalu membungkus penuh judul dan subjudul (seperti label rubrik) tanpa terpotong sorotan hover/aktif.
- **2026-12-16 (Open Graph / Thumbnail Bagikan):** Kartu Open Graph (WhatsApp & Facebook) untuk beranda, rubrik, profil pakar, maupun artikel tanpa foto sampul wajib mengikuti gaya **Kanvas Terbuka Editorial (`$no-ui-bullshit`)**: latar putih penuh (`#ffffff`) tanpa pita dekoratif merah di tepi atas, tanpa kartu berbingkai/rounded bersarang di dalam latar abu-abu, tanpa kapsul/titik dekoratif pada label rubrik/kicker, dan tanpa kotak pembungkus di sekitar potret pakar (cukup garis sekat tunggal `1px` dan tipografi bersih). Artikel yang memiliki foto sampul selalu menampilkan foto sampul aslinya secara penuh (`1200×630` JPEG).
- **2026-12-16:** Fitur **Intisari 30 Detik** pada halaman baca artikel dan inspektor Ruang Redaksi dimatikan secara default dan dikendalikan melalui sakelar **`Intisari 30 Detik` (`showArticleTakeaways`)** di `Pengaturan → Lanjutan → Sakelar Fitur`, sehingga halaman artikel tampil rapi di tengah (`margin-inline: auto`) tanpa rail kanan yang membuat tata letak berat sebelah.
- **2026-12-08:** Top navigation bar Portal Publik (`.portal-header` desktop & `.mobile-desk-bar` mobile) dibuat **persisten dan tidak pernah ter-unload** saat berpindah antar-halaman publik melalui Next.js Route Group `src/app/(portal)/layout.tsx` (sekaligus menghapus fetch & serialisasi berulang data navigasi/rubrik/trending dari setiap halaman anak). Perpindahan lewat top bar kini menggunakan **animasi pil geser optimistik 0 ms** (`.nav-pill-slider` berbasis GPU + reservasi lebar `.nav-link-label` tanpa jitter + auto-scroll terpusat di mobile) sementara hanya isi `<main className="portal-main-stage">` yang beralih mulus ke skeleton konten-saja (`RouteContentSkeleton`) dan halaman baru.
- **2026-12-08:** Seluruh navigasi aplikasi (Portal Publik ↔ semua sub-laman ↔ Ruang Redaksi ↔ Login & tab internal Ruang Redaksi) distandarkan menjadi **navigasi instan 0 ms dengan skeleton matte langsung pada setiap klik**, tetap ringan secara server & database melalui `InstantNavigationProvider` + `RouteSkeletons` + `loading.tsx` di seluruh 20 segmen rute, `<SmartLink>` intent-only prefetch (anti prefetch storm), SPA filter form tanpa full reload, `staleTimes` client router cache, lazy hydration isi naskah Ruang Redaksi (`STUDIO_ARTICLE_LIST_SELECT`), konsolidasi view analytics, lazy-load komentar, `next/dynamic` code splitting, serta `studioDataCache` SWR. Dijadikan standar default permanen di [`docs/NAVIGATION_AND_PERFORMANCE_GUIDELINES.md`](NAVIGATION_AND_PERFORMANCE_GUIDELINES.md) dan `AGENTS.md`.
- **2026-12-08:** Seluruh dropdown (`<select>`) dan pemilih tanggal/waktu (`type="date"` / `type="datetime-local"`) bawaan browser di Portal Publik maupun Ruang Redaksi diganti total dengan komponen kustom bertema aplikasi: `TactileSelect` (dilengkapi kotak pencarian inline di dalam menu, radius konsentris, dan dukungan tema Light/Dark/Sepia/Redaksi) serta `TactileDatePicker` (kalender & pemilih jam berbahasa Indonesia).
- **2026-12-08:** **Kolom Pakar** di laman utama (`/`) tampil eksklusif di **kolom kanan secara vertikal** (`.index-kolom-rail`, sejajar garis batas `1px` dan lebar `clamp(300px, 24vw, 376px)` dengan `.broadsheet-rail`, berpasangan dengan `Indeks Berita` di kiri dan sticky saat digulir di desktop, atau fallback ke rail kanan broadsheet jika `Indeks Berita` dinonaktifkan), tanpa membentang horizontal penuh.
- **2026-12-08:** Fitur **Kolom Pakar** ditambahkan bergaya editorial RM.id namun selaras penuh dengan *Matte Tactile UI × Open Editorial Canvas*: widget rail kanan `Kolom` di beranda dengan potret bulat pakar, nama tebal, judul, dan waktu terbit penuh; halaman baca artikel Kolom Pakar menampilkan potret bulat pakar mengapung di kiri paragraf pembuka dengan nama pakar terpusat di bawahnya (tanpa memaksa foto sampul stok generik) dan beralih ke blok terpusat di layar `< 640px`; halaman indeks `/kolom` dan profil `/kolom/[slug]`; pengelolaan profil pakar & pembatasan **Clearance Editor** (per-izin `canWriteExpertColumn` / `canManageExperts` maupun daftar editor terpilih per pakar) di `Portal → Pakar` (pola koleksi penuh + `StudioSheet`) serta sinkronisasi di `Pengaturan → Tim` dan `Naskah → Kolom Pakar`.
- **2026-12-08:** Label Kilas pada pita berita dan berita utama memakai teks editorial beraksen dengan garis `1px`, dan status Kilas berita utama berada di baris metadata bersama rubrik.
- **2026-12-06:** Tab inspektor `SEO` diganti menjadi `Kualitas`.
- **2026-12-06:** Area naskah baru disederhanakan (`$no-ui-bullshit`): langsung 1 balok teks siap ketik, tanpa dinding 4 kartu kerangka, tanpa label jargon `Ringkasan / Deck` & metadata berulang, header balok disembunyikan jika hanya 1 balok teks.
- **2026-12-06:** Tata letak desktop & mobile memanfaatkan 100% ruang yang tersedia (kanvas kertas full-bleed & container akun penuh), serta mobile mengikuti gaya scrollbar minimalis yang sama seperti desktop melalui arsitektur app-shell `100dvh` dan aturan WebKit/scrollbar terpadu.
- **2026-12-06:** Portal Publik (`/` & `/berita/[slug]`) diselaraskan penuh dengan palet dan arsitektur Ruang Redaksi (`Matte Tactile UI × Swiss Broadsheet`), menghilangkan duplikasi judul di atas lipatan (Kilas/Hero/Terkini), mengganti tombol `Ruang Redaksi` merah di header pembaca menjadi `btn-raised` yang tenang, menghilangkan ruang kosong di bawah hero lewat grid broadsheet terpadu + rail matte kanan, serta menyeragamkan scrollbar minimalis di seluruh portal.
- **2026-12-06:** Seluruh fitur lanjutan dan pusat kendali tanpa developer di Ruang Redaksi wajib dirancang **ramah user awam / non-developer** (bahasa Indonesia redaksional tanpa jargon teknis, preset siap pakai, pratinjau langsung, pagar pengaman anti-rusak + undo) dengan kemudahan penggunaan yang **setara di komputer maupun handphone** (tombol sentuh `>=44px`, bottom sheet, urutan `↑/↓` pengganti drag-only, serta mode tahan sinyal lemah). Acuan arsitektur lengkap: [`docs/MASTERPLAN_BRHID_NEWS_PLATFORM.md`](MASTERPLAN_BRHID_NEWS_PLATFORM.md).
- **2026-12-06:** Total overhaul Ruang Redaksi ke nuansa **Apple × Gen Z yang segar, harmonis, dinamis, dan langsung paham sekali lihat tanpa penjelasan panjang**: kurangi 22 menu birokratis menjadi **5 ruang utama (`Hari Ini · Naskah · Portal · Media · Pembaca`) + `Pengaturan` (`Akun · Tim · Situs · Lanjutan`)** + `⌘K` Lompat Cepat; semua objek berita saling terhubung melalui `StoryRow` tunggal responsif dan `StoryPreviewDrawer` (terbit 1-klik, Media ↔ Naskah, Aduan → Agenda → Naskah, Skema Visual Beranda, Statistik → Pratinjau); ganti seluruh checkbox mentah ke `TactileSwitch`, pakai `SegmentedControl` pil dan `DynamicToast`, radius squircle `6/10/14/999px` dengan gerak halus `220ms cubic-bezier(0.22, 1, 0.36, 1)`, serta 5 posisi bar bawah mobile yang langsung relevan per peran tanpa drawer "Lainnya" padat.
- **2026-12-06:** Hapus seluruh tata letak **dua panel 50/50 kiri-kanan bergaya ERP** maupun **panel inspektor kanan terpisah dengan ruang kosong besar di bawahnya** di seluruh Ruang Redaksi (Beranda/Skema Zona, Media, Rubrik/Topik/Liputan/Kota, Jajak Pendapat/Aduan/Komentar, Agenda, Live Blog, Halaman/Menu, Iklan, Distribusi, serta Indeks Google/301 & Sistem). Ganti total menjadi **koleksi/grid lebar penuh (`.rdx-col-surface` / `.rdx-media-grid` / kartu visual polling & slot) + panel geser `StudioSheet`** (slide-over desktop / bottom sheet mobile), tombol CTA simpan ringkas rata kanan (`.rdx-form-actions`, bukan balok merah `700px`), empty state terpusat yang tenang, serta penghapusan lencana berulang, judul ganda zona, dan kode enum mentah (`BROADSHEET`).
- **2026-12-07:** Portal Publik dirombak ke filosofi **Kanvas Terbuka Editorial · Simple · Tactile · Soft-Edge · Purposeful Frosted Glass** berdasarkan audit `$no-ui-bullshit` dan diskusi arsitektur dengan GPT-6.2 Sol (High): seluruh ukuran layar memanfaatkan **100% ruang horizontal** (`--container-max: 100%`), membongkar *card-itis* (tidak membungkus Lead, Pilihan Utama, Rail, Indeks, Briefing, header sub-halaman, formulir, lembar artikel, maupun pemutar audio ke dalam kotak berbingkai; cukup tipografi + garis tunggal `1px`), menerapkan **rumus radius konsentris matematis (`r = R - inset - border`)** di seluruh Portal dan Ruang Redaksi (`22→14px`, `18→10px`, `19→6px`, dll.), menjaga frosted glass 1-lapis eksklusif pada elemen melayang/sticky/overlay foto, menghilangkan label ganda `Opini · Opini`, mematikan `devIndicators` Next.js agar tak bertabrakan dengan dock baca, dan menghapus seluruh label `⌘K` di aplikasi sambil tetap mempertahankan pintasan keyboard.
- **2026-12-07:** Ukuran logo `BRH Indonesia` dan keseluruhan top bar diperbesar proporsional (top bar `68px` desktop / `58px` mobile, kontrol header `38px`, nav pill `34px`, logo `30px` desktop / `24px` compact) dengan penyelarasan baseline dan tinggi huruf kapital `"Indonesia"` disamakan persis dengan tinggi mark `BRH` (`1.295 × --brand-mark-h`).
