# BRH Indonesia — Panduan Standar Navigasi Instan, Skeleton & Efisiensi Server (Default Wajib)

Dokumen ini adalah **standar arsitektur default** untuk setiap fitur baru, halaman baru, pembaruan komponen, maupun perubahan API pada Portal Publik maupun Ruang Redaksi BRH Indonesia.

Prinsip utama: **Respon klik 0 ms di sisi pengguna, beban seminimal mungkin di sisi server & database.**

---

## 1. Kontrak Navigasi Instan (0 ms Click-to-Skeleton)

Setiap klik navigasi internal di seluruh aplikasi (Portal ↔ Portal, Portal ↔ Artikel, Portal ↔ Ruang Redaksi, Login ↔ Ruang Redaksi, filter/pencarian, dan perpindahan tab di Ruang Redaksi) **wajib merespons pada frame pertama (`<16 ms`)**:

1. **Global Instant Navigation Layer (`src/components/InstantNavigationProvider.tsx`)** terpasang di root layout (`src/app/layout.tsx`):
   - Menangkap klik tautan internal secara langsung (tanpa jeda debounce), mengekspos target optimistik (`pendingHref`, `pendingPathname`, `pendingKind`, `pendingSurface`), dan menampilkan **top progress bar 2px BRH Crimson**.
   - **Portal ↔ Portal (Top Bar Persisten — Anti-Unload):** Seluruh rute publik portal berada di dalam grup rute `src/app/(portal)/layout.tsx` dengan `<PortalChrome>` persisten. Transisi antar-halaman portal **tidak pernah menutupi atau me-remount top navigation bar**; `PortalChrome` langsung menggeser indikator pil aktif secara optimistik (`SlidingPortalNav` + `.nav-pill-slider`, `280ms cubic-bezier(0.22, 1, 0.36, 1)`) dan hanya menukar konten `<main className="portal-main-stage">` menjadi `<RouteContentSkeleton kind={pendingKind} />` lalu memunculkan halaman baru dengan *opacity-only fade* (`175ms`, bebas `transform` agar `position: fixed`/`sticky` tetap aman).
   - **Lintas Shell (`Portal` ↔ `Ruang Redaksi` / `Login`):** Memasang `.instant-nav-overlay` penuh ber-skeleton sesuai shell tujuan (`RedaksiShellSkeleton`, `RedaksiAuthSkeleton`, atau full portal skeleton) hingga rute tujuan ter-commit.
   - Menutup status transisi secara otomatis begitu `usePathname()` + `useSearchParams()` berpindah (termasuk perubahan query seperti `?page=2`, `?q=...`, `?rubrik=...`), serta langsung membatalkan transisi bila pengguna kembali mengklik rute yang sedang aktif.
   - Memiliki pengaman anti-terjebak: tombol `Escape`, `popstate`, serta watchdog timeout `12 detik`.
2. **Navigasi terprogram wajib memakai `useInstantNavigation()`:**
   - **Dilarang** memakai `router.push(...)` / `router.replace(...)` mentah tanpa `navigateInstant(...)` atau `startNavigation(...)` untuk perpindahan halaman penuh (mis. hasil pencarian, filter indeks, redirect login/logout).
   - **Dilarang** memakai `<form method="get" action="...">` HTML native yang memicu *full browser reload*. Gunakan form SPA client (`src/components/PortalFilterForm.tsx` atau `navigateInstant`).
   - Khusus transisi autentikasi (`LoginForm` / `handleLogout`), panggil `startNavigation(target)` lalu `router.replace(target)` + `router.refresh()` (serta `clearStudioCache()` saat logout) agar Client Router Cache (`staleTimes`) tidak pernah menampilkan sesi akun sebelumnya. Untuk navigasi konten biasa, cukup `navigateInstant(target)` tanpa `router.refresh()`.

---

## 2. Aturan Wajib `<SmartLink>` (Anti Prefetch Storm)

