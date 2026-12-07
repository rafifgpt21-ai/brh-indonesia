# Masterplan BRH Indonesia — Platform Berita Kelas Dunia & Newsroom OS 100% Tanpa Developer

> **Status Dokumen:** Perencanaan Strategis & Arsitektur Menyeluruh (Master Blueprint)  
> **Tanggal Disusun:** 6 Desember 2026  
> **Basis Kode Saat Ini:** Next.js 16.4 (App Router) · React 19 · TypeScript · Prisma 7 + Turso (LibSQL) · Cloudflare R2 · Tiptap 3  
> **Standar Antarmuka Wajib:** [`docs/UI_GUIDELINES.md`](UI_GUIDELINES.md) (*Matte Tactile UI × No UI Bullshit × Swiss Broadsheet*)

---

## Daftar Isi

1. [Visi Besar & 4 Pilar Keunggulan](#1-visi-besar--4-pilar-keunggulan)
2. [Hasil Riset Benchmark Industri Global & Standar Pers Indonesia](#2-hasil-riset-benchmark-industri-global--standar-pers-indonesia)
3. [Audit Kondisi BRH Indonesia Saat Ini & Analisis Kesenjangan](#3-audit-kondisi-brh-indonesia-saat-ini--analisis-kesenjangan)
4. [Prinsip Emas UX: Ramah User Awam & Non-Developer di Komputer maupun Handphone](#4-prinsip-emas-ux-ramah-user-awam--non-developer-di-komputer-maupun-handphone)
5. [Blueprint POV Pembaca — Pengalaman Membaca Kelas Dunia](#5-blueprint-pov-pembaca--pengalaman-membaca-kelas-dunia)
6. [Blueprint POV Penulis, Editor, Wartawan & Pemilik Media — BRH Newsroom OS](#6-blueprint-pov-penulis-editor-wartawan--pemilik-media--brh-newsroom-os)
7. [Arsitektur Data, Teknis, Performa & Keamanan](#7-arsitektur-data-teknis-performa--keamanan)
8. [Peta Jalan Implementasi Bertahap (6 Fase)](#8-peta-jalan-implementasi-bertahap-6-fase)
9. [Indikator Keberhasilan (KPI Kelas Dunia)](#9-indikator-keberhasilan-kpi-kelas-dunia)

---

## 1. Visi Besar & 4 Pilar Keunggulan

Menjadi **aplikasi web berita terbaik di dunia** bukan berarti menumpuk tombol rumit hingga menyerupai panel server. Platform berita terbaik di dunia dibangun di atas **empat pilar yang saling menguatkan**:

1. **Pengalaman Membaca Tanpa Gesekan (World-Class Reader Experience)**
   - Secepat kilat (*Core Web Vitals* hijau sempurna), bebas iklan yang melompat (*zero CLS*), tipografi editorial setajam surat kabar cetak terbaik (*Swiss Broadsheet*), lengkap dengan ringkasan cepat, mode dengar audio, personalisasi tenang, dan jaminan kredibilitas jurnalistik.
2. **Dapur Redaksi Berkecepatan Tinggi (World-Class Newsroom Velocity)**
   - Wartawan di lapangan bisa mengirim berita, foto terkompresi, atau laporan langsung (*live blog*) dari HP dalam hitungan detik; editor bisa memeriksa, menyunting, menjadwalkan, menguji judul, hingga mengelola koreksi tanpa satu pun hambatan teknis.
3. **Operasional 100% Tanpa Developer (Zero-Developer Control Center)**
   - Pemimpin redaksi dan pengelola media dapat mengendalikan **seluruh aspek situs** dari Ruang Redaksi: rubrik & sub-rubrik, tata letak beranda, liputan khusus, menu navigasi, halaman kelembagaan, galeri media, SEO Google News & tampilan WhatsApp, pengalihan tautan, iklan & sponsor, buletin email, notifikasi kilas, analitik, tim, hingga pengaturan identitas situs—**tanpa perlu menyentuh kode atau menunggu programmer**.
4. **Anti-Teknis & Setara di Komputer maupun Handphone (Layperson-First × Mobile-First)**
   - Seluruh kontrol tingkat lanjut diterjemahkan ke bahasa Indonesia redaksional yang akrab, menggunakan preset visual, pratinjau langsung, pagar pengaman anti-rusak, serta antarmuka yang sama nyamannya di layar komputer kantor maupun di layar HP `360px` saat liputan di jalan.

---

## 2. Hasil Riset Benchmark Industri Global & Standar Pers Indonesia

Perencanaan ini dirumuskan berdasarkan sintesis sistem berita terbaik di dunia dan regulasi resmi pers Indonesia:

| Referensi | Kekuatan Utama yang Diadopsi ke BRH Indonesia |
| --- | --- |
| **The New York Times (*Scoop & Oak*)** | Editor berbasis balok modular yang kaya visual (kutipan, galeri, grafik data, linimasa), panduan redaksi kontekstual di dalam editor, serta kemampuan membuat laporan mendalam (*deep dive*) tanpa bantuan engineer. |
| **The Washington Post (*Arc XP*)** | *Media Operating System* terpadu: pengatur tata letak beranda visual (*PageBuilder*), pusat foto terpadu (*Photo Center*), pengujian variasi judul (*headline testing*), dan monetisasi iklan/dukungan pembaca yang menyatu. |
| **The Guardian (*Composer*)** | Kecepatan luar biasa dari ide ke tayang, *Live Blog* multi-wartawan dengan verifikasi editor satu ketuk, dan alur kerja redaksi yang bersih dari gangguan. |
| **Axios, Financial Times & Bloomberg** | Format *Smart Brevity* ("Intisari 30 Detik"), produk kebiasaan pembaca (*Ringkasan Pagi/Sore* via buletin), dan mode dengar audio (*audio-first*) untuk pembaca sibuk. |
| **Labrador CMS & Newspack** | Pengaturan beranda dan rubrik 100% visual untuk tim non-teknis, dengan jaminan komponen tidak pernah merusak desain maupun kecepatan situs di HP. |
| **The Trust Project (Standar Kredibilitas Global)** | Sinyal kepercayaan transparan: label jenis tulisan (*Berita / Analisis / Opini / Advertorial*), profil keahlian jurnalis, riwayat koreksi transparan, keterbukaan kepemilikan/pendanaan, dan deklarasi penggunaan AI. |
| **Dewan Pers Indonesia (UU Pers No. 40/1999 & Pedoman Media Siber No. 1/2012)** | Wajib menampilkan **Box Redaksi** transparan (badan hukum, alamat, penanggung jawab/UKW), mekanisme **Hak Jawab & Koreksi gratis** yang **wajib ditautkan (*hyperlink*)** pada berita terkait beserta waktu ralat, serta transparansi alasan jika ada pencabutan berita. |
| **Google News, Google Discover & AI Search (GEO) 2026** | Schema JSON-LD `NewsArticle` valid, `news-sitemap.xml` otomatis khusus 48 jam terakhir, `max-image-preview:large` dengan foto `>= 1200px`, entitas semantik terstruktur, serta LCP `<= 2,0 dtk`, INP `<= 200 mdtk`, CLS `<= 0,1`. |

---

## 3. Audit Kondisi BRH Indonesia Saat Ini & Analisis Kesenjangan

Berdasarkan audit langsung terhadap basis kode BRH Indonesia saat ini (`prisma/schema.prisma`, `src/lib/news-types.ts`, `src/components/PortalView.tsx`, `src/components/ArticleDetailView.tsx`, `src/components/studio/NewsroomStudio.tsx`, `src/components/studio/ArticleComposer.tsx`, `src/app/layout.tsx`):

### 3.1. Aset Kuat yang Sudah Dimiliki
- Fondasi visual kohesif **Matte Tactile UI × Swiss Broadsheet** pada Portal Publik dan Ruang Redaksi (`docs/UI_GUIDELINES.md`).
- Stack modern & efisien biaya: Next.js 16.4, React 19, Prisma 7 + Turso Cloud, Cloudflare R2, kompresi WebP otomatis di sisi klien, dan editor Tiptap modular (8 jenis balok: teks, foto, kutipan, fakta kunci, video, PDF, tautan, kontak WhatsApp).
- Autentikasi multi-akun berbasis sesi database, 5 peran awal (`SUPER_ADMIN` s.d. `CONTRIBUTOR`), izin khusus per akun, catatan redaksi (*editorial notes*), autosave lokal, dan arsitektur mobile single-mount `100dvh`.

### 3.2. Peta Kesenjangan (Apa yang Masih Membutuhkan Developer / Belum Ada)

| Domain | Kondisi Saat Ini di Kode | Masalah bagi Operasional Tanpa Developer | Target Kelas Dunia (BRH Newsroom OS) |
| --- | --- | --- | --- |
| **Rubrik & Topik** | Hardcoded di `NEWS_CATEGORIES` (`src/lib/news-types.ts`); tag hanya array JSON teks bebas. | Tambah/ubah/sembunyikan rubrik wajib edit kode & deploy ulang. Tidak ada halaman `/rubrik/[slug]` atau `/topik/[slug]`. | Rubrik & Sub-Rubrik dinamis dari database, halaman rubrik/topik/dossier khusus, gabung tag ganda, topik trending. |
| **Tata Letak Beranda** | Hardcoded di `PortalView.tsx` (1 Lead, 1 Kilas, 3 Pilihan, 1 Deep Dive, 1 Opini). | Redaksi tidak bisa ubah susunan zona, ganti mode darurat/breaking, atau sematkan 3 berita pilihan manual. | **Pengatur Tata Letak Visual** dengan preset siap pakai, kurasi slot manual/otomatis, batas durasi pin, pratinjau Web/HP, dan rollback. |
| **Skalabilitas & Pencarian** | `PortalView.tsx` memuat *semua* artikel `PUBLISHED` ke browser lalu filter di memori. | Situs akan melambat/berat ketika jumlah artikel mencapai ratusan hingga ribuan. | Pagination server-side, halaman `/indeks` & `/cari` dengan **SQLite FTS5** di Turso + Next.js 16 Cache Components (`use cache`). |
| **SEO Berita & Distribusi** | Metadata dasar di `layout.tsx` & `berita/[slug]/page.tsx`. Belum ada JSON-LD, sitemap, RSS, OG image custom. | Sulit menembus Google News, Top Stories, dan Google Discover; link dibagikan ke WhatsApp tidak terkontrol. | Otomatis: JSON-LD `NewsArticle`, `news-sitemap.xml` (48 jam), `sitemap.xml`, `robots.txt`, RSS per rubrik, pratinjau kartu WhatsApp/Google, **301 Redirect otomatis**. |
| **Media / Galeri Aset** | Unggah langsung di dalam artikel + preset hardcoded (`seed-data.ts`). | Foto yang sama harus diunggah berulang; kepala narasumber sering terpotong; risiko hapus foto yang masih dipakai. | **Galeri Media Terpusat (R2)** dengan pencarian, pakai ulang aset, **Titik Fokus Pintar (1-tap)**, kredit/lisensi, dan deteksi pemakaian. |
| **Alur Kerja Redaksi** | Draf → Review → Terbit → Arsip; tanpa jadwal tayang, tanpa riwayat revisi, tanpa kunci sunting. | Tidak bisa jadwalkan berita pagi; 2 editor bisa saling menimpa; salah edit tidak bisa undo versi; belum ada Live Blog. | **Jadwal Tayang & Embargo**, **Riwayat Versi + Diff + Restore**, **Kunci Sunting**, **Co-Byline**, **Live Blog ala Chat**, **Ralat & Hak Jawab (Dewan Pers)**, **Uji Judul A/B**. |
| **Halaman Statis & Menu** | Header & footer hardcoded; belum ada halaman Tentang, Box Redaksi, Pedoman Media Siber, Hak Jawab. | Tidak memenuhi syarat verifikasi Dewan Pers & Trust Project; ubah menu wajib minta developer. | Pengatur Menu Visual, CMS Halaman Statis, **Box Redaksi Otomatis** dari data tim, Formulir Hak Jawab & Laporan Warga. |
| **Pengalaman Pembaca** | Baca artikel, ubah ukuran teks, progres baca, salin tautan. | Pembaca sulit kembali tiap hari; tidak ada bookmark, audio, mode gelap, personalisasi, atau PWA offline. | **PWA + Baca Offline**, Mode Terang/Gelap/Sepia, **Audio/TTS**, **Intisari 30 Detik**, Bookmark & Feed "Untuk Anda", Quote Card Share, Notifikasi Push, Buletin. |
| **Monetisasi & Iklan** | Belum ada sama sekali. | Tidak bisa pasang iklan banner/AdSense/Advertorial tanpa ubah kode & rawan merusak tata letak (CLS). | **Manajer Ruang Iklan Zero-CLS**, Kampanye Iklan terjadwal + metrik klik/tayang, label **Advertorial** transparan, opsi Dukungan Pembaca/Keanggotaan. |
| **Analitik & Tata Kelola** | Hanya 1 angka `views` di tabel `Article`; belum ada audit log atau pengaturan situs. | Redaksi buta performa baca; perubahan akun/berita tidak tercatat; pengaturan brand/script butuh developer. | **Analitik Redaksi** (real-time, *read depth*, durasi baca, top rubrik/penulis), **Jejak Audit Lengkap**, **Pengaturan Situs + Sakelar Fitur**, Cadangan Data. |

---

## 4. Prinsip Emas UX: Ramah User Awam & Non-Developer di Komputer maupun Handphone

Agar sistem yang sangat canggih ini **tetap terasa semudah WhatsApp, Google Docs, dan galeri HP**, seluruh perancangan Ruang Redaksi wajib mematuhi 5 prinsip berikut (selaras penuh dengan [`docs/UI_GUIDELINES.md`](UI_GUIDELINES.md)):

### 4.1. Kamus Anti-Jargon (Terjemahan Istilah Teknis → Bahasa Redaksi Sehari-hari)

User awam tidak boleh pernah disuruh memahami istilah teknis pemrograman. Seluruh UI wajib memakai bahasa literal Indonesia:

| Istilah Teknis (Dilarang di UI Utama) | Istilah Resmi di Ruang Redaksi BRH | Penjelasan / Bantuan Singkat di UI |
| --- | --- | --- |
| *Taxonomy / Categories* | **Rubrik & Topik** | Mengelompokkan berita ke kanal dan isu hangat |
| *Slug / Permalink* | **Alamat Tautan** | Dibuat otomatis dari judul; dapat dirapikan bila perlu |
| *PageBuilder / Layout JSON* | **Tata Letak Beranda** | Pilih pola halaman depan dan berita di tiap kotak |
| *DAM (Digital Asset Management)* | **Galeri Media** | Kumpulan foto, dokumen PDF, dan audio redaksi |
| *SEO / Open Graph / Meta Tags* | **Tampilan di Google & WhatsApp** | Atur judul & gambar saat berita muncul di pencarian atau dibagikan |
| *301 / 302 URL Redirect* | **Pengalihan Tautan** | Mengarahkan tautan lama ke tautan baru otomatis agar tidak error |
| *Focal Point Coordinates* | **Titik Fokus Foto** | Ketuk bagian terpenting foto (mis. wajah) agar tidak terpotong |
| *RBAC / Granular ACL* | **Peran & Izin Tim** | Atur siapa boleh menulis, menyunting, menerbitkan, atau atur situs |
| *ISR / Cache Revalidation* | **Segarkan Tampilan Situs** | Memperbarui tampilan halaman publik secara langsung |
| *Feature Flags* | **Sakelar Fitur** | Nyalakan atau matikan fitur situs dengan satu tombol geser |
| *Schema / Structured Data* | *(Otomatis di balik layar)* | Tidak perlu diedit manual; sistem membentuknya otomatis |

### 4.2. Pengungkapan Bertahap 3 Lapis (*Progressive Disclosure*)

Untuk menjaga prinsip `no-ui-bullshit` agar layar tidak penuh sesak:
- **Lapis 1 — Tugas Harian (Selalu Terlihat & Besar):** Menulis judul, isi berita, unggah foto, pilih rubrik, simpan/terbitkan. Wartawan baru langsung bisa bekerja dalam 10 detik tanpa pelatihan.
- **Lapis 2 — Kontrol Editorial (1 Klik di Panel Inspektor / Tab):** Jadwal tayang, Headline/Kilas, Tampilan Google & WhatsApp, Ralat/Hak Jawab, Catatan Redaksi, Pratinjau Web/HP.
- **Lapis 3 — Pengaturan Lanjutan (Terlipat di "Opsi Lanjutan" dengan Default Aman):** Alamat tautan kustom, jangan tampilkan di Google (*noindex*), tautan sumber asli (*canonical*), kode pelacakan, ekspor data.

### 4.3. Pagar Pengaman Anti-Rusak (*Guardrails, Live Preview & Undo*)
- **Mustahil merusak tampilan web:** Pengelola tidak pernah menulis CSS/HTML mentah untuk tata letak. Semua blok beranda, iklan, dan halaman memakai komponen yang sudah diuji kontras, responsivitas HP, dan kecepatan muatnya.
- **Pratinjau Sebelum Tayang:** Baik artikel maupun perubahan **Tata Letak Beranda** memiliki mode **Pratinjau Komputer & Handphone** sebelum tombol **Terbitkan** ditekan.
- **Bisa Dikembalikan Kapan Saja (*Undo / Riwayat Versi*):** Setiap perubahan naskah, tata letak beranda, dan pengaturan situs menyimpan salinan sebelumnya. Jika salah ubah, cukup klik **Pulihkan Versi Sebelumnya**.
- **Pengecekan Warna & Gambar Otomatis:** Jika admin mengganti warna aksen atau mengunggah foto sampul yang terlalu kecil untuk Google Discover, sistem memberi peringatan ramah dalam bahasa biasa (bukan kode error).

### 4.4. Kesetaraan Pengalaman: Komputer vs. Handphone (*Dual-Device Blueprint*)

Wartawan dan pemimpin redaksi Indonesia sering bekerja dari HP saat liputan atau di perjalanan. Setiap modul wajib dirancang dengan pola interaksi khusus untuk kedua perangkat:

| Tugas Utama | Pengalaman di Komputer (`>= 1024px`) | Pengalaman di Handphone (`360px–767px`) |
| --- | --- | --- |
| **Navigasi Ruang Redaksi** | Rail kiri tetap `224px` dengan kelompok menu rapi & penghitung antrean. | **Bar bawah 5 menu inti** (`Ringkasan`, `Naskah`, `Tulis +`, `Live`, `Lainnya`) + **Menu Geser (*Bottom Sheet*)** untuk pengaturan rubrik/situs. |
| **Menulis & Menyunting Berita** | Kanvas kertas putih *full-bleed* + panel inspektor kanan dapat dibuka/tutup + pintasan keyboard (`Ctrl+S`, `Ctrl+P`). | App-shell `100dvh` 1 kolom penuh, toolbar format 1 baris geser horizontal di atas (tidak tertutup keyboard), tab mode `Tulis / Info / Kualitas / Pratinjau`, font input `16px` (anti auto-zoom iOS), dukungan **dikte suara**. |
| **Liputan Langsung (*Live Blog*)** | Layar split: daftar pembaruan di kiri, kotak kirim cepat + pratinjau di kanan. | **Antarmuka seperti chat WhatsApp**: ketik pembaruan singkat di bawah, lampirkan foto kamera langsung, ketuk **Kirim** / **Tayangkan**. |
| **Atur Tata Letak Beranda & Rubrik** | Seret-lepas (*drag & drop*) + pratinjau langsung berdampingan (*side-by-side*). | **Tanpa drag-and-drop yang rawan meleset!** Gunakan tombol sentuh `↑` `↓` (`44×44px`), sakelar aktif/nonaktif, pemilih berita lewat *Bottom Sheet*, dan tombol `Lihat Pratinjau`. |
| **Galeri Media & Titik Fokus** | Grid multi-kolom + drag upload berkas massal + panel detail kanan. | Grid 3 kolom ala Galeri HP, unggah langsung dari Kamera/Galeri HP dengan kompresi WebP otomatis, **ketuk sekali pada wajah** untuk mengunci titik fokus. |
| **Antrean Review & Aksi Cepat** | Tabel kertas putih dengan tombol aksi langsung di tiap baris. | Daftar kartu ringkas dengan tombol aksi besar: **Buka**, **Terbitkan**, **Jadikan Headline** (dengan konfirmasi 1-langkah agar tidak salah pencet). |
| **Sinyal Lemah di Lapangan** | Autosave instan ke penyimpanan lokal + sinkronisasi server. | **Mode Tahan Putus Sinyal (Offline-Resilient Draft):** Draf teks dan foto tersimpan aman di perangkat (IndexedDB) saat sinyal hilang, lalu otomatis terkirim saat sinyal kembali. |

### 4.5. Simulasi Alur Nyata untuk User Awam (3 Langkah Selesai — Komputer & Handphone)

Untuk membuktikan bahwa seluruh fitur tingkat lanjut benar-benar dapat dioperasikan oleh **non-developer dan pengguna awam**, berikut pola alur baku (*golden paths*) yang wajib dipenuhi:

1. **Menambah Rubrik Baru & Memunculkannya di Menu Atas (<= 30 detik):**
   - **Langkah 1:** Buka menu **Rubrik & Topik** → tekan **+ Tambah Rubrik**.
   - **Langkah 2:** Ketik nama rubrik (mis. `Olahraga`) & deskripsi singkat 1 kalimat → alamat tautan `/rubrik/olahraga` terisi otomatis.
   - **Langkah 3:** Nyalakan sakelar **"Tampilkan di Menu Atas"** → tekan **Simpan**. Di HP, geser posisi rubrik dengan tombol `↑` / `↓`. Langsung muncul di Portal Publik tanpa deploy!
2. **Mengganti Suasana Beranda ke "Berita Darurat" & Menyematkan Headline (<= 20 detik):**
   - **Langkah 1:** Buka **Tata Letak Beranda** (di HP lewat menu `Lainnya` → `Tata Letak`).
   - **Langkah 2:** Pilih kartu preset **"Edisi Berita Darurat"** → ketuk kotak Berita Utama → pilih berita dari daftar pencarian → setel *"Sematkan selama 4 jam"*.
   - **Langkah 3:** Ketuk **Pratinjau** (bisa intip versi Layar HP & Layar Komputer) → ketuk **Terbitkan Tata Letak**. Salah pilih? Ketuk **Pulihkan Versi Sebelumnya**.
3. **Mengirim Berita dari Lapangan Menggunakan Handphone (<= 2 menit):**
   - **Langkah 1:** Ketuk tombol merah **Tulis (+)** di tengah bar bawah HP → langsung terbuka kertas kosong siap ketik (atau ketuk ikon mikrofon untuk **dikte suara**).
   - **Langkah 2:** Ketuk **Tambah → Foto** → pilih langsung dari **Kamera / Galeri HP** (foto otomatis dikompresi ringan agar cepat meski sinyal 3G/4G lemah) → ketuk wajah narasumber sekali untuk mengunci titik fokus.
   - **Langkah 3:** Pindah ke tab **Info** (pilih Rubrik & Lokasi) → ketuk **Kirim Review** (atau **Terbitkan** jika Editor). Jika sinyal terputus di tengah jalan, draf tetap aman di HP dan otomatis terkirim saat sinyal kembali.
4. **Memasang Banner Iklan Mandiri Tanpa Programmer (<= 1 menit):**
   - **Langkah 1:** Buka **Iklan & Sponsor** → ketuk **+ Buat Kampanye Iklan**.
   - **Langkah 2:** Pilih posisi dari **gambar peta halaman** (mis. *Di Tengah Artikel setelah paragraf ke-3*), unggah gambar banner, tempel tautan website pengiklan, pilih rubrik target & tanggal mulai–selesai.
   - **Langkah 3:** Ketuk **Aktifkan Kampanye**. Selesai—iklan otomatis berhenti sendiri saat tanggal berakhir dan laporan klik/tayang langsung tercatat.
5. **Melayani Ralat atau Hak Jawab Sesuai Aturan Dewan Pers (<= 1 menit):**
   - **Langkah 1:** Buka **Komunitas & Aduan → Hak Jawab**, atau buka berita terbit terkait di **Naskah**.
   - **Langkah 2:** Klik **+ Tambah Ralat / Tautkan Hak Jawab** → pilih jenis (`Pembaruan` / `Ralat` / `Hak Jawab`), tulis keterangan singkat atau pilih artikel Hak Jawab yang sudah dibuat.
   - **Langkah 3:** Klik **Simpan**. Portal otomatis menampilkan kotak resmi bertanggal + tautan aktif di halaman berita asli sesuai Pedoman Pemberitaan Media Siber.
6. **Mengatur Tampilan Tautan Berita Saat Dibagikan ke WhatsApp & Google:**
   - **Langkah 1:** Di editor berita, buka tab **Tampilan Google & WA** (di HP tab `Kualitas`).
   - **Langkah 2:** Lihat langsung **simulasi kartu pesan WhatsApp** dan **cuplikan hasil Google**. Bila judul terlalu panjang terpotong di HP, ubah langsung di kotak khusus tanpa mengubah judul asli artikel.
   - **Langkah 3:** Pastikan seluruh daftar periksa kesiapan berwarna hijau → klik **Terbitkan**.

### 4.6. Standar Bahasa Umpan Balik, Bantuan Kontekstual & Aksesibilitas Semua Usia

- **Pesan Error Bahasa Manusia (Nol Kode Teknis):**
  - *Dilarang:* `Error 422: Unique constraint failed on slug` atau `Payload too large (413)`.
  - *Wajib:* `"Alamat tautan ini sudah dipakai berita lain. Kami sarankan: /berita/harga-beras-2026 — [Gunakan Saran]"` atau `"Ukuran dokumen melebihi 15 MB. Coba perkecil berkas PDF sebelum diunggah."`
- **Tombol Berlabel Jelas + Konfirmasi Aman:**
  - Aksi penting selalu memakai teks literal (bukan ikon ambigu sendirian), terutama untuk editor senior yang tidak terbiasa dengan ikon aplikasi modern.
  - Penghapusan selalu masuk **Sampah (30 hari)** atau menampilkan dampak spesifik sebelum konfirmasi (mis. *"Foto ini sedang dipakai di 3 berita terbit. Yakin ingin menggantinya?"*).
  - Setelah aksi cepat (mis. Arsipkan berita, Sembunyikan rubrik), muncul bilah notifikasi singkat (*toast*) dengan tombol **Urungkan (*Undo*)** selama 8 detik.
- **Panduan Mini Tanpa Mengganggu:** Setiap kolom yang berpotensi membingungkan cukup memiliki **1 baris contoh nyata** di bawahnya (mis. *Contoh: "Dok. BRH Indonesia / Budi Santoso"*), tanpa jendela *tour/popup* yang memaksa diklik berkali-kali.
- **Keterbacaan Optimal di HP Maupun Desktop:** Kontras teks minimal WCAG AA (`>= 4,5:1`), area sentuh minimum `44×44px` di layar sentuh, input teks `16px` di HP agar layar tidak otomatis nge-zoom, serta nol geser menyamping (*horizontal overflow*) mulai lebar layar `360px`.

---

## 5. Blueprint POV Pembaca — Pengalaman Membaca Kelas Dunia

### 5.1. Peta Halaman & Struktur URL Publik Lengkap

```text
/                              → Beranda Dinamis (dikurasi penuh dari Ruang Redaksi)
/berita/[slug]                 → Halaman Baca Berita (Standar, Kilas, Mendalam, Opini, Advertorial)
/live/[slug]                   → Halaman Liputan Langsung Real-Time (Live Blog)
/rubrik/[slug]                 → Halaman Kanal Rubrik (mis. /rubrik/nasional, /rubrik/ekonomi)
/rubrik/[slug]/[subslug]       → Halaman Sub-Rubrik (mis. /rubrik/ekonomi/keuangan)
/topik/[slug]                  → Halaman Dossier Topik / Tag dengan linimasa berita
/liputan-khusus/[slug]         → Microsite Laporan Khusus / Investigasi Berseri
/penulis/[username]            → Profil Jurnalis Terverifikasi & Arsip Karya
/indeks                        → Indeks Berita (filter tanggal, rubrik, format, pagination)
/cari                          → Pencarian Cerdas Server-Side (judul, isi, penulis, lokasi, tag)
/tersimpan                     → Daftar Baca Tersimpan (Bookmark) & Riwayat Baca
/untuk-anda                    → Feed Personalisasi (Rubrik & Penulis yang diikuti pembaca)
/buletin                       → Halaman Langganan Buletin (Ringkasan Pagi/Sore/Per Rubrik)

# Halaman Kelembagaan & Kepatuhan Dewan Pers (100% dikelola dari Ruang Redaksi)
/tentang                       → Tentang BRH Indonesia & Visi Jurnalisme
/redaksi-kami                  → Box Redaksi Resmi (Badan Hukum, Alamat, Susunan Redaksi & UKW)
/pedoman-media-siber           → Pedoman Pemberitaan Media Siber (Dewan Pers)
/kode-etik                     → Kode Etik Jurnalistik & Standar Verifikasi / Kebijakan AI
/hak-jawab                     → Formulir Pengajuan Hak Jawab & Permintaan Koreksi (Gratis)
/kirim-laporan                 → Saluran Informasi / Laporan Warga (Tip Line)
/info-iklan                    → Informasi Pemasangan Iklan & Kerja Sama Media Kit
/kebijakan-privasi             → Kebijakan Privasi & Perlindungan Data Pribadi (UU PDP)
/syarat-ketentuan              → Syarat & Ketentuan Penggunaan

# Endpoint Teknis Otomatis (Zero-Dev)
/sitemap.xml                   → Peta Situs Utama (Berita, Rubrik, Topik, Penulis, Halaman)
/news-sitemap.xml              → Google News Sitemap (otomatis hanya artikel 48 jam terakhir)
/robots.txt                    → Aturan perayapan Googlebot & kebijakan AI Crawler (diatur dari CMS)
/rss.xml                       → Umpan RSS Utama
/rubrik/[slug]/rss.xml         → Umpan RSS Khusus per Rubrik
/manifest.webmanifest          → Manifest PWA untuk pasang aplikasi ke layar utama HP
```

### 5.2. Fitur Pengalaman Membaca di Halaman Berita

1. **Kenyamanan Visual & Aksesibilitas:**
   - Pilihan **Ukuran Teks** (`A-` / `A` / `A+`) dan **Mode Baca** (**Terang Matte** bawaan, **Gelap Charcoal** untuk membaca malam, **Sepia Lembut** untuk bacaan panjang) — preferensi tersimpan otomatis.
   - Garis progres membaca di bawah header, estimasi waktu baca akurat, dan **Daftar Isi Melompat (*Jump Links*)** otomatis pada artikel Laporan Mendalam (*Deep Dive*).
   - Tampilan **Cetak (*Print Stylesheet*)** bersih tanpa menu, iklan, atau tombol antarmuka.
2. **Intisari 30 Detik (*Smart Brevity*):**
   - Kotak ringkas "Intisari Berita" (3–4 poin kunci) opsional di bagian awal berita panjang agar pembaca sibuk langsung mendapat inti peristiwa sebelum membaca detail lengkap.
3. **Mode Dengar Berita (*Audio & Text-to-Speech*):**
   - Tombol **"Dengarkan (3 mnt)"** di bawah judul. Memutar rekaman narasi suara (jika diunggah redaksi) atau suara pembacaan otomatis bahasa Indonesia yang jernih, dilengkapi pemutar mini di bawah layar (`Putar/Jeda`, `±15 detik`, kecepatan `1x / 1.25x / 1.5x`).
4. **16 Format Balok Storytelling Interaktif:**
   - **8 Balok Sudah Ada:** Teks Rich Text, Foto Liputan, Kutipan Narasumber, Kotak Fakta Kunci, Video Embed (YouTube/Shorts/Vimeo), Lampiran PDF, Tautan Rujukan, Tombol Kontak WhatsApp.
   - **8 Balok Baru Kelas Dunia:**
     1. **Galeri Foto / Slideshow** (geser halus di HP dengan layar penuh *lightbox*).
     2. **Perbandingan Foto Sebelum & Sesudah (*Before/After Slider*)** (sangat efektif untuk berita infrastruktur, bencana, lingkungan).
     3. **Tabel & Grafik Data Interaktif** (batang, garis, pie — editor cukup isi tabel sederhana ala spreadsheet, langsung jadi grafik responsif!).
     4. **Linimasa Peristiwa (*Timeline*)** (kronologi tanggal & peristiwa berurutan rapi).
     5. **Embed Media Sosial Aman** (X/Twitter, Instagram, TikTok, Threads — dimuat secara *lazy* agar tidak memperlambat halaman).
     6. **Pemutar Audio / Podcast** (kutipan wawancara suara narasumber atau episode podcast redaksi).
     7. **Kartu "Baca Juga" Internal Terkurasi** (disisipkan langsung di tengah naskah untuk menjaga pembaca tetap di portal).
     8. **Jajak Pendapat (*Polling*) Pembaca** (1 pertanyaan interaktif dengan hasil persentase langsung).
5. **Sinyal Kepercayaan & Transparansi Jurnalistik (Trust Project × Dewan Pers):**
   - **Lencana Jenis Konten Jelas:** Pembedaan tegas antara `Berita`, `Kilas`, `Laporan Mendalam`, `Opini`, `Analisis`, dan `Advertorial / Sponsor`.
   - **Atribusi Lengkap & Kredibel:** Penulis + Editor Pemeriksa + Fotografer + Lokasi Liputan + Waktu Terbit & Waktu Diperbarui (WIB). Klik nama penulis langsung membuka halaman profil & arsip karyanya.
   - **Kotak Riwayat Ralat, Pembaruan & Hak Jawab:** Jika berita pernah diralat atau memiliki Hak Jawab, muncul kotak resmi bertanggal dengan tautan (*hyperlink*) langsung ke naskah Hak Jawab sesuai ketentuan Dewan Pers.
   - **Label Transparansi AI (Bila Digunakan):** Catatan ringkas jika grafis, terjemahan, atau ringkasan dibantu AI dengan penyuntingan manusia.
6. **Berbagi Cerdas & Kartu Kutipan (*Quote Card*):**
   - Di HP memakai **Native Share Sheet** + tombol cepat WhatsApp, X, Telegram, Facebook, LinkedIn, Salin Tautan.
   - Fitur **"Bagikan Kutipan sebagai Gambar"**: Pembaca menyorot kalimat atau menekan tombol pada kotak kutipan → sistem otomatis menghasilkan kartu gambar berlogo BRH Indonesia yang siap dibagikan ke WhatsApp Status atau Instagram Story!

### 5.3. Retensi Pembaca, Personalisasi & Komunitas Sehat

- **PWA (Aplikasi Web Progresif) + Baca Offline:** Pembaca dapat menekan "Pasang BRH Indonesia" di HP tanpa lewat Play Store/App Store. Artikel yang disimpan ke **Daftar Baca (`/tersimpan`)** otomatis di-cache untuk dibaca tanpa internet.
- **Simpan & Ikuti Tanpa Wajib Daftar (Lalu Opsional Sinkron Akun):**
  - Pembaca tamu langsung bisa menyimpan berita (*Bookmark*) dan memilih rubrik favorit (tersimpan di browser).
  - Jika pembaca ingin sinkronisasi antar perangkat, tersedia **Akun Pembaca** (masuk 1 klik via Google atau Magic Link Email — terpisah total dari sistem login Ruang Redaksi).
- **Feed "Untuk Anda" (`/untuk-anda`):** Gabungan berita dari rubrik, topik, dan jurnalis yang diikuti pembaca (pembaca punya kontrol penuh, bukan algoritma hitam yang memaksa).
- **Notifikasi Berita Kilas Terpilih:** Pembaca bisa memilih hanya menerima notifikasi untuk `Berita Darurat` atau rubrik tertentu (mis. `Ekonomi` saja).
- **Buletin Email (*Newsletter*) & Saluran WhatsApp/Telegram:** Widget berlangganan bersih tanpa popup mengganggu yang menutupi layar (*no intrusive modal bullshit*).
- **Interaksi Terkendali:** Reaksi satu ketuk (Informatif / Penting / Menggugah), Polling, serta **Komentar Termoderasi** yang bisa dinyalakan/dimatikan secara global atau khusus per berita (mis. dimatikan untuk berita sensitif/hukum).

---

## 6. Blueprint POV Penulis, Editor, Wartawan & Pemilik Media — BRH Newsroom OS

Seluruh kendali website disatukan dalam **Ruang Redaksi (`/redaksi`)** dengan arsitektur navigasi yang tenang, bersih, dan terbagi menjadi **4 Zona Kerja** agar tetap rapi meski fiturnya sangat lengkap:

```text
SIDEBAR DESKTOP (224px) — Terkelompok Rapi (Hanya tampil sesuai izin peran!)
├── [A] HARIAN
│   ├── Ringkasan             (Dasbor status meja redaksi hari ini)
│   ├── Naskah                (Semua · Review · Dijadwalkan · Terbit · Milik Saya · Arsip · Sampah)
│   ├── Liputan Langsung      (Live Blog multi-wartawan ala chat)
│   └── Kalender & Tugas      (Agenda liputan, usulan/pitch, deadline)
│
├── [B] KURASI & RUBRIKASI (Inti Zero-Developer)
│   ├── Rubrik & Topik        (Kelola Rubrik, Sub-Rubrik, Tag/Topik, Liputan Khusus, Lokasi)
│   ├── Tata Letak Beranda    (Preset beranda, kurasi slot, Headline, Kilas, Pengumuman)
│   ├── Galeri Media          (Pusat foto, PDF, audio, titik fokus, kredit & lisensi)
│   └── Halaman & Menu        (Menu header/footer, halaman statis, Box Redaksi otomatis)
│
├── [C] AUDIENS & BISNIS
│   ├── Distribusi & Buletin  (Newsletter, Notifikasi Push, Kartu Sosmed, RSS & Sitemap)
│   ├── Iklan & Sponsor       (Slot iklan Zero-CLS, kampanye, advertorial, dukungan pembaca)
│   ├── Komunitas & Aduan     (Kotak masuk Hak Jawab, Koreksi, Laporan Warga, Moderasi)
│   └── Analitik              (Real-time, selesai baca, performa rubrik/penulis, uji judul)
│
└── [D] SISTEM
    ├── Tim & Akses           (Akun tim, peran, izin granular, 2FA, Jejak Audit)
    ├── Pengaturan Situs      (Brand, SEO global, Redirect 301, Integrasi, Sakelar Fitur, Backup)
    └── Akun Saya             (Profil publik jurnalis, UKW, sandi, sesi perangkat)
```

> **Catatan Anti-Penuh-Sesak (`no-ui-bullshit`):** Wartawan/Kontributor hanya melihat kelompok **[A] HARIAN** dan **Galeri Media** + **Akun Saya** sehingga antarmuka mereka tetap super sederhana dan fokus menulis! Menu **[B], [C], [D]** hanya muncul untuk Redaktur, Pemimpin Redaksi, Pengelola Iklan, atau Master Admin sesuai izin masing-masing.

Berikut detail fitur tingkat lanjut tiap modul:

---

### Modul 1 — Dasbor Harian (`Ringkasan`)
- **Tujuan:** Pemimpin redaksi dan editor langsung tahu kondisi redaksi dalam 5 detik saat membuka `/redaksi` (di laptop maupun HP).
- **Isi Fungsional (Tanpa Widget Hiasan):**
  - Antrean menunggu persetujuan (*Review*) dengan tombol langsung **Tinjau**.
  - Berita yang dijadwalkan tayang hari ini (*Scheduled*).
  - Status *Headline* aktif & *Berita Kilas* aktif saat ini (dengan tombol cepat **Ganti** atau **Matikan Kilas**).
  - Ringkasan pembaca 24 jam terakhir & 5 berita paling banyak dibaca hari ini.
  - Aksi 1-klik: **Tulis Berita**, **Buka Live Blog**, **Kirim Berita Kilas**.

---

### Modul 2 — Meja Naskah & Editor Generasi Baru (`Naskah`)
Membangun di atas `ArticleComposer.tsx` yang sudah solid, ditingkatkan menjadi setara *NYT Oak × Guardian Composer*:

1. **Alur Status Lengkap:** `Draf` → `Menunggu Review` → `Siap Tayang / Dijadwalkan` → `Terbit` → `Arsip` → `Sampah` (pemulihan 30 hari sebelum hapus permanen).
2. **Jadwal Tayang & Penarikan Otomatis:**
   - Pilih tanggal & jam WIB untuk tayang otomatis (mis. berita investigasi tayang pukul `06:00 WIB`).
   - Opsi *Embargo / Tarik Otomatis* untuk pengumuman berbatas waktu.
3. **Kunci Sunting (*Article Locking*) & Indikator Kehadiran:**
   - Saat Editor A membuka naskah, Editor B melihat pemberitahuan: *"Sedang disunting oleh Andi (1 menit lalu)"* dengan opsi **Lihat Saja** atau **Ambil Alih Suntingan** (khusus Editor/Pemred) — mencegah kehilangan tulisan akibat saling timpa.
4. **Riwayat Versi, Bandingkan Perubahan (*Diff*) & Pulihkan:**
   - Setiap kali disimpan/diterbitkan, versi tersimpan otomatis beserta nama penyunting & waktu.
   - Tampilan perbandingan visual mudah dibaca awam (teks ditambah disorot hijau, dihapus disorot merah) + tombol **Pulihkan Versi Ini**.
5. **Atribusi Tim Lengkap (*Multi-Byline*):**
   - Selain Penulis Utama, bisa menautkan **Ko-Penulis**, **Reporter Lapangan**, **Fotografer**, **Editor**, dan **Pemeriksa Fakta** — semuanya terhubung ke profil masing-masing.
6. **16 Balok Konten + Templat Naskah yang Bisa Dibuat Sendiri:**
   - Redaksi bisa membuat templat naskah sendiri dari menu pengaturan (mis. *Templat Liputan Sidang*, *Templat Wawancara Khusus*, *Templat Resensi*) tanpa developer!
7. **Panel "Tampilan di Google & WhatsApp" (Pengganti SEO Teknis):**
   - Pratinjau langsung persis seperti kartu tautan yang muncul saat dikirim ke **Grup WhatsApp**, **X/Twitter**, dan **Hasil Pencarian Google**.
   - Boleh memakai judul/ringkasan/gambar berbeda khusus untuk media sosial (mis. judul ringkas untuk WhatsApp tanpa mengubah judul formal di artikel).
   - **Checklist Kesiapan Terbit:** Indikator jelas (bukan skor abstrak): Panjang judul ideal, Foto sampul tajam (`>=1200px`), Kredit foto terisi, Ringkasan jelas, Minimal 1 topik/tag, Minimal 1 tautan baca juga.
8. **Uji Variasi Judul (*Headline A/B Testing*):**
   - Di inspektor, editor bisa mengisi **Judul Alternatif (B)**. Sistem otomatis membagi tampilan 50:50 ke pembaca selama 1–3 jam, lalu menampilkan pemenang berdasarkan tingkat klik (*CTR*) dan mengunci judul terbaik secara otomatis atau manual!
9. **Panel Ralat, Pembaruan & Hak Jawab (Kepatuhan Dewan Pers):**
   - Khusus pada berita berstatus `Terbit`: tombol **+ Tambah Catatan Pembaruan**, **+ Catat Ralat/Koreksi**, atau **+ Tautkan Artikel Hak Jawab**.
   - Sistem otomatis menampilkan kotak transparan bertanggal di halaman artikel publik dan memberi tahu pembaca apa yang diperbaiki.
10. **Pencabutan Berita Terkendali (*Takedown with Transparency*):**
    - Jika suatu berita harus dicabut karena alasan khusus Dewan Pers (perlindungan anak/korban), editor bisa memilih status **Dicabut dengan Pernyataan** — URL tetap menampilkan alasan pencabutan resmi alih-alih halaman 404 kosong.
11. **Pendamping AI Redaksi (Opsional — *Human-in-the-Loop*):**
    - Tombol asisten kecil tidak mengganggu: *Buat 3 Poin Intisari*, *Cek Typo & EYD*, *Sarankan 3 Judul Alternatif*, *Sarankan Topik/Tag*, *Transkrip Rekaman Wawancara ke Teks*.
    - Hasil AI **selalu berupa saran yang harus disetujui manusia**, tidak pernah menimpa tulisan otomatis, serta tersedia sakelar deklarasi transparansi AI.
12. **Mode Wartawan Lapangan (HP):**
    - Draf & antrean foto tersimpan lokal (IndexedDB) jika sinyal hilang, tombol rekam suara/dikte, unggah langsung dari kamera HP.

---

### Modul 3 — Liputan Langsung (`Live Blog`)
- **Untuk peristiwa bergerak cepat:** Pemilu, sidang penting, bencana, unjuk rasa, konferensi pers, olahraga.
- **Cara Kerja Ramah Awam (Seperti Grup WhatsApp):**
  - Pemred membuat 1 ruang Liputan Langsung (Judul, Rubrik, Foto Sampul, Ringkasan Situasi).
  - 1 hingga 10 wartawan lapangan bisa masuk ke ruang yang sama dari HP masing-masing dan mengirim potongan laporan (teks singkat, foto, video, kutipan).
  - Jika pengirim adalah Reporter, entri masuk antrean *"Menunggu Setujui"* (1 ketuk oleh Editor untuk tayang); jika Editor, langsung tayang.
  - Editor bisa menyematkan entri terpenting sebagai **Poin Utama** yang selalu tampil di paling atas halaman pembaca.
  - Saat peristiwa selesai, klik **Tutup Liputan** — halaman tetap terarsip rapi sebagai laporan kronologis permanen yang ramah SEO Google (`LiveBlogPosting` JSON-LD).

---

### Modul 4 — Ruang Rubrikasi, Topik & Liputan Khusus (`Rubrik & Topik`)
**Inilah jantung kendali rubrikasi 100% tanpa developer:**

1. **Manajemen Rubrik & Sub-Rubrik Dinamis:**
   - **Tambah / Ubah / Arsipkan Rubrik** kapan saja tanpa ubah kode.
   - Mendukung **Sub-Rubrik (2 tingkat)**, mis. `Ekonomi` → `Keuangan`, `UMKM`, `Energi`.
   - Pengaturan lengkap per Rubrik:
     - Nama Rubrik & Alamat Tautan (`/rubrik/...`)
     - Deskripsi singkat rubrik (tampil di tajuk halaman rubrik & Google)
     - Warna penanda opsional (selaras palet matte)
     - Foto sampul rubrik & Tampilan Google/WhatsApp khusus rubrik
     - **Redaktur Penanggung Jawab (Desk Lead)**
     - Pilihan **Gaya Tata Letak Halaman Rubrik** (Broadsheet Standar / Daftar Garis Cepat / Galeri Visual)
     - Sakelar **Tampilkan di Menu Navigasi Atas** & **Urutan Tampil** (`↑/↓` di HP, drag di desktop).
   - **Pengaman Penghapusan:** Jika rubrik masih memiliki berita, sistem meminta pemindahan berita ke rubrik lain atau cukup **Sembunyikan dari Menu** (tautan berita lama tidak pernah rusak!).
2. **Manajemen Topik / Tag Cerdas:**
   - Daftar semua topik beserta jumlah berita & tren pembacaan 7 hari terakhir.
   - **Gabungkan Topik Ganda (*Merge Tags*):** Pilih `"IKN"` dan `"Ibu Kota Nusantara"` → gabungkan menjadi 1 topik bersih tanpa edit berita satu per satu!
   - **Tandai Topik Hangat (*Trending Strip*):** Pilih maksimal 5 topik untuk ditampilkan sebagai strip navigasi cepat di bawah header portal saat ada isu besar.
   - **Ubah Topik jadi Dossier:** Tambahkan deskripsi pengantar & foto banner pada topik tertentu agar halaman `/topik/[slug]` tampil seperti pusat liputan mini.
3. **Pembuat Halaman Liputan Khusus (`Liputan Khusus`):**
   - Buat microsite liputan tematik/investigasi berseri (mis. *Laporan Khusus 100 Hari Kabinet*, *Peta Mudik Lebaran*) dalam 3 langkah:
     1. Isi Judul, Pengantar, Foto Sampul Lebar, dan Alamat `/liputan-khusus/...`.
     2. Pilih berita-berita yang masuk seri ini dan atur urutannya (Bagian 1, Bagian 2, dst.).
     3. Aktifkan opsi *"Tampilkan Sorotan di Beranda"* jika sedang berjalan.
4. **Manajemen Lokasi / Wilayah Liputan:**
   - Kelola daftar baku kota/provinsi (mis. Jakarta, Surabaya, Bandung, Makassar, Nusantara) agar input lokasi cepat lewat *autocomplete* dan konsisten.

---

### Modul 5 — Pengatur Tata Letak Beranda Visual (`Tata Letak Beranda`)
Menggantikan logika hardcoded di `PortalView.tsx` menjadi kendali penuh tanpa developer yang **mustahil rusak**:

1. **4 Preset Edisi Siap Pakai (1-Klik):**
   - **Edisi Harian Standar:** Swiss Broadsheet (Berita Utama + 3 Pilihan + Rail Terkini/Terpopuler + Laporan Mendalam & Opini + Indeks + Ringkasan Hari Ini).
   - **Edisi Berita Darurat (*Breaking Mode*):** Berita Utama raksasa full-width + Live Blog/Pembaruan Terkini langsung di lipatan atas + Pita Kilas aktif.
   - **Edisi Liputan Khusus:** Banner Liputan Khusus menonjol di atas lipatan diikuti berita pilihan.
   - **Edisi Akhir Pekan (*Weekend Read*):** Porsi lebih besar untuk Laporan Mendalam, Cerita Foto, dan Kolom Opini.
2. **Daftar Zona Modular yang Bisa Diatur Urutan & Isinya:**
   - Setiap zona di beranda (mis. *Berita Utama*, *Pilihan Redaksi*, *Sorotan Rubrik Ekonomi*, *Laporan Mendalam*, *Kolom Opini*, *Galeri Foto/Video*, *Ringkasan Hari Ini*, *Slot Iklan*) adalah kartu rapi dengan kontrol:
     - Sakelar **Tampil / Sembunyikan**
     - Tombol urutan **`↑` `↓`** (dan drag di desktop)
     - Judul zona yang dapat diubah (mis. ganti `"Pilihan Utama"` menjadi `"Sorotan Hari Ini"`)
     - Sumber berita zona:
       - **Otomatis:** Terbaru dari semua rubrik / rubrik tertentu / format tertentu / terpopuler 24 jam.
       - **Kurasi Manual (Pin):** Pilih langsung berita untuk Slot #1, #2, #3 melalui pencarian cepat.
       - **Hibrida (Disarankan):** Sematkan Slot #1 manual dengan **batas waktu otomatis** (mis. *"Sematkan selama 6 jam, lalu otomatis kembali ke berita terbaru"*), sisanya terisi otomatis!
   - **Anti-Duplikasi Otomatis:** Sakelar *"Jangan tampilkan berita yang sudah muncul di zona atasnya"* aktif secara bawaan agar beranda selalu bersih dan bervariasi (meneruskan standar `docs/UI_GUIDELINES.md`).
3. **Kontrol Pita Kilas (*Breaking Ribbon*) & Pita Pengumuman (*Announcement Bar*):**
   - Atur berita kilas atau pesan penting (mis. pengumuman siaran langsung / edisi khusus) lengkap dengan **jam kedaluwarsa otomatis** agar pita merah tidak tertinggal berhari-hari!
4. **Alur Aman:** `Edit Draf Tata Letak` → `Pratinjau Komputer & Handphone` → `Terbitkan Tata Letak` (tersedia **Riwayat & Pulihkan Tata Letak Sebelumnya**).

---

### Modul 6 — Galeri Media Terpusat (`Galeri Media` / DAM Ramah Awam)
- Semua aset di Cloudflare R2 (foto sampul, foto isi, dokumen PDF, file audio, logo, banner iklan) terindeks dalam tabel database.
- **Pencarian & Filter Instan:** Cari berdasarkan keterangan, nama fotografer, folder/rubrik, tipe berkas, atau tanggal unggah.
- **Pakai Ulang di Editor:** Saat menulis berita, wartawan bisa memilih **"Unggah Baru"** atau **"Pilih dari Galeri Media"**.
- **Pemilih Titik Fokus Visual (*1-Tap Focal Point*):** Ketuk titik penting (wajah/objek utama) di foto → pratinjau langsung bentuk potongan 16:9, 4:3, dan 1:1 di sampingnya.
- **Manajemen Kredit & Kedaluwarsa Lisensi:** Kolom Kredit/Fotografer, Sumber (Redaksi BRH / Agensi / Kontributor / Domain Publik), dan tanggal kedaluwarsa lisensi (pengingat otomatis jika masa pakai foto agensi hampir habis).
- **Deteksi Pemakaian (*Where Used*):** Sebelum menghapus gambar, sistem menampilkan daftar berita yang sedang memakainya agar tidak ada foto pecah di portal publik.
- **Kompresi WebP & Multi-Ukuran Otomatis:** Otomatis mengoptimalkan foto berat dari kamera DSLR/HP agar hemat kuota pembaca & lolos LCP Google.

---

### Modul 7 — Pengatur Menu Navigasi & Halaman Situs (`Halaman & Menu`)
- **Editor Menu Header & Footer:**
  - Tambah item menu dari Rubrik, Sub-Rubrik, Liputan Khusus, Halaman Statis, atau Tautan Luar.
  - Atur urutan dengan tombol `↑/↓`, pilih item mana yang tampil di baris utama dan mana yang masuk menu **"Lainnya"** agar header tidak pernah berdesakan.
  - Atur kolom tautan Footer (mis. Kolom *Rubrik*, Kolom *Tentang Kami*, Kolom *Layanan & Kontak*, Tautan Media Sosial resmi).
- **CMS Halaman Statis (Editor yang Sama dengan Berita):**
  - Kelola langsung isi `/tentang`, `/pedoman-media-siber`, `/kode-etik`, `/kebijakan-privasi`, `/syarat-ketentuan`, `/info-iklan`, atau buat halaman baru kapan saja (mis. `/karir`, `/magang`, `/acara-brh`).
- **Box Redaksi Otomatis (`/redaksi-kami`):**
  - Bagian atas diisi info Badan Hukum Perusahaan Pers, Alamat Kantor, Nomor Telepon, Email Redaksi/Aduan, dan Status Verifikasi Dewan Pers (dari Pengaturan Situs).
  - Bagian susunan tim ditarik **otomatis** dari akun tim aktif yang dicentang *"Tampilkan di Box Redaksi Publik"*, dikelompokkan rapi menurut jabatan (Pemimpin Redaksi + info UKW, Redaktur Pelaksana, Reporter/Desk) — jadi setiap ada anggota baru/keluar, halaman Box Redaksi langsung mutakhir!

---

### Modul 8 — Distribusi, Buletin & Notifikasi (`Distribusi`)
1. **Pusat Buletin Email (*Newsletter Builder* Tanpa Coding):**
   - Buat edisi *Ringkasan Pagi* atau *Ringkasan Akhir Pekan* dalam 2 menit: tulis pengantar singkat, centang 4–6 berita hari ini (judul, ringkasan, dan foto otomatis tersusun rapi ke templat email bersih), klik **Kirim Uji ke Email Saya**, lalu **Jadwalkan Kirim**.
   - Kelola daftar pelanggan per jenis buletin & pantau tingkat buka (*open rate*) dan klik (*click rate*).
2. **Pusat Notifikasi Berita Kilas (*Web Push*):**
   - Kirim notifikasi ke HP/browser pelanggan saat ada berita mendesak, lengkap dengan **pratinjau tampilan notifikasi di Android, iOS, dan Desktop**.
   - Targetkan ke "Semua Pelanggan Kilas" atau khusus pelanggan rubrik tertentu.
   - Pengaman anti-spam: pengingat jika redaksi sudah mengirim lebih dari 3 notifikasi hari itu.
3. **Asisten Siaran Media Sosial & Generator Kartu Berita:**
   - Atur pengiriman otomatis (*auto-post* / webhook opsional) ke **Saluran Telegram**, **X**, **Facebook Page**, atau **Discord/Slack internal** saat berita diterbitkan.
   - Tombol **"Unduh Kartu Berita (1080×1350 / 1080×1920)"** pada setiap artikel: otomatis membuat gambar poster berita siap unggah ke Instagram Feed, Instagram Story, dan Saluran WhatsApp tanpa perlu buka Canva!
4. **Pusat Umpan & Indeksasi:**
   - Panel status otomatis untuk Google News Sitemap (48 jam), Sitemap Utama, RSS Utama, dan RSS per Rubrik, lengkap dengan tombol salin tautan.

---

### Modul 9 — Ruang Iklan, Sponsor & Dukungan Pembaca (`Monetisasi`)
Dirancang agar pengelola bisnis/redaksi bisa menjual iklan secara mandiri **tanpa pernah merusak kecepatan maupun keindahan portal**:

1. **Slot Iklan Resmi Anti-Lompat (*Zero-CLS Reserved Slots*):**
   - Slot sudah disediakan ukuran tetapnya di tata letak:
     - `Banner Atas` (di bawah header, opsional)
     - `Rail Samping` (di bawah Terpopuler pada desktop)
     - `Sisipan Dalam Artikel` (otomatis muncul setelah paragraf ke-3 dan ke-7 — angka paragraf bisa diubah lewat slider!)
     - `Bawah Artikel` (sebelum Baca Juga)
     - `Kartu Native Sponsor` (menyatu tenang di Indeks Berita dengan label tegas `Sponsor`)
   - Setiap slot bisa dinyalakan/dimatikan terpisah untuk **Komputer** dan **Handphone**.
2. **Manajer Kampanye Iklan Langsung & Programatik:**
   - **Iklan Langsung (Direct Banner):** Unggah gambar khusus Desktop & HP, masukkan tautan tujuan, pilih slot, pilih target Rubrik (mis. iklan properti hanya tampil di rubrik `Ekonomi` & `Kota & Daerah`), atur tanggal Mulai–Berakhir otomatis.
   - **Iklan Programatik (AdSense / Google Ad Manager):** Tempel ID unit iklan di kolom khusus terverifikasi (tidak menempel skrip sembarangan).
   - **Laporan Otomatis untuk Pengiklan:** Jumlah Tayang (*Impressions*), Jumlah Klik, dan rasio CTR yang bisa diekspor ke PDF/CSV untuk dikirim ke klien!
3. **Konten Bersponsor / Advertorial Beretika:**
   - Saat menulis berita kerja sama, aktifkan sakelar **"Konten Sponsor / Advertorial"** dan isi nama mitra. Portal otomatis menampilkan label jelas `Advertorial · Didukung oleh [Mitra]`, menyetel tautan `rel="sponsored"`, dan tidak mencampurkannya ke pita Berita Kilas.
4. **Modul Dukungan Pembaca / Keanggotaan (Opsional — Sakelar Mati/Nyala):**
   - Siap diaktifkan kapan saja saat BRH Indonesia ingin membuka **Donasi Pembaca (BRH Supporter)** atau **Langganan Akses Laporan Mendalam** (terintegrasi payment gateway Indonesia: QRIS / Virtual Account via Midtrans atau Xendit).

---

### Modul 10 — Komunitas, Aduan & Hak Jawab (`Komunitas & Aduan`)
- **Kotak Masuk Terpadu (3 Tab Rapi):**
  1. **Hak Jawab & Koreksi (Prioritas Tinggi):** Formulir dari `/hak-jawab` otomatis ditandai prioritas dengan tautan berita yang dipermasalahkan, pengingat batas waktu layanan cepat Dewan Pers, dan tombol **Buat Draf Artikel Hak Jawab** yang otomatis tertaut ke berita asal.
  2. **Laporan Warga (*Tip Line*):** Informasi, foto, atau dokumen kiriman masyarakat dari `/kirim-laporan` — bisa diteruskan menjadi **Penugasan Liputan** ke wartawan!
  3. **Pesan Umum & Permintaan Iklan:** Masuk terpisah agar tidak bercampur dengan urusan redaksi.
- **Moderasi Komentar & Jajak Pendapat:**
  - Jika fitur komentar dinyalakan: filter kata kasar otomatis, mode *Setujui Sebelum Tayang* atau *Tayang Langsung dengan Laporan*, tombol 1-klik Setujui / Sembunyikan / Blokir akun pengganggu.
  - Kelola daftar Polling aktif & lihat hasil suara real-time.

---

### Modul 11 — Analitik Redaksi yang Mudah Dipahami (`Analitik`)
Bukan grafik rumit untuk analis data—melainkan jawaban langsung atas pertanyaan redaksi:
- **Sedang Dibaca Sekarang (*Live Pulse*):** Jumlah pembaca aktif saat ini & 5 artikel yang sedang ramai.
- **Kualitas Keterlibatan (Bukan Sekadar Klik):**
  - *Total Pembaca & Tayangan* (hari ini / 7 hari / 30 hari / rentang khusus).
  - **Tingkat Selesai Baca (*Read Completion %*):** Berapa persen pembaca yang membaca sampai paragraf akhir (membedakan berita clickbait vs berita berkualitas!).
  - **Rata-rata Durasi Baca** (menit:detik).
- **Performa per Rubrik, Format & Penulis:** Rubrik mana paling tumbuh, format apa paling disukai, dan jam berapa trafik puncak pembaca BRH Indonesia.
- **Asal Pembaca:** Pencarian Google, Google Discover, WhatsApp / Langsung, Media Sosial, Buletin Email.
- **Ringkasan Uji Judul (A/B Test)** & tombol **Unduh Laporan Rapat Redaksi (CSV/PDF)**.

---

### Modul 12 — Kalender & Meja Penugasan (`Kalender & Tugas`)
- **Kalender Redaksi Visual (Mingguan / Bulanan):** Menampilkan semua berita terjadwal tayang, berita sudah terbit, serta agenda liputan penting (mis. Rapat DPR, Rilis BPS, Hari Besar).
- **Alur Usulan Liputan (*Pitch*) → Penugasan → Draf:**
  - Wartawan mengirim usulan liputan singkat (Ide, Rubrik, Narasumber Rencana, Estimasi Selesai) dari HP.
  - Redaktur menyetujui & menetapkan tenggat waktu.
  - 1 klik **"Mulai Tulis Naskah"** langsung membuat draf artikel yang terhubung dengan tugas tersebut!

---

### Modul 13 — Tim, Peran, Izin Granular & Jejak Audit (`Tim & Akses`)
Memperluas sistem akun solid yang sudah ada di `TeamAccountsView.tsx`:
- **Peran Bawaan yang Lebih Lengkap (Tetap Mudah Dipilih):**
  - `Master Admin` (kendali penuh sistem & keamanan)
  - `Pemimpin Redaksi` (kendali penuh redaksi, rubrik, tata letak, tim non-master)
  - `Redaktur Pelaksana` (review, terbitkan, atur headline/beranda, kalender, live blog)
  - `Redaktur Rubrik` (terbitkan & review khusus pada rubrik yang diizinkan)
  - `Reporter` (tulis naskah, kirim review, kirim entri live blog, unggah media)
  - `Kontributor` (kirim draf untuk review pada rubrik tertentu)
  - `Pengelola Iklan & Bisnis` *(baru, opsional)* — hanya bisa akses modul `Iklan & Sponsor` + laporan iklan, tidak bisa menyentuh naskah berita!
  - `Moderator Komunitas` *(baru, opsional)* — hanya bisa akses `Komunitas & Aduan`.
- **Izin Granular Tambahan:** `canManageRubrics`, `canManageHomepage`, `canManagePagesAndMenus`, `canManageAds`, `canSendDistribution`, `canModerateCommunity`, `canViewAnalytics`, `canManageSiteSettings`, `canViewAuditLog`.
- **Keamanan Akun:** Pengelolaan sesi perangkat (sudah ada) + opsi **Verifikasi 2 Langkah (2FA Authenticator)** untuk Master Admin & Pemred.
- **Jejak Audit (*Audit Log*):** Catatan permanen (siapa menerbitkan, mengubah berita, mengubah tata letak beranda, menghapus media, mengganti pengaturan situs, atau mengubah izin akun — lengkap dengan waktu WIB & IP).

---

### Modul 14 — Pengaturan Situs Menyeluruh (`Pengaturan Situs` — Total Zero-Dev Control)
Semua hal yang biasanya mengharuskan memanggil developer kini diatur lewat formulir bersih ber-tab:

1. **Identitas & Brand:** Nama Media, Tagline, Logo Versi Terang & Gelap, Favicon, Zona Waktu (WIB/WITA/WIT), Format Tanggal, Warna Aksen (bawaan BRH Crimson `#bf091c` dengan pemeriksa kontras otomatis WCAG AA).
2. **Identitas Perusahaan Pers (Dewan Pers):** Nama Badan Hukum (PT/Yayasan), Alamat Kantor Redaksi, Telepon/WhatsApp Resmi, Email Redaksi, Email Pengaduan/Hak Jawab, Nomor/Tautan Sertifikat Verifikasi Dewan Pers, Tautan Media Sosial Resmi.
3. **Google, SEO & Perayapan:** Pola judul halaman, deskripsi default situs, gambar sampul default untuk WhatsApp/FB, kode verifikasi Google Search Console / Bing, pengatur **`robots.txt` ramah awam** (termasuk sakelar *"Izinkan/Batasi Bot Pelatihan AI seperti GPTBot/CCBot"*), dan **Daftar Pengalihan Tautan (301 Redirects)** — otomatis terisi saat alamat berita diubah, plus bisa ditambah manual.
4. **Sakelar Fitur (*Feature Flags*):** Nyalakan/matikan dengan 1 tombol geser:
   - Mode Baca Gelap/Sepia untuk Pembaca
   - Pemutar Audio / Text-to-Speech
   - Sistem Komentar Pembaca
   - Akun Pembaca & Personalisasi "Untuk Anda"
   - Buletin Email (Newsletter)
   - Notifikasi Berita Kilas (Web Push)
   - Slot Iklan & Sponsor
   - Dukungan Pembaca / Keanggotaan
   - Asisten AI Redaksi
   - **Mode Pemeliharaan (*Maintenance Mode*):** Menampilkan halaman pemberitahuan sopan kepada publik saat redaksi melakukan migrasi besar, sementara tim redaksi tetap bisa login dan melihat pratinjau.
5. **Integrasi & Koneksi:** Formulir aman (nilai kunci dienkripsi di database) dengan tombol **"Uji Koneksi"** untuk: Analitik Eksternal (GA4 / Plausible), Layanan Email (Resend / Brevo / SMTP), Web Push (VAPID), Asisten AI (Gemini / OpenAI), Saluran Telegram, dan Payment Gateway (Midtrans / Xendit).
6. **Cadangan Data & Kesehatan Sistem:**
   - Indikator status Database Turso, pemakaian ruang Cloudflare R2, status Sitemap & Google News Feed.
   - Tombol **"Segarkan Cache Portal"** 1-klik.
   - **Ekspor Data Penuh** (unduh seluruh artikel, rubrik, halaman, dan pengaturan dalam format JSON/CSV untuk arsip keamanan kepemilikan data).

---

## 7. Arsitektur Data, Teknis, Performa & Keamanan

### 7.1. Evolusi Skema Database (`prisma/schema.prisma` di Turso / LibSQL)

Skema tetap ringan, relasional bersih, dan hemat baca/tulis pada Turso SQLite. Berikut peta penambahan model terhadap 5 model yang sudah ada (`EditorAccount`, `EditorSession`, `LoginRateLimit`, `Article`, `EditorialNote`):

```mermaid
erDiagram
    Category ||--o{ Category : "parent/sub-rubrik"
    Category ||--o{ Article : "rubrik utama"
    EditorAccount ||--o{ Article : "penulis"
    Article ||--o{ ArticleCoAuthor : "tim kontributor"
    Article ||--o{ ArticleRevision : "riwayat versi"
    Article ||--o{ ArticleCorrection : "ralat & hak jawab"
    Article ||--o{ ArticleTag : "topik"
    Tag ||--o{ ArticleTag : "topik"
    SpecialSeries ||--o{ SpecialSeriesArticle : "liputan khusus"
    Article ||--o{ SpecialSeriesArticle : "bagian seri"
    Article ||--o{ LiveBlogEntry : "entri live blog"
    MediaAsset ||--o{ ArticleMediaUsage : "dipakai di"
    Article ||--o{ ArticleMediaUsage : "aset"
    AdSlot ||--o{ AdCampaign : "kampanye"
    Article ||--o{ ArticleAnalyticsDaily : "statistik harian"
    ReaderAccount ||--o{ ReaderBookmark : "tersimpan"
    ReaderAccount ||--o{ ReaderFollow : "mengikuti"
    Article ||--o{ ArticleComment : "komentar"
```

#### Ringkasan Model & Perluasan Tabel Utama
1. **Perluasan `Article`:**
   - Status baru: `SCHEDULED` dan `RETRACTED` (dicabut dengan pernyataan resmi); soft-delete `deletedAt`.
   - Rubrik relasional: `categoryId` (referensi ke `Category`) + kompatibilitas mundur selama migrasi.
   - Penjadwalan & Embargo: `scheduledAt`, `unpublishAt`.
   - Pengayaan Konten: `isLiveBlog`, `liveBlogStatus` (`LIVE`/`ENDED`), `keyTakeawaysJson`, `audioUrl`, `audioDurationSec`, `aiDisclosure`.
   - SEO & Sosial: `seoTitle`, `seoDescription`, `ogImage`, `canonicalUrl`, `noIndex`, `headlineVariantB`.
   - Monetisasi: `isSponsored`, `sponsorName`, `sponsorUrl`, `accessLevel` (`FREE`/`REGISTERED`/`SUPPORTER`).
   - Kolaborasi: `lockedById`, `lockedAt`, `allowComments`, `retractionReason`.
2. **Taksonomi & Seri:** `Category` (hierarkis `parentId`, `slug`, `name`, `description`, `accentColor`, `coverImage`, `layoutMode`, `leadEditorId`, `showInNav`, `sortOrder`, `active`), `Tag` (`slug`, `name`, `description`, `bannerImage`, `isTrending`), `ArticleTag`, `SpecialSeries`, `SpecialSeriesArticle`, `LocationPreset`.
3. **Riwayat, Koreksi & Live:** `ArticleCoAuthor` (role: `CO_AUTHOR`, `REPORTER`, `PHOTOGRAPHER`, `FACT_CHECKER`), `ArticleRevision` (snapshot JSON terkompresi + ringkasan perubahan), `ArticleCorrection` (type: `UPDATE`, `CORRECTION`, `RIGHT_OF_REPLY`, `linkedArticleId`), `LiveBlogEntry` (`status`, `isPinned`, `blocksJson`, `authorId`).
4. **Galeri Media (DAM):** `MediaAsset` (`r2Key`, `url`, `mimeType`, `width`, `height`, `sizeBytes`, `focalX`, `focalY`, `altText`, `caption`, `credit`, `licenseType`, `licenseExpiresAt`, `folder`, `uploadedById`) & `ArticleMediaUsage`.
5. **Kendali Situs Zero-Dev:** `SiteSetting` (`key`, `group`, `valueJson`, `isSecret`, `updatedById`), `HomepageLayout` (`status`: `DRAFT`/`PUBLISHED`/`HISTORY`, `preset`, `sectionsJson`, `breakingConfigJson`, `announcementConfigJson`, `publishedById`), `NavigationMenu` & `NavigationItem`, `StaticPage`, `UrlRedirect` (`fromPath`, `toPath`, `statusCode`, `hitCount`, `isAutoGenerated`), `ArticleTemplate` (templat naskah kustom redaksi).
6. **Pembaca & Distribusi:** `ReaderAccount` & `ReaderSession` (terpisah tegas dari `EditorAccount`), `ReaderBookmark`, `ReaderFollow` (target: `CATEGORY`/`TAG`/`AUTHOR`), `ArticleComment`, `Poll` + `PollOption` + `PollVote`, `PublicSubmission` (type: `RIGHT_OF_REPLY`, `CORRECTION`, `TIP_LINE`, `ADVERTISING`, `GENERAL`), `NewsletterSubscriber`, `NewsletterCampaign`, `PushSubscription`.
7. **Monetisasi, Analitik & Tata Kelola:** `AdSlot`, `AdCampaign`, `ArticleAnalyticsDaily` (agregasi per artikel per hari: `views`, `uniqueEstimate`, `completions`, `totalReadSeconds`, `sourceBreakdownJson` — sangat efisien untuk Turso!), `HeadlineExperiment`, `EditorialAssignment` (kalender & pitch), `AuditLog`, plus kolom baru di `EditorAccount` (`showInMasthead`, `mastheadOrder`, `ukwLevel`, `ukwNumber`, `totpSecretEncrypted`, `totpEnabled`).

### 7.2. Arsitektur Performa Tinggi (Next.js 16.4 + Turso + R2)

- **Caching Instan Next.js 16 (`Cache Components`):**
  - Mengaktifkan `cacheComponents: true` dan `partialPrefetching: true` di `next.config.ts`.
  - Halaman publik (`/`, `/berita/[slug]`, `/rubrik/[slug]`, `/topik/[slug]`, menu & pengaturan situs) memakai direktif `'use cache'` + `cacheLife(...)` + `cacheTag('homepage' | 'article:<slug>' | 'category:<slug>' | 'site-settings')`.
  - Setelah editor memilih **Terbitkan Berita**, **Simpan Tata Letak**, atau **Ubah Rubrik**, segarkan tag terkait dengan `updateTag(...)` di Server Actions atau `revalidateTag(...)` di Route Handlers. Uji kebutuhan kesegaran dan profil cache sesuai jalur mutasi.
- **Pencarian Cepat Server-Side (SQLite FTS5 di Turso):**
  - Membuat tabel virtual `ArticleSearchIndex` menggunakan FTS5 pada Turso (`title`, `summary`, `plainText`, `tags`, `location`, `authorName`, `categoryName`) yang otomatis diperbarui saat artikel diterbitkan/diperbarui. Pencarian tetap di bawah `50ms` meski artikel mencapai `100.000+`.
- **Analitik Hemat & Non-Blocking:**
  - Pelacakan pembacaan (*view*, *read depth 25/50/75/100%*, *engaged time*) dikirim ringan via `navigator.sendBeacon` ke endpoint agregasi harian (`ArticleAnalyticsDaily`) — tidak pernah memblokir rendering halaman pembaca.
- **Penjadwalan Otomatis (*Scheduled Jobs*):**
  - Endpoint cron aman (`/api/cron/publish-tick`, diverifikasi header secret) berjalan tiap 1 menit (via Vercel Cron / Cloudflare Cron / systemd timer VPS) untuk:
    1. Menerbitkan artikel `SCHEDULED` yang sudah masuk waktu tayang + menyegarkan cache tag.
    2. Menonaktifkan pita Berita Kilas & kampanye iklan yang melewati tanggal berakhir.
    3. Menghapus permanen item di Sampah yang lebih dari 30 hari.
- **Optimasi Gambar & Zero-CLS:**
  - Semua media di R2 disajikan lewat CDN/domain kustom dengan `Cache-Control: public, max-age=31536000, immutable`, atribut `object-position: ${focalX}% ${focalY}%` dari Galeri Media, serta rasio aspek eksplisit (`aspect-ratio`) pada seluruh gambar dan slot iklan agar **CLS mendekati 0.00**.

### 7.3. Arsitektur Keamanan & Kepatuhan

1. **Isolasi Total Identitas:** Autentikasi Pembaca (`ReaderAccount`) dan Tim Redaksi (`EditorAccount`) memakai tabel, cookie, dan jalur terpisah.
2. **Proteksi XSS pada Konten & Embed:** Sanitasi HTML ketat (seperti `sanitizeRichHtml` di `src/lib/article-blocks.ts` yang diperluas), *whitelist* domain embed media sosial/video, dan isolasi iframe dengan `sandbox`.
3. **Enkripsi Kredensial Integrasi:** Semua API key pihak ketiga yang disimpan melalui `Pengaturan Situs` dienkripsi di server memakai **AES-256-GCM** dengan master key dari environment variable (`SETTINGS_ENCRYPTION_KEY`) dan tidak pernah dikirim ulang dalam bentuk teks terang ke browser.
4. **Perlindungan Skrip & Iklan:** Hanya `SUPER_ADMIN` yang dapat menyetel integrasi analitik/AdSense melalui slot terverifikasi; redaktur biasa tidak bisa menyisipkan `<script>` mentah.
5. **Kepatuhan UU PDP & Dewan Pers:** Jejak audit tidak bisa diubah, mekanisme hapus akun pembaca, dan transparansi penuh identitas perusahaan pers serta hak jawab.

---

## 8. Peta Jalan Implementasi Bertahap (6 Fase)

Urutan rilis, dependensi, dan kriteria penerimaan tersedia di [Roadmap BRH Indonesia](ROADMAP_BRHID_NEWS_PLATFORM.md). Status tugas dan bukti implementasi dicatat di [Tracker Implementasi](TRACKER_BRHID_NEWS_PLATFORM.md).

Implementasi dirancang secara **inkremental dan selalu siap produksi (*shippable*) di akhir setiap fase**, tanpa merusak fitur yang sudah berjalan:

### Fase 1 — Fondasi Zero-Dev Inti, Skala Portal & SEO Berita (Prioritas Tertinggi)
> **Hasil Nyata:** Website mulai bisa dikelola rubrik, menu, halaman legal, dan identitasnya tanpa developer, siap menembus Google News & Google Discover, serta sanggup menampung ribuan berita.
- [x] Migrasi model database: `Category` (dinamis + sub-rubrik), `Tag` + `ArticleTag`, `SiteSetting`, `StaticPage`, `NavigationMenu`/`Item`, `UrlRedirect`.
- [x] Modul Ruang Redaksi: **Rubrik & Topik** (CRUD, sub-rubrik, urutan `↑/↓`, warna, gabung tag ganda, topik trending).
- [x] Modul Ruang Redaksi: **Halaman & Menu** (pengatur menu header/footer visual, CMS halaman statis, generator **Box Redaksi** otomatis).
- [x] Modul Ruang Redaksi: **Pengaturan Situs** (identitas brand, data perusahaan pers Dewan Pers, SEO global, pengalihan tautan 301 otomatis + manual, sakelar fitur dasar).
- [x] Halaman Publik baru & Skalabilitas: `/rubrik/[slug]`, `/topik/[slug]`, `/penulis/[username]`, `/indeks`, `/cari` (SQLite FTS5 + pagination server-side, mengganti filter memori di `PortalView.tsx`), serta halaman legal Dewan Pers.
- [x] Paket SEO Berita Penuh: JSON-LD `NewsArticle` & `Organization`, `news-sitemap.xml` (48 jam), `sitemap.xml`, `robots.txt` dinamis, RSS utama & per rubrik, OG tags & `max-image-preview:large`.
- [x] Aktifkan strategi cache publik bertag Next.js 16 (`unstable_cache` + `revalidateTag(tag, { expire: 0 })` + `revalidatePath`).

### Fase 2 — Pengatur Tata Letak Beranda Visual, Galeri Media & Upgrade Meja Redaksi
> **Hasil Nyata:** Redaksi memegang kendali penuh atas wajah beranda, manajemen foto profesional, dan kolaborasi penulisan tanpa risiko bentrok atau salah edit.
- [x] Modul **Tata Letak Beranda Visual** (`HomepageLayout`): 4 preset edisi, susun & aktifkan zona, kurasi manual/otomatis/hibrida + durasi pin otomatis, kontrol Pita Kilas & Pengumuman berbatas waktu, pratinjau Desktop/HP, dan rollback versi.
- [x] Modul **Galeri Media Terpusat (DAM)** (`MediaAsset`): indeks seluruh aset R2, pencarian, pakai ulang dari editor, **Titik Fokus Pintar 1-tap**, metadata kredit/lisensi/kedaluwarsa, dan proteksi hapus aset yang sedang dipakai.
- [x] Upgrade **Meja Naskah (`ArticleComposer`)**: Jadwal Tayang (`SCHEDULED`) + endpoint cron, Kunci Sunting (*Article Locking*), Riwayat Versi + Diff + Pulihkan, Multi-Byline (`ArticleCoAuthor`), Panel **Ralat/Pembaruan/Hak Jawab** (Dewan Pers), Pratinjau Kartu Google & WhatsApp, Sampah (*Soft Delete* 30 hari), dan Templat Naskah Kustom.

### Fase 3 — Pengalaman Membaca Kelas Dunia & Format Jurnalisme Modern
> **Hasil Nyata:** Pengalaman pembaca melampaui portal berita konvensional—interaktif, mendalam, cepat, dan nyaman di mata maupun telinga.
- [x] Modul **Liputan Langsung (`Live Blog`)**: Editor ala chat WhatsApp multi-wartawan di HP/desktop + halaman `/live/[slug]` auto-update + kotak Poin Utama + schema `LiveBlogPosting`.
- [x] Modul **Liputan Khusus (`SpecialSeries`)**: Pembuat microsite laporan khusus `/liputan-khusus/[slug]` tanpa developer.
- [x] **8 Balok Konten Baru:** Galeri Foto/Lightbox, Perbandingan Foto Sebelum/Sesudah, Tabel & Grafik Data Interaktif, Linimasa (*Timeline*), Embed Media Sosial Aman, Pemutar Audio/Podcast, Kartu "Baca Juga" Internal, dan Polling Pembaca.
- [x] Upgrade **Halaman Baca Pembaca:** Mode **Gelap Charcoal & Sepia**, kotak **Intisari 30 Detik**, **Mode Dengar Berita (Audio + TTS)**, Daftar Isi Lompat untuk *Deep Dive*, **Generator Kartu Kutipan (Quote Card)** untuk WhatsApp/IG, dan *Print Stylesheet*.

### Fase 4 — Retensi Pembaca, Distribusi Milik Sendiri & Komunitas Sehat
> **Hasil Nyata:** BRH Indonesia membangun basis pembaca setia langsung (*owned audience*), tidak bergantung sepenuhnya pada algoritma media sosial.
- [x] **PWA & Mode Baca Offline:** Manifest, Service Worker aman, simpan artikel untuk dibaca tanpa internet.
- [x] **Daftar Baca (`/tersimpan`), Akun Pembaca & Feed `/untuk-anda`:** Bookmark & ikuti rubrik/penulis untuk tamu maupun sinkron via Akun Pembaca terpisah.
- [x] Modul **Distribusi & Buletin:** Penyusun Buletin Email (*Ringkasan Pagi/Sore*), Pusat Notifikasi Berita Kilas (*Web Push* berbasis rubrik), Generator Poster Berita untuk IG/WA, dan auto-broadcast opsional ke Telegram/X.
- [x] Modul **Komunitas & Aduan:** Halaman & kotak masuk terpadu untuk **Hak Jawab**, **Permintaan Koreksi**, dan **Laporan Warga (*Tip Line*)** + sistem komentar termoderasi (opsional lewat Sakelar Fitur) & reaksi pembaca.

### Fase 5 — Monetisasi Zero-CLS, Analitik Redaksi & Kalender Meja Liputan
> **Hasil Nyata:** Media dapat bertumbuh secara bisnis dengan data redaksi akurat dan operasional tim yang terencana.
- [x] Modul **Iklan & Sponsor (`Monetisasi`):** Slot iklan resmi Zero-CLS, kampanye banner Desktop/HP terjadwal dengan target rubrik, dukungan kode AdSense/GAM tervalidasi, laporan tayangan/klik untuk pengiklan, dan label **Advertorial** transparan.
- [x] Modul **Analitik Redaksi:** Dasbor real-time, metrik **Tingkat Selesai Baca (*Read Depth*)**, durasi baca, performa rubrik/penulis/jam tayang, sumber trafik, dan ekspor laporan rapat redaksi.
- [x] **Uji Variasi Judul (*Headline A/B Testing*)** langsung di dalam editor.
- [x] Modul **Kalender & Tugas Redaksi:** Kalender jadwal tayang + alur usulan liputan (*pitch*) → penugasan → draf artikel.
- [x] **Dukungan Pembaca / Keanggotaan (Opsional):** Toggle aktifkan donasi *BRH Supporter* atau akses laporan mendalam (Midtrans/Xendit/QRIS).

### Fase 6 — Kecerdasan Redaksi, Keamanan Enterprise & Skala Masa Depan
> **Hasil Nyata:** Keunggulan operasional jangka panjang setara penerbit internasional terdepan.
- [x] **Asisten AI Redaksi Beretika (*Human-in-the-Loop*):** Ringkasan 3 poin, cek EYD, saran judul/tag, transkripsi/dikte suara, dengan deklarasi transparansi opsional.
- [x] **Mode Wartawan Lapangan Offline-First & Dikte Suara:** Pemulihan draf lokal otomatis + indikator koneksi real-time + dikte suara Bahasa Indonesia (`SpeechRecognition`).
- [x] **Tata Kelola Enterprise:** Jejak Audit (*Audit Log*) lengkap, Verifikasi 2 Langkah (2FA TOTP) untuk pimpinan/admin, pengelola cadangan/ekspor penuh, dan API publik read-only / sindikasi terkelola.

---

## 9. Indikator Keberhasilan (KPI Kelas Dunia)

| Dimensi | Metrik Keberhasilan | Target |
| --- | --- | --- |
| **Operasional Tanpa Developer** | Persentase tugas harian & bisnis (ubah rubrik, tata letak, menu, halaman, iklan, SEO, redirect, buletin) yang dilakukan tanpa menyentuh kode | **100%** |
| **Kemudahan User Awam (Desktop & HP)** | Waktu yang dibutuhkan editor baru untuk menulis, melampirkan foto, dan menerbitkan berita pertama dari HP tanpa panduan teknis | **< 3 menit** |
| **Kecepatan & Kualitas Teknis** | Lighthouse Performance, Accessibility, Best Practices, SEO di Mobile; LCP / INP / CLS | **>= 95** · LCP `<= 2,0 dtk` · INP `<= 200 mdtk` · CLS `<= 0,05` |
| **Kualitas Bacaan & Retensi** | Rata-rata Tingkat Selesai Baca (*Read Completion*) & porsi pembaca kembali (*Returning Readers*) | Naik berkelanjutan dengan *zero* komplain iklan mengganggu |
| **Kredibilitas & Kepatuhan** | Pemenuhan standar Verifikasi Dewan Pers (Box Redaksi, Pedoman Media Siber, tautan Ralat/Hak Jawab) & Trust Project | **100% Terpenuhi Otomatis** |

---

## Lampiran: Prinsip Pengambilan Keputusan Saat Eksekusi

Setiap kali satu fitur dari rencana ini mulai dibangun, wajib melewati **3 uji saring wajib** sebelum rilis:
1. **Uji User Awam:** *"Bisakah seorang jurnalis atau pemilik media non-IT memakai fitur ini tanpa bertanya ke programmer?"* Jika tidak, sederhanakan bahasa dan buat preset bawaannya.
2. **Uji Layar HP `360px`:** *"Bisakah fitur ini diselesaikan dengan nyaman memakai satu ibu jari di HP tanpa meluber ke samping atau tertutup keyboard?"*
3. **Uji `UI_GUIDELINES.md`:** *"Apakah tampilannya tetap tenang, matte bertingkat, garis 1px, satu CTA BRH Crimson per layar, dan bebas elemen pajangan yang tidak membantu tugas?"*
