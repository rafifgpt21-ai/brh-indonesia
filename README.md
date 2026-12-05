# BRHID Web

Starter web app dengan Next.js App Router dan TypeScript, Prisma ORM dengan Turso Cloud untuk database, serta Cloudflare R2 untuk penyimpanan berkas.

## Menjalankan secara lokal

Gunakan Node.js 20.19+, 22.12+, atau 24 LTS.

```sh
npm install
npm run dev
```

Buka http://localhost:3000. Prisma Client dibuat otomatis sebelum server pengembangan dan build dijalankan. Halaman awal dan build bisa berjalan tanpa kredensial.

## Menghubungkan Turso dan R2

Database website ini adalah `brh-indonesia` dengan URL `libsql://brh-indonesia-rafifgpt21.aws-ap-northeast-1.turso.io`. Konfigurasi koneksi pada mesin pengembangan disimpan di `.env.local` yang diabaikan Git. Untuk deployment, pasang `TURSO_DATABASE_URL` dan `TURSO_AUTH_TOKEN` pada environment server hosting.

Schema awal di `prisma/migrations/20261204233402_init/migration.sql` sudah diterapkan ke database tersebut dan menyediakan tabel `EditorAccount`, `Article`, serta `EditorialNote`. Jangan jalankan ulang migrasi awal pada database yang sudah memiliki tabel ini.

Antarmuka newsroom saat ini masih memakai data contoh dan `localStorage` melalui `src/lib/news-store.tsx`. Konfigurasi Turso menyiapkan akses database dari server melalui `getPrisma()`; aksi antarmuka belum menyimpan data ke Turso.

Untuk mesin baru yang belum memiliki konfigurasi, salin `.env.example` menjadi `.env.local` di root proyek, isi nilai di bawah, lalu mulai ulang server. Pertahankan `.env.local` yang sudah terisi pada mesin ini.

| Variabel | Nilai |
| --- | --- |
| `TURSO_DATABASE_URL` | URL database dari Turso Cloud |
| `TURSO_AUTH_TOKEN` | Token akses untuk database tersebut |
| `R2_ENDPOINT` | Endpoint S3 API dari dashboard R2, biasanya `https://<account-id>.r2.cloudflarestorage.com` |
| `R2_BUCKET_NAME` | Nama bucket R2 |
| `R2_ACCESS_KEY_ID` | Access Key ID dari kredensial S3 untuk R2 |
| `R2_SECRET_ACCESS_KEY` | Secret Access Key dari kredensial S3 untuk R2 |

- Panggil `getPrisma()` dari `@/lib/prisma` untuk mengakses Turso melalui Prisma Client. [Dokumentasi Prisma untuk Turso](https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/sqlite#turso-libsql)
- Panggil `getR2()` dari `@/lib/r2` untuk mendapatkan `client` dan `bucket` saat menjalankan perintah SDK S3. [Dokumentasi R2](https://developers.cloudflare.com/r2/examples/aws/aws-sdk-js-v3/)

Kedua modul tersedia untuk kode server, seperti Server Components, Server Actions, dan Route Handlers. Kredensial dibaca pada saat klien pertama kali digunakan.

## Mengubah schema Prisma

Tambahkan model aplikasi ke `prisma/schema.prisma`. Buat migrasi di SQLite lokal, lalu buat ulang Prisma Client.

```sh
npx prisma migrate dev --name nama-perubahan
npm run db:generate
```

Prisma CLI memakai `prisma/dev.db`. Untuk menerapkan perubahan ke Turso, jalankan SQL dari setiap migrasi yang belum diterapkan menggunakan Turso CLI. Contoh PowerShell berikut memakai nama database dan jalur migrasi sebagai placeholder. [Dokumentasi Turso CLI](https://docs.turso.tech/cli/db/shell)

```powershell
Get-Content -Raw .\prisma\migrations\folder-migrasi\migration.sql | turso db shell nama-database
```

## Pemeriksaan

```sh
npm run lint
npx prisma validate
npm run build
```