1. **Seluruh tautan internal wajib menggunakan `SmartLink`** (`import { SmartLink as Link } from "@/components/SmartLink"`), **bukan** `import Link from "next/link"` langsung.
2. **Mengapa:** Default `<Link>` Next.js memicu viewport prefetch otomatis pada 40–60 tautan saat pengguna menggulir halaman, membebani server & database untuk halaman yang 95% tidak pernah diklik.
3. **Perilaku default `<SmartLink>`:**
   - `prefetch={false}` secara default (0 request spekulatif saat scroll).
   - `prefetchStrategy="intent"` (default): hanya memanggil `router.prefetch()` **setelah niat nyata pengguna** — hover desktop `150 ms` (mengabaikan sapuan kursor cepat), `pointerdown` khusus mouse, atau keyboard `focus` (**tanpa** `touchstart` agar scroll sentuhan mobile tidak memicu prefetch palsu) — dengan deduplikasi `5 menit` (maks. 100 entri), melewati `/cari` dan `/indeks`, dan otomatis nonaktif pada mode hemat data (`saveData`) atau jaringan `2G`.
   - `prefetchStrategy="none"`: wajib dipakai pada tautan menuju rute terautentikasi/dinamis berat seperti `/redaksi`, `/redaksi/masuk`, `/redaksi?edit=...` dari Portal Publik agar tidak pernah memicu query DB saat hanya tersentuh kursor.

---

## 3. Aturan Wajib Skeleton, Route Group `(portal)` & `loading.tsx` untuk Setiap Rute Baru

Setiap kali menambahkan **rute halaman baru** di `src/app/...`:

1. **Rute publik Portal wajib ditempatkan di dalam `src/app/(portal)/...`:**
   - **Dilarang** membungkus ulang `<PortalChrome>`, `<header className="portal-header">`, `<footer className="portal-footer">`, atau `<main>` di dalam `page.tsx` anak — semuanya sudah disediakan secara persisten oleh `src/app/(portal)/layout.tsx` (top bar tidak pernah unload dan halaman anak tidak perlu mem-fetch/serialisasi ulang `navItems`/`trendingTags`/`categories` hanya untuk chrome).
   - `loading.tsx` di dalam `src/app/(portal)/...` **wajib** merender komponen **skeleton konten-saja** (`*ContentSkeleton` atau `RouteContentSkeleton` dari [`src/components/RouteSkeletons.tsx`](../src/components/RouteSkeletons.tsx)) — dilarang merender ulang `PortalHeaderSkeleton` di dalam grup `(portal)`.
2. **Wajib membuat `loading.tsx`** di folder segmen rute baru tersebut yang me-render komponen skeleton dari [`src/components/RouteSkeletons.tsx`](../src/components/RouteSkeletons.tsx).
3. **Wajib mendaftarkan pola URL-nya** di `resolveRouteSkeletonKind(pathname)` (dan `resolveRouteSurface(pathname)` bila menambah shell baru di luar portal/redaksi) pada `src/components/RouteSkeletons.tsx` (tanpa `"use client"` agar ringan di Server Component).
4. **Skeleton Ruang Redaksi bersifat self-contained di `globals.css`** (`.rdx-skel-*`) agar tampil presisi sejak frame pertama saat transisi dari Portal Publik ke `/redaksi` bahkan sebelum `redaksi.css` termuat.
5. **Dilarang keras** menampilkan teks mentah `"Memuat..."`, `"Menyiapkan..."`, atau flash empty state `"Belum ada..."` saat data masih diambil. Gunakan:
   - Portal Publik: `.portal-skel` (mendukung tema Light, Dark, Sepia & `prefers-reduced-motion`).
   - Ruang Redaksi: `.rdx-skel` & komponen di [`src/components/studio/StudioSkeletons.tsx`](../src/components/studio/StudioSkeletons.tsx).

---

## 4. Standar Ruang Redaksi: SWR Cache, Code Splitting & Lazy Article Body

1. **Client SWR Cache (`src/components/studio/studioDataCache.ts`):**
   - Setiap view asinkron di Ruang Redaksi wajib memakai `fetchStudioCached` + `getStudioCache` (TTL segar `45 detik`, maks. stale `5 menit`, plus deduplikasi request paralel) agar perpindahan antar-tab terasa **0 ms** tanpa refetch berulang ke server.
   - Setelah mutasi (`POST`/`PATCH`/`DELETE`), wajib memanggil `invalidateStudioCache(...)` lalu muat ulang dengan `force: true` (atau perbarui cache secara langsung via `setStudioCache`).
   - Saat logout, wajib memanggil `clearStudioCache()`.
2. **Fetch hanya data tab aktif:**
   - Dilarang memuat semua endpoint sub-tab secara serentak pada mount (mis. memuat `/api/tags`, `/api/series`, `/api/locations` padahal pengguna hanya membuka tab `Rubrik`).
   - Sub-tab statis (mis. `Umpan & API Publik`) wajib melakukan **0 panggilan API**.
