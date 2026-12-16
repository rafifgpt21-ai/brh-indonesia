<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Standar UI Aplikasi (Wajib Otomatis — Tanpa Perlu Diingatkan)

Seluruh pekerjaan desain, komponen, layout, dan perbaikan antarmuka pada proyek BRH Indonesia **wajib selalu mengikuti**:

1. **Standar gaya aplikasi saat ini** yang terdokumentasi lengkap di [`docs/UI_GUIDELINES.md`](docs/UI_GUIDELINES.md) (acuan implementasi: `src/app/redaksi/redaksi.css` untuk Ruang Redaksi dan `src/app/globals.css` untuk Portal Publik).
2. **Skill `matte-tactile-ui`**: permukaan matte bertingkat (`Backdrop` → `Shell` → `Panel` → `Paper`), garis batas tunggal `1px`, kedalaman mikro taktil (`ghost` / `well` / `raised`), satu CTA primer BRH Crimson (`#bf091c`) per konteks, dan stabilitas geometri tanpa jitter.
3. **Skill `no-ui-bullshit`**: setiap elemen yang terlihat harus berguna bagi tugas utama; hapus kartu/label/metadata/jargon berlebih; gunakan bahasa Indonesia yang ringkas dan literal; langsung beri akses ke aksi utama tanpa hambatan.
4. **Pemanfaatan ruang penuh (Full-Space Layout)**: manfaatkan seluruh lebar dan tinggi ruang kerja yang tersedia (kanvas naskah full-bleed tanpa kartu kecil yang mengambang di lautan ruang kosong; panel & halaman akun memanfaatkan ruang secara penuh).
5. **Mobile-first & scrollbar minimalis seragam**: gunakan single-mount responsif (tanpa duplikasi editor di DOM), arsitektur app-shell `100dvh` di mobile, bebas overflow horizontal di `360px+`, dan scrollbar tipis tanpa tombol panah (`4px` mobile / `6px` desktop) yang konsisten dengan desktop. Tempatkan filter langsung di atas koleksi dan biarkan panel konten bergulir hingga baris terakhir.
6. **Navigasi Instan (0 ms Skeleton), Top Bar Persisten & Efisiensi Server (Wajib Default)**: setiap klik navigasi di seluruh aplikasi (Portal maupun Ruang Redaksi) wajib merespons instan dengan skeleton matte sesuai bentuk halaman tujuan sambil menjaga beban server & database seminimal mungkin. Acuan lengkap wajib diikuti di [`docs/NAVIGATION_AND_PERFORMANCE_GUIDELINES.md`](docs/NAVIGATION_AND_PERFORMANCE_GUIDELINES.md):
   - **Top Bar Persisten + Animasi Pil Geser Optimistik:** Seluruh rute publik portal wajib berada di `src/app/(portal)/...` (menggunakan `<PortalChrome>` persisten dari `src/app/(portal)/layout.tsx`, tanpa membungkus ulang `<PortalChrome>`/`<header>`/`<main>` di `page.tsx` anak) sehingga top navigation bar tidak pernah ter-unload dan indikator pil aktif bergeser halus secara optimistik saat pindah halaman; `loading.tsx` di dalam `(portal)` wajib memakai skeleton konten-saja (`*ContentSkeleton`).
   - Selalu gunakan `SmartLink` (`@/components/SmartLink`, `prefetch={false}` + intent prefetch; `prefetchStrategy="none"` untuk tautan ke `/redaksi`) — jangan pakai `next/link` mentah yang memicu prefetch storm.
   - Setiap rute baru di `src/app/` **wajib** memiliki `loading.tsx` yang cocok dan terdaftar di `resolveRouteSkeletonKind()` pada `src/components/RouteSkeletons.tsx`.
   - Gunakan `useInstantNavigation().navigateInstant(...)` untuk navigasi terprogram / form filter (dilarang `<form method="get">` full reload).
   - Di Ruang Redaksi, seluruh tab/view asinkron wajib memakai `studioDataCache.ts` (SWR + fetch hanya untuk tab aktif), code-splitting `next/dynamic` untuk modul berat, dan skeleton matte (`StudioSkeletons.tsx`) — dilarang teks polos `"Memuat..."`.
   - Di server & API, selalu pakai `select` Prisma ringan (tanpa `content`/`blocksJson` untuk daftar/analitik), `React.cache()` + `unstable_cache` + `invalidateCacheTags`, lazy-load widget below-the-fold, serta `Cache-Control` tepat guna.
7. **Pembaruan otomatis panduan UI**: setiap kali pengguna menyampaikan perubahan preferensi UI/UX, **selalu perbarui [`docs/UI_GUIDELINES.md`](docs/UI_GUIDELINES.md)** (dan bagian ini di `AGENTS.md` bila menyangkut aturan inti) agar standar aplikasi selalu sinkron untuk sesi berikutnya.

