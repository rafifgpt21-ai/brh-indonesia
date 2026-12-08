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
   - `prefetchStrategy="intent"` (default): hanya memanggil `router.prefetch()` **setelah niat nyata pengguna** — hover `65 ms` (mengabaikan sapuan kursor cepat), keyboard `focus`, atau `touchstart` — dengan deduplikasi `60 detik` (maks. 80 entri) dan otomatis nonaktif pada mode hemat data (`saveData`) atau jaringan `2G`.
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

## 5. Kontrak Efisiensi Server, Database & Cache

1. **Proyeksi `select` ringan untuk daftar & analitik:**
   - Dilarang memakai `prisma.article.findMany({ include: ... })` tanpa `select` pada query daftar, kartu, feed, atau analitik. Selalu gunakan `ARTICLE_CARD_SELECT`, `STUDIO_ARTICLE_LIST_SELECT`, atau `select` eksplisit yang menghilangkan `content` dan `blocksJson`.
2. **Deduplikasi per-request + Cache ter-tag + On-demand invalidation:**
   - Seluruh getter server publik di `src/lib/site-config.ts` dan `src/lib/public-data.ts` wajib dibungkus `React.cache()` di atas `unstable_cache(..., { revalidate, tags })`.
   - Seluruh mutasi di API wajib memanggil `invalidateCacheTags(...)` sehingga TTL cache server (`300s`) dan ISR (`revalidate = 60..300`) aman tanpa data basi.
3. **Next.js Client Router Cache (`next.config.ts`):**
   - Pertahankan `experimental.staleTimes: { dynamic: 30, static: 300 }` agar navigasi bolak-balik antar laman (mis. Beranda ↔ Rubrik ↔ Berita ↔ Indeks) berjalan **0 ms dengan 0 request ulang ke server** selama 30 detik.
4. **Minimalkan panggilan API dari halaman baca publik:**
   - Pencatatan tayangan (`views`) + analitik harian digabung dalam **1 panggilan** `POST /api/analytics` (dilarang menambah fetch terpisah seperti `GET /api/articles/[id]?trackView=1`).
   - Komponen di bawah lipatan seperti komentar (`ArticleCommentsSection`) wajib memakai `IntersectionObserver` (`rootMargin: "320px"`) + skeleton agar tidak menembak DB jika pembaca tidak menggulir ke bawah.
   - Endpoint GET publik yang user-agnostic (mis. `/api/public/feed`, `/api/comments?articleId=...`) wajib mengirim header `Cache-Control: public, s-maxage=..., stale-while-revalidate=...`. Endpoint privat/terautentikasi (`scope=studio`, akun, dll.) **dilarang keras** memakai `public` cache (gunakan `private, no-store`).
   - Endpoint `/api/auth/me` di sisi pembaca/editor Portal wajib di-cache di memori klien (`60 detik`) dan hanya melakukan query daftar sesi jika `?sessions=1`.
5. **Optimisasi media:**
   - Gambar di bawah lipatan pada `NewsImage` dan `StudioImage` wajib memakai `loading="lazy"` + `decoding="async"`; gambar hero LCP memakai `priority` (`loading="eager"` + `fetchPriority="high"`).
   - `next.config.ts` mengaktifkan `images: { formats: ["image/avif", "image/webp"], minimumCacheTTL: 3600 }`.

---

## 6. Daftar Periksa Wajib Sebelum Menyelesaikan Perubahan Baru

- [ ] Apakah semua tautan internal baru memakai `SmartLink` (dan `prefetchStrategy="none"` untuk tautan ke `/redaksi`)?
- [ ] Jika menambah halaman publik Portal baru: apakah berada di dalam `src/app/(portal)/...` tanpa membungkus ulang `<PortalChrome>`/`<main>`, dan apakah `loading.tsx`-nya memakai `*ContentSkeleton` agar top navigation bar tetap persisten tanpa unload?
- [ ] Jika menambah rute baru di `src/app/...`: apakah sudah ada `loading.tsx` dan terdaftar di `resolveRouteSkeletonKind()` (`RouteSkeletons.tsx`)?
- [ ] Jika menambah form filter/pencarian: apakah memakai `navigateInstant()` (bukan `<form method="get">` reload penuh)?
- [ ] Jika menambah tab/panel asinkron di Ruang Redaksi: apakah memakai `studioDataCache.ts`, hanya fetch untuk tab aktif, dan menampilkan skeleton matte (`StudioSkeletons.tsx`) saat memuat?
- [ ] Jika menambah query Prisma untuk daftar/rekap: apakah memakai `select` eksplisit tanpa `content` / `blocksJson` dan batas `take`?
- [ ] Apakah `npm run lint` dan `npm run build` lulus tanpa error?