3. **Code Splitting (`next/dynamic`):**
   - Modul Ruang Redaksi berukuran besar (`ArticleComposer`, `PortalHubView`, `MediaLibraryView`, `AudienceHubView`, `SettingsHubView`, `EditorialCalendarView`, `LiveBlogStudioView`, `RichTextBlockEditor`) wajib diimpor secara dinamis dengan fallback skeleton matte dari `StudioSkeletons.tsx`.
4. **Lazy Hydration Isi Naskah (`STUDIO_ARTICLE_LIST_SELECT`):**
   - Query daftar naskah di `/redaksi` dan `GET /api/articles?scope=studio` **wajib** memakai `STUDIO_ARTICLE_LIST_SELECT` (tanpa kolom berat `content` dan `blocksJson`) dan `take` terukur.
   - Isi lengkap (`content` + `blocks`) hanya diambil untuk **1 artikel** saat pengguna membuka `StoryPreviewDrawer` atau `ArticleComposer` (dan langsung di-cache di state klien), sementara deep-link `?edit=` / `?story=` di-hydrate paralel di server.

---

## 5. Kontrak Efisiensi Server, Database & Cache (Target Hemat Usage ≥50x)

1. **Rute Publik Wajib Full Static ISR (Tanpa `await props.searchParams` di Server Component):**
   - Seluruh halaman publik portal (`/`, `/berita/[slug]`, `/rubrik/[slug]`, `/kolom`, `/kolom/[slug]`, `/topik/[slug]`, `/penulis/[username]`, `/liputan-khusus/[slug]`, `/indeks`, `/cari`, `/tersimpan`, `/untuk-anda`, `/redaksi-kami`, `/[slug]`, plus `/robots.txt`, `/manifest.webmanifest`, `/sitemap.xml`, `/rss.xml`, `/news-sitemap.xml`) **wajib** berjalan sebagai Static/ISR penuh dengan TTL panjang (`3600s` untuk daftar/beranda, `86400s` untuk artikel & halaman statis, `300s` untuk live blog) + **on-demand revalidation** via `invalidateCacheTags(...)` pada setiap mutasi redaksi.
   - Pagination arsip memakai sub-rute statis `/hal/[page]` (dan legacy `?page=N` dialihkan via `redirects()` di `next.config.ts` dengan **0 Proxy/Function invocation**). Filter interaktif di `/indeks` & `/cari` mengambil data dari `/api/public/feed` yang di-cache di Vercel Edge CDN (`s-maxage=900..1800`) + cache memori klien `5 menit`.
   - `src/proxy.ts` hanya boleh mencocokkan `/redaksi` (kecuali `/redaksi/masuk`). Pengalihan publik/legacy wajib berada di `next.config.ts` `redirects()`.
2. **Proyeksi `select` ringan & indeks komposit Turso:**
   - Dilarang memakai `prisma.article.findMany({ include: ... })` tanpa `select` pada query daftar, kartu, feed, atau analitik. Selalu gunakan `ARTICLE_CARD_SELECT`, `STUDIO_ARTICLE_LIST_SELECT`, atau `select` eksplisit yang menghilangkan `content` dan `blocksJson`.
   - Gunakan `orderBy: { publishedAt: "desc" }` yang cocok dengan indeks komposit `(status, deletedAt, publishedAt)` dan hindari query `OR` tanpa indeks (seperti `promoteDueScheduledArticles` yang dipecah jadi 2 point-check terindeks). Jalankan `npm run db:ensure-indexes` setelah update skema indeks.
3. **Deduplikasi per-request + Cache ter-tag + On-demand invalidation:**
   - Seluruh getter server publik di `src/lib/site-config.ts` dan `src/lib/public-data.ts` (termasuk `lookupUrlRedirectServer`, pencarian `q`, `sitemap`, `news-sitemap`, komentar publik, polling publik, dan live blog publik) wajib dibungkus `React.cache()` / `unstable_cache(..., { revalidate, tags })`.
   - Seluruh mutasi di API (termasuk profil/akun redaksi, komentar, polling, artikel, rubrik, topik, settings, cron) wajib memanggil `invalidateCacheTags(...)` beserta path terkait sehingga TTL panjang tetap **0 detik basi** saat redaksi mengubah konten.
4. **Next.js Client Router Cache (`next.config.ts`):**
   - Pertahankan `experimental.staleTimes: { dynamic: 120, static: 600 }` agar navigasi bolak-balik antar laman (mis. Beranda ↔ Rubrik ↔ Berita ↔ Indeks) berjalan **0 ms dengan 0 request ulang ke server**.
