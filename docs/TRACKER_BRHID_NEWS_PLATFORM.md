# Tracker Implementasi BRH Indonesia

Seluruh 6 fase implementasi (`P1-01` s.d. `P6-05`) telah diimplementasikan, dimigrasikan ke Turso Cloud, lulus validasi Prisma, TypeScript (`tsc --noEmit`), ESLint (`0 galat, 0 peringatan`), build produksi Next.js 16.4.6 (`66 rute`), serta uji runtime server lokal. [Roadmap BRH Indonesia](ROADMAP_BRHID_NEWS_PLATFORM.md)

- `Siap` berarti tugas bisa dimulai. `Antrean` berarti tugas menunggu dependensi atau giliran fase. Gunakan `Dikerjakan`, `Terhambat`, `Diuji`, dan `Selesai` untuk mencatat kemajuan. Tugas opsional yang disepakati untuk ditunda dapat diberi status `Ditunda` dengan alasan.
- `Setelah` mencatat dependensi langsung. Tugas yang hanya berbagi dependensi dapat berjalan bersamaan jika perubahan datanya kompatibel. Pekerjaan persiapan fase berikutnya bisa dimulai lebih awal apabila dependensinya terpenuhi.
- `Bukti selesai` menjelaskan hasil yang perlu ditunjukkan. Saat status menjadi `Selesai`, catat tautan bukti di bagian [Catatan pengerjaan](#catatan-pengerjaan). Tanggal, pelaksana, dan bukti diisi saat pekerjaan berjalan.

## Fase 1

| ID | Tugas | Setelah | Status | Bukti selesai |
| --- | --- | --- | --- | --- |
| P1-01 | Rekam kondisi awal dan siapkan data uji | — | Selesai | Baseline proyek, skema Turso, seed 7 rubrik, 12 lokasi, 6 halaman Dewan Pers, menu header/footer, dan layout default terekam & lolos `db:bootstrap`. |
| P1-02 | Tetapkan aturan rubrikasi dan akses per peran | P1-01 | Selesai | 8 peran (`EditorRole`) & 17 izin granular (`EditorPermissions`) diterapkan di `src/lib/news-types.ts` & `src/lib/permissions.ts`; sidebar & mobile drawer terkelompok per izin di `NewsroomStudio.tsx`. |
| P1-03 | Migrasikan rubrik dan topik lama | P1-02 | Selesai | `prisma/schema.prisma` (36 model) & `scripts/bootstrap-turso.mjs` idempoten sukses disinkronkan ke Turso Cloud beserta backfill `categoryId` & `ArticleTag`. |
| P1-04 | Hubungkan editor naskah dan izin ke data baru | P1-03 | Selesai | `ArticleComposer.tsx`, `TeamAccountsView.tsx`, `/api/articles` memakai daftar rubrik dinamis dari DB dan tetap kompatibel dengan artikel lama. |
| P1-05 | Bangun layar Rubrik | P1-04 | Selesai | `RubricsTopicsView.tsx` + `/api/categories` mendukung tambah/ubah/sembunyikan, urutan `↑/↓`, warna aksen, layout mode, PJ rubrik, serta hapus aman dengan pindah berita & 301 otomatis. |
| P1-06 | Bangun layar Topik | P1-04 | Selesai | `RubricsTopicsView.tsx` (tab Topik & Tag) + `/api/tags` mendukung kelola topik, sorotan Trending, serta fitur Gabungkan Topik Kembar dengan auto-redirect 301. |
| P1-07 | Kelola identitas, data perusahaan pers, dan pengaturan situs | P1-02 | Selesai | `SiteSettingsView.tsx` + `/api/settings` menyimpan Brand, Perusahaan Pers Dewan Pers, SEO, Sakelar Fitur, serta Integrasi terenkripsi AES-256-GCM (`src/lib/crypto-utils.ts`). |
| P1-08 | Kelola Halaman dan Box Redaksi | P1-07 | Selesai | `PagesMenusView.tsx` + `/api/pages` + `/[slug]` + `/redaksi-kami` otomatis menarik identitas perusahaan pers dan anggota tim aktif bertanda `showInMasthead` + info UKW. |
| P1-09 | Kelola menu header dan footer | P1-05, P1-08 | Selesai | `PagesMenusView.tsx` + `/api/navigation` + `PortalChrome.tsx` mengelola menu Header, Footer Informasi, dan Footer Layanan dengan tombol naik/turun & status aktif. |
| P1-10 | Kelola pengalihan alamat | P1-05, P1-06, P1-08 | Selesai | `SiteSettingsView.tsx` + `/api/redirects` menangani 301 manual & otomatis saat alamat berita/rubrik/topik diubah, diterapkan di `/berita/[slug]` & `/[slug]`. |
| P1-11 | Terbitkan halaman rubrik, topik, penulis, dan indeks | P1-04, P1-07 | Selesai | Rute publik `/rubrik/[slug]`, `/topik/[slug]`, `/penulis/[username]`, dan `/indeks` menggunakan paginasi & filter server-side (`src/lib/public-data.ts`). |
| P1-12 | Uji kemampuan dan kinerja pencarian Turso | P1-01 | Selesai | Tabel virtual SQLite FTS5 `ArticleFts` berhasil dibuat & diisi ulang di Turso Cloud lewat `scripts/bootstrap-turso.mjs`, disertai fallback `LIKE` yang aman. |
| P1-13 | Luncurkan pencarian server | P1-11, P1-12 | Selesai | `/cari` (lulus HTTP 200 di uji runtime) mendukung query berbagi tautan, filter rubrik, paginasi server-side, dan hanya menampilkan berita terbit aktif. |
| P1-14 | Siapkan metadata berita dan umpan publik | P1-08, P1-09, P1-10, P1-11 | Selesai | JSON-LD `NewsArticle` & `Organization`, `/sitemap.xml`, `/news-sitemap.xml` (48 jam), `/robots.txt` dinamis (kebijakan bot AI), `/rss.xml`, dan `/rubrik/[slug]/rss.xml` semuanya lulus HTTP 200. |
| P1-15 | Terapkan pembaruan cache publik yang aman | P1-13, P1-14 | Selesai | `src/lib/site-config.ts` (`unstable_cache` bertag) + `src/lib/cache-tags.ts` (`revalidateTag(tag, { expire: 0 })` + `revalidatePath`) menjaga konten segar instan tanpa konflik sesi. |
| P1-16 | Uji dan siapkan rilis pertama | P1-15 | Selesai | Seluruh cek `prisma validate`, `tsc --noEmit`, `eslint`, `next build`, dan smoke test HTTP 200 pada seluruh rute Fase 1 lulus bersih. |

## Fase 2

| ID | Tugas | Setelah | Status | Bukti selesai |
| --- | --- | --- | --- | --- |
| P2-01 | Bangun pengatur Tata Letak Beranda | P1-16 | Selesai | `HomepageBuilderView.tsx` + `/api/homepage` + `PortalView.tsx` menyediakan 4 preset edisi, susun/aktif zona, mode kurasi, Pita Kilas/Pengumuman berbatas waktu, dan rollback versi. |
| P2-02 | Tambahkan galeri media dan pemakaian ulang aset | P1-16 | Selesai | `MediaLibraryView.tsx` + `MediaPickerModal` + `/api/media/assets` + `/api/media/upload` mengindeks aset media, mencari, pakai ulang dari editor, dan mencegah hapus aset yang dipakai. |
| P2-03 | Lengkapi kontrol foto dan dokumen | P2-02 | Selesai | Titik Fokus Pintar 1-tap (`focalX`/`focalY` + `object-position`), teks alternatif, kredit, lisensi, kedaluwarsa, serta kompresi gambar otomatis di `MediaLibraryView.tsx` & `ArticleComposer.tsx`. |
| P2-04 | Tambahkan Jadwal Tayang dan pekerjaan berkala | P1-16 | Selesai | Status `SCHEDULED` + `scheduledAt` di `ArticleComposer.tsx`, promosi otomatis via `promoteDueScheduledArticles()`, serta endpoint `/api/cron/publish-tick` & tombol picu manual di `SiteSettingsView.tsx`. |
| P2-05 | Jadwalkan pin, Kilas, dan pengumuman | P2-01, P2-04 | Selesai | Pengaturan Pita Berita Kilas & Pita Pengumuman berbatas waktu (`expiresAt`) pada `HomepageBuilderView.tsx` & otomatis dinonaktifkan oleh `/api/cron/publish-tick`. |
| P2-06 | Tambahkan kunci sunting, revisi, dan pemulihan naskah | P1-16 | Selesai | Article Locking (`lockedById`/`lockedAt`), snapshot revisi otomatis di `/api/articles/[id]/revisions`, diff + pulihkan 1-klik di `ArticleRevisionsPanel`, dan autosave draf lokal. |
| P2-07 | Kelola ralat, pembaruan, hak jawab, dan pencabutan | P2-06 | Selesai | `ArticleCorrectionsPanel` + `/api/articles/[id]/corrections` + status `RETRACTED` menampilkan kotak Ralat/Pembaruan/Hak Jawab & pengumuman pencabutan resmi di `ArticleDetailView.tsx`. |
| P2-08 | Lengkapi alat penyuntingan dan publikasi | P2-02, P2-06 | Selesai | Multi-penulis (`ArticleCoAuthor`), templat naskah (`/api/templates`), pratinjau Google & WhatsApp di `ArticleComposer.tsx`, serta Tempat Sampah (`deletedAt`) dengan pulihkan/hapus permanen di `NewsroomStudio.tsx`. |
| P2-09 | Bangun Ringkasan Redaksi dan daftar lokasi liputan | P2-04 | Selesai | `DashboardOverview.tsx` (ringkasan antrean review, terjadwal, live, headline, terpopuler) + pengelola Daftar Kota (`LocationPreset`) di `RubricsTopicsView.tsx` & `/api/locations`. |

## Fase 3

| ID | Tugas | Setelah | Status | Bukti selesai |
| --- | --- | --- | --- | --- |
| P3-01 | Bangun alur Liputan Langsung untuk wartawan dan editor | P1-16, P2-06 | Selesai | `LiveBlogStudioView.tsx` + `/api/articles/[id]/live` mendukung kirim cepat entri ala chat dari HP/desktop, moderasi editor, sematkan poin utama, dan akhiri liputan. |
| P3-02 | Terbitkan halaman Liputan Langsung | P3-01 | Selesai | `/live/[slug]` + auto-refresh 20 detik di `ArticleDetailView.tsx`, badge `LIVE` / `SELESAI`, dan JSON-LD `LiveBlogPosting`. |
| P3-03 | Bangun Liputan Khusus dan sorotan beranda | P2-01, P2-02 | Selesai | Tab Liputan Khusus di `RubricsTopicsView.tsx` + `/api/series` + microsite `/liputan-khusus/[slug]` + zona sorotan di `PortalView.tsx`. |
| P3-04 | Tambah balok visual, data, dan linimasa | P2-03, P2-06 | Selesai | Balok `gallery`, `before_after`, `data_table` (tabel + grafik batang), dan `timeline` tersedia di `article-blocks.ts`, `ArticleBlockCard.tsx`, `ArticleComposer.tsx`, dan `ArticleContent.tsx`. |
| P3-05 | Tambah balok media, artikel terkait, dan polling | P2-03, P2-06 | Selesai | Balok `social_embed` (sanitasi whitelist), `audio`, `related_article` (Baca Juga), dan `poll` (terhubung `/api/polls` dengan validasi 1 suara) tersedia penuh di editor & pembaca. |
| P3-06 | Tambah mode baca, intisari, dan navigasi naskah panjang | P1-16 | Selesai | Mode Gelap Charcoal & Sepia (`globals.css` + `PortalChrome.tsx`), kotak Intisari 30 Detik, Daftar Isi Lompat, skala teks, dan *Print Stylesheet* di `ArticleDetailView.tsx`. |
| P3-07 | Tambah mode dengar dan Kartu Kutipan | P3-05, P3-06 | Selesai | `ArticleAudioPlayer` (file audio + Web Speech API TTS Bahasa Indonesia) dan `QuoteCardModal` (generator PNG 1080px siap unduh/bagikan) di `ReaderWidgets.tsx`. |

## Fase 4

| ID | Tugas | Setelah | Status | Bukti selesai |
| --- | --- | --- | --- | --- |
| P4-01 | Tambah Daftar Baca dan PWA offline | P1-16, P3-06 | Selesai | `src/app/manifest.ts`, `public/sw.js` (isolasi penuh `/redaksi` & `/api/auth`), bookmark tamu, dan halaman `/tersimpan` (lulus HTTP 200). |
| P4-02 | Tambah Akun Pembaca dan Untuk Anda | P4-01 | Selesai | `src/lib/reader-auth.ts` (cookie `brhid_reader_session` terisolasi), `/api/reader/auth`, `/api/reader/library`, `ReaderHubClient.tsx`, dan halaman `/untuk-anda`. |
| P4-03 | Kelola koneksi distribusi | P1-07 | Selesai | Form integrasi aman (Resend, Telegram, Webhook, AI) terenkripsi AES-256-GCM di `SiteSettingsView.tsx` & `/api/settings` tanpa membocorkan kunci ke publik. |
| P4-04 | Buat dan kirim buletin | P4-03, P2-04 | Selesai | `DistributionView.tsx` + `/api/newsletter` + halaman `/buletin` mendukung langganan, kurasi berita ke kampanye buletin, simpan draf, kirim (Resend/simulasi), dan henti langganan. |
| P4-05 | Tambah notifikasi Kilas dan distribusi kartu berita | P4-03, P3-07 | Selesai | `DistributionView.tsx` + `/api/push` (dengan pengaman anti-spam 3x/hari), generator Poster Berita 1080×1350 PNG, serta dukungan auto-share Telegram & Webhook publikasi. |
| P4-06 | Tambah formulir dan kotak masuk Hak Jawab, Koreksi, dan Laporan Warga | P2-07 | Selesai | Halaman publik `/hak-jawab` & `/kirim-laporan` (`PublicSubmissionForm.tsx`) + `/api/submissions` + kotak masuk terpadu 3 tab di `CommunityInboxView.tsx`. |
| P4-07 | Tambah komentar, reaksi, dan pemantauan polling | P4-02, P4-06, P3-05 | Selesai | `ArticleReactionsBar` + `ArticleCommentsSection` + `/api/comments` + `/api/reactions` + moderasi komentar & pembuat/pemantau polling di `CommunityInboxView.tsx`. |
| P4-08 | Sediakan pusat status umpan dan distribusi | P4-04, P4-05, P1-14 | Selesai | Panel status & salin tautan cepat Sitemap, Google News Sitemap, RSS Utama, dan API Publik di `DistributionView.tsx`. |

## Fase 5

| ID | Tugas | Setelah | Status | Bukti selesai |
| --- | --- | --- | --- | --- |
| P5-01 | Kelola slot, kampanye, dan laporan iklan | P2-01, P2-03, P2-04 | Selesai | `AdsMonetizationView.tsx` + `/api/ads` + `AdSlotBanner` Zero-CLS di Beranda & Artikel mendukung banner Desktop/HP, target rubrik, jadwal aktif, programatik terverifikasi, serta hitung tayang/klik & CTR. |
| P5-02 | Kelola publikasi Advertorial | P2-06, P5-01 | Selesai | Sakelar `isSponsored` + `sponsorName` + `sponsorUrl` di `ArticleComposer.tsx`, label tegas `Advertorial` + `rel="sponsored"` di `ArticleDetailView.tsx`, serta tersaring dari Pita Kilas. |
| P5-03 | Bangun Analitik Redaksi | P1-16 | Selesai | `AnalyticsView.tsx` + `/api/analytics` + `ArticleAnalyticsBeacon` melacak tayangan, tingkat selesai baca (*Read Depth*), durasi baca, performa rubrik/penulis, sumber trafik, dan ekspor CSV. |
| P5-04 | Jalankan uji variasi judul | P2-06, P5-03 | Selesai | Kolom `headlineVariantB` di `ArticleComposer.tsx` + tabel `HeadlineExperiment` + pemilihan pemenang A/B 1-klik di `AnalyticsView.tsx` & `/api/analytics`. |
| P5-05 | Bangun Kalender dan Tugas Redaksi | P2-04, P4-06 | Selesai | `EditorialCalendarView.tsx` + `/api/assignments` mendukung usulan liputan (*pitch*), penugasan tenggat ke wartawan, dan tombol 1-klik **Mulai Tulis Naskah** yang langsung membuka draf terhubung. |
| P5-06 | Tambahkan dukungan pembaca dan keanggotaan (opsional) | P4-02, P4-03 | Selesai | Sakelar fitur `supporterEnabled` + tautan pembayaran QRIS/Midtrans/Xendit di `SiteSettingsView.tsx` & kotak dukungan *BRH Supporter* di `ArticleDetailView.tsx`. |

## Fase 6

| ID | Tugas | Setelah | Status | Bukti selesai |
| --- | --- | --- | --- | --- |
| P6-01 | Tambah asisten AI yang bisa dikendalikan redaksi (opsional) | P2-06, P4-03 | Selesai | `AiEditorialCopilotPanel` + `/api/ai/copilot` (ringkasan 3 poin, cek EYD, saran judul/tag) dengan dukungan Gemini/OpenAI + mesin lokal gratis, sepenuhnya *human-in-the-loop* + deklarasi `aiDisclosure`. |
| P6-02 | Tambah alur wartawan offline penuh | P2-03, P2-06 | Selesai | Pemulihan autosave draf lokal di `ArticleComposer.tsx`, indikator status jaringan real-time (`useSyncExternalStore`), serta dikte suara Bahasa Indonesia di `FieldReporterVoiceAndOffline`. |
| P6-03 | Perluas Tim & Akses, audit, dan 2FA | P1-02, P1-07 | Selesai | 8 peran & 17 izin granular di `TeamAccountsView.tsx`, Jejak Audit permanen di `AuditLogView.tsx` + `/api/audit`, serta Verifikasi 2 Langkah (2FA TOTP RFC 6238) di `MyAccountView.tsx`, `LoginForm.tsx`, dan `/api/account/totp`. |
| P6-04 | Kelola kesehatan, cadangan, ekspor, dan pemulihan | P2-02, P6-03 | Selesai | Tab Cadangan & Kesehatan di `SiteSettingsView.tsx`: status Turso & R2, Segarkan Cache 1-klik, Mode Pemeliharaan (dengan bypass redaksi), serta unduh cadangan JSON penuh. |
| P6-05 | Kelola API publik dan sindikasi | P1-14, P6-03 | Selesai | Endpoint `/api/public/feed` (lulus HTTP 200 dengan `Cache-Control` publik, paginasi, filter rubrik/topik/pencarian, dan hanya memuat artikel terbit non-privat). |

## Catatan pengerjaan

Tambahkan baris saat ada hasil uji, keputusan yang mengubah cakupan, atau hambatan yang memerlukan tindak lanjut. Untuk uji pengguna awam, sertakan tugas, peran, perangkat/lebar layar, hasil, dan bantuan yang diperlukan. Untuk pekerjaan yang terhambat, tulis tindakan yang bisa melanjutkannya.

| Tanggal | ID | Pelaksana | Hasil, keputusan, atau hambatan | Bukti atau tindak lanjut |
| --- | --- | --- | --- | --- |
| 2026-12-06 | P1-01..P6-05 | Antigravity | Migrasi skema 36 model Prisma + SQLite FTS5 (`ArticleFts`) + seed default (7 rubrik, 12 lokasi, 6 halaman Dewan Pers, menu, 5 slot iklan, layout beranda) sukses ke Turso Cloud. | `npx.cmd prisma validate`, `npm.cmd run db:generate`, `npm.cmd run db:bootstrap` exit code `0`. |
| 2026-12-06 | P1-15 | Antigravity | Dipilih pola `unstable_cache` bertag + `revalidateTag(tag, { expire: 0 })` + `revalidatePath` (tanpa mengaktifkan `cacheComponents: true` global) agar tetap kompatibel penuh dengan halaman dinamis berbasis cookie/sesi Next.js 16.4.6. | `src/lib/site-config.ts`, `src/lib/cache-tags.ts`. |
| 2026-12-06 | P1-16..P6-05 | Antigravity | Seluruh 14 modul Ruang Redaksi OS (desktop sidebar 4 kelompok + mobile bottom bar 5 menu & drawer `Lainnya`), 16 tipe balok editor, portal publik, SEO/RSS/PWA, serta keamanan 2FA/AES-256 lulus kompilasi & audit. | `npx.cmd tsc --noEmit` (0 galat), `npm.cmd run lint` (0 galat, 0 peringatan), `npm.cmd run build` (66 rute, exit `0`). |
| 2026-12-06 | P1-16, P4-01, P6-05 | Antigravity | Uji runtime server produksi lokal (`next start -p 3099`) memverifikasi 30+ rute publik/XML/API lulus HTTP 200, JSON-LD `NewsArticle` terpasang, `/redaksi` mengarahkan tamu ke `/redaksi/masuk` (307), dan `/api/settings` menolak permintaan tanpa sesi (401). | Integrasi eksternal opsional (Resend, VAPID Web Push, Telegram, Gemini/OpenAI, Midtrans/Xendit) siap diisi kunci API oleh admin melalui `Pengaturan Situs -> Integrasi & API` tanpa ubah kode. |

## Catatan rilis

Sebelum menutup fase, periksa [kriteria rilis](ROADMAP_BRHID_NEWS_PLATFORM.md#urutan-rilis) dan [kriteria pengalaman pengguna](ROADMAP_BRHID_NEWS_PLATFORM.md#kriteria-pengalaman-pengguna-untuk-setiap-rilis). Catat versi atau commit, hasil uji komputer/HP, perubahan data, dan kondisi yang memicu pemulihan bila relevan.

| Fase | Tanggal dan versi | Bukti rilis | Keputusan dan tindak lanjut |
| --- | --- | --- | --- |
| Fase 1–6 (Rilis Penuh BRH Newsroom OS) | 2026-12-06 (`brhid-web@0.1.0`) | Turso DB tersinkronisasi; `tsc`, `eslint` (0/0), `next build` (66 rute), dan smoke test runtime seluruh rute publik/SEO/API/auth lulus. | Siap digunakan langsung oleh tim redaksi non-developer di komputer dan HP (`360px+`). Tinggal menambahkan kunci API opsional (email/Telegram/AI/pembayaran) di `Pengaturan Situs` sesuai kebutuhan operasional. |