5. **Minimalkan & Gabungkan Panggilan API dari Halaman Baca Publik:**
   - **Coalesced Session Batch Analytics:** `ArticleAnalyticsBeacon` menyaring bot & bounce `<2 detik`, mendeduplikasi 30 menit/artikel, dan menggabungkan semua artikel yang dibaca dalam 1 sesi menjadi **1 batch `POST /api/analytics`** saat `visibilitychange: hidden` / `pagehide` (atau antrean ≥8), yang ditulis server dalam **1 single Turso `libsql.batch()`**.
   - **Viewable Batched Ad Impressions:** `AdSlotBanner` hanya mencatat impresi jika ≥50% terlihat selama ≥1 detik (`IntersectionObserver`) dan mengirim batch ke `POST /api/ads`.
   - **Zero-Fetch Comments & Cookie Hints:** Artikel dengan `initialCommentCount === 0` dari SSR melakukan **0 fetch** ke `/api/comments`; artikel berkomentar melazy-load via `IntersectionObserver` (`rootMargin: "320px"`). Klien hanya memanggil `/api/auth/me` jika ada cookie `brhid_editor=1`, dan hanya memanggil `/api/reader/auth` atau `/api/reader/library` jika ada cookie `brhid_reader=1`.
   - **Live Blog Adaptive Polling:** Polling hanya aktif saat tab visible (`document.visibilityState === "visible"`), mundur adaptif `30s -> 45s -> 60s` saat sepi, otomatis berhenti bila status `ENDED`, dan endpoint publik `/api/articles/[id]/live` di-cache CDN (`s-maxage=30`, `ETag` `304`).
   - Endpoint GET publik yang user-agnostic wajib mengirim `Cache-Control`, `CDN-Cache-Control`, dan `Vercel-CDN-Cache-Control`. Endpoint privat/terautentikasi wajib memakai `private, no-store`.
6. **Optimisasi media (Zero Image Optimization & Edge/R2 Direct Delivery):**
   - Gunakan `resolvePublicMediaUrl(...)` (`src/lib/media-url.ts`): 6 placeholder bawaan langsung dilayani statis dari `/images/news/*` (0 Function, 0 R2 ops), dan jika `NEXT_PUBLIC_R2_PUBLIC_URL` diatur, seluruh upload langsung dilayani Cloudflare R2 Public CDN (0% Vercel Function/Bandwidth usage).
   - Route `/api/media/uploads/[...key]` menggunakan `Vercel-CDN-Cache-Control: public, s-maxage=31536000, immutable`, `HeadObjectCommand` untuk `HEAD`, `ETag` `304`, dan streaming tanpa full buffer. Service Worker (`public/sw.js`) menyimpan media immutable secara Cache-First (maks. 150 entri).
   - Gambar yang sudah terkompresi/statis/SVG/R2 melewati `/_next/image` agar kuota Vercel Image Optimization mendekati 0; `next.config.ts` memasang `minimumCacheTTL: 2678400` (31 hari) + `deviceSizes`/`imageSizes` ramping. Logo navbar memakai aset WebP pre-sized `/brand/brh-mark-nav.webp` (~8 KB). Audio memakai `preload="none"`.

---

## 6. Daftar Periksa Wajib Sebelum Menyelesaikan Perubahan Baru

- [ ] Apakah semua tautan internal baru memakai `SmartLink` (dan `prefetchStrategy="none"` untuk tautan ke `/redaksi`)?
- [ ] Jika menambah halaman publik Portal baru: apakah berada di dalam `src/app/(portal)/...` tanpa membungkus ulang `<PortalChrome>`/`<main>`, dan apakah `loading.tsx`-nya memakai `*ContentSkeleton` agar top navigation bar tetap persisten tanpa unload?
- [ ] Jika menambah rute baru di `src/app/...`: apakah sudah ada `loading.tsx` dan terdaftar di `resolveRouteSkeletonKind()` (`RouteSkeletons.tsx`)?
- [ ] Jika menambah form filter/pencarian: apakah memakai `navigateInstant()` (bukan `<form method="get">` reload penuh)?
- [ ] Jika menambah tab/panel asinkron di Ruang Redaksi: apakah memakai `studioDataCache.ts`, hanya fetch untuk tab aktif, dan menampilkan skeleton matte (`StudioSkeletons.tsx`) saat memuat?
- [ ] Jika menambah query Prisma untuk daftar/rekap: apakah memakai `select` eksplisit tanpa `content` / `blocksJson` dan batas `take`?
- [ ] Apakah `npm run lint` dan `npm run build` lulus tanpa error?
