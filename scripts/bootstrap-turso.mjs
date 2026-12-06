import crypto from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { createClient } from "@libsql/client";

const scryptAsync = promisify(crypto.scrypt);

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!existsSync(envPath)) return;
  for (const rawLine of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    const rawValue = line.slice(eqIndex + 1).trim();
    const value = rawValue.replace(/^["']|["']$/g, "");
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) && !process.env[key]) {
      process.env[key] = value;
    }
  }
}

async function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = await scryptAsync(plain, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${salt}$${Buffer.from(derived).toString("hex")}`;
}

function escapeHtml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function markdownToBlocks(markdown, prefix) {
  const chunks = markdown
    .split(/\r?\n\s*\r?\n/)
    .map((c) => c.trim())
    .filter(Boolean);

  const blocks = [];
  let htmlBuffer = [];
  let idx = 0;

  const flushHtml = () => {
    if (htmlBuffer.length === 0) return;
    idx += 1;
    blocks.push({
      id: `${prefix}-blk-${idx}`,
      type: "text",
      content: htmlBuffer.join(""),
    });
    htmlBuffer = [];
  };

  for (const chunk of chunks) {
    if (chunk.startsWith("## ")) {
      htmlBuffer.push(`<h2>${escapeHtml(chunk.slice(3).trim())}</h2>`);
      continue;
    }
    if (chunk.startsWith("### ")) {
      htmlBuffer.push(`<h3>${escapeHtml(chunk.slice(4).trim())}</h3>`);
      continue;
    }
    if (chunk.startsWith("> ")) {
      flushHtml();
      idx += 1;
      const quoteText = chunk
        .split(/\r?\n/)
        .map((line) => line.replace(/^>\s?/, "").trim())
        .join(" ")
        .replace(/^["""]|["""]$/g, "");
      blocks.push({
        id: `${prefix}-blk-${idx}`,
        type: "quote",
        content: quoteText,
        title: "Sumber Redaksi BRH Indonesia",
        caption: "",
      });
      continue;
    }
    const lines = chunk.split(/\r?\n/).map((line) => line.trim());
    if (lines.every((line) => line.startsWith("- ") || line.startsWith("* "))) {
      const items = lines.map((line) => `<li>${escapeHtml(line.slice(2).trim())}</li>`).join("");
      htmlBuffer.push(`<ul>${items}</ul>`);
      continue;
    }
    htmlBuffer.push(`<p>${escapeHtml(chunk).replace(/\r?\n/g, "<br />")}</p>`);
  }

  flushHtml();
  return blocks;
}

const SEED_ARTICLES = [
  {
    id: "art-01",
    slug: "integrasi-tarif-tunggal-mrt-lrt-krl-jabodetabek-mulai-uji-coba-penuh",
    title: "Integrasi Tarif Tunggal MRT, LRT, dan KRL Jabodetabek Masuk Uji Coba Penuh Kuartal Ini",
    summary:
      "Pemerintah pusat dan otoritas transportasi daerah menyepakati skema batas tarif harian lintas moda untuk memangkas biaya komuter hingga 28 persen.",
    content: `Otoritas transportasi Jabodetabek bersama Kementerian Perhubungan resmi memulai tahap uji coba penuh integrasi tarif tunggal lintas moda yang menghubungkan layanan MRT, LRT, KRL Commuter Line, serta koridor utama bus pengumpan mulai pekan ini.

Skema baru tersebut menerapkan batas tarif harian (daily fare cap) berbasis jarak kumulatif, bukan lagi berdasarkan jumlah perpindahan moda. Komuter yang berpindah dari stasiun penyangga di Bekasi, Depok, atau Tangerang menuju pusat bisnis Jakarta kini hanya membayar satu struktur tarif terintegrasi.

## Dampak langsung bagi komuter harian

Berdasarkan simulasi Badan Pengelola Transportasi Jabodetabek, pekerja yang menempuh perjalanan pulang-pergi lebih dari 30 kilometer diperkirakan menghemat antara Rp180.000 hingga Rp310.000 per bulan.

> "Tujuan utama integrasi bukan sekadar menyatukan kartu pembayaran, melainkan menghapus penalti tarif setiap kali penumpang berpindah antarmoda."

Pengelola mencatat sedikitnya 1,4 juta transaksi harian akan masuk ke sistem kliring bersama pada fase pertama. Untuk mencegah antrean di gerbang stasiun padat seperti Manggarai, Dukuh Atas, dan Tanah Abang, pembaruan pembaca gerbang nirkontak telah diselesaikan di 84 stasiun.

## Tantangan pembagian subsidi antaroperator

Di balik kemudahan bagi penumpang, negosiasi teknis masih berlangsung terkait porsi subsidi kewajiban pelayanan publik (PSO) antara pemerintah pusat dan pemerintah daerah penyangga.

- Transparansi data penumpang real-time menjadi syarat mutlak audit pembagian pendapatan bulanan.
- Operator daerah meminta jaminan penyesuaian jadwal angkutan pengumpan agar kapasitas gerbong pada jam sibuk tetap seimbang.
- Evaluasi teknis pertama dijadwalkan berlangsung selama 90 hari sebelum diberlakukan permanen.

Jika uji coba berjalan tanpa hambatan pada sistem kliring pembayaran, skema serupa direncanakan menjadi acuan awal integrasi transportasi aglomerasi Bandung Raya dan Gerbangkertosusila pada semester kedua tahun depan.`,
    category: "Nasional",
    format: "STANDARD",
    status: "PUBLISHED",
    isLead: 1,
    isBreaking: 1,
    coverImage: "/api/media/placeholders/jakarta-transit.jpg",
    coverCaption:
      "Rangkaian kereta perkotaan melintas di koridor layang Jakarta saat jam berangkat kerja.",
    coverCredit: "BRH Indonesia / Dok. Redaksi",
    tags: ["Transportasi Publik", "Jabodetabek", "Kebijakan Publik"],
    location: "Jakarta",
    readMinutes: 4,
    views: 18420,
    publishedAt: "2026-12-05T16:45:00+07:00",
  },
  {
    id: "art-02",
    slug: "waktu-bongkar-muat-pelabuhan-utama-turun-ekspor-manufaktur-rebound",
    title: "Waktu Tunggu Peti Kemas di Tiga Pelabuhan Utama Turun 19 Persen, Ekspor Manufaktur Menguat",
    summary:
      "Digitalisasi manifest kepabeanan dan otomatisasi gerbang terminal mendorong pemulihan pengiriman produk elektronik dan komponen otomotif.",
    content: `Rata-rata waktu tunggu peti kemas (dwelling time) di Pelabuhan Tanjung Priok, Tanjung Perak, dan Makassar tercatat turun 19 persen sepanjang kuartal keempat menyusul integrasi penuh sistem manifest tunggal antarinstansi.

Penurunan hambatan logistik tersebut langsung tercermin pada percepatan ekspor sektor manufaktur nonmigas, terutama komponen otomotif, perangkat kelistrikan, dan produk olahan pangan.

## Efisiensi rantai pasok di lapangan

Asosiasi pengusaha logistik mencatat biaya inap kontainer di lini pertama berkurang rata-rata 11 hingga 14 persen bagi eksportir skala menengah.

- Proses verifikasi dokumen karantina dan kepabeanan kini berjalan paralel sebelum kapal bersandar.
- Jadwal kedatangan truk kontainer terhubung langsung dengan slot gerbang otomatis pelabuhan.
- Konektivitas kereta barang menuju kawasan industri Cikarang dan Gresik bertambah tiga perjalanan per hari.

Kendati demikian, pelaku usaha mengingatkan bahwa kelancaran di pelabuhan utama perlu diimbangi perbaikan akses jalan logistik dari kawasan industri penyangga agar penurunan biaya angkut darat terasa merata.`,
    category: "Ekonomi",
    format: "STANDARD",
    status: "PUBLISHED",
    isLead: 0,
    isBreaking: 0,
    coverImage: "/api/media/placeholders/pelabuhan-ekspor.jpg",
    coverCaption:
      "Deretan derek peti kemas beroperasi di terminal ekspor utama menjelang pergantian jadwal pelayaran.",
    coverCredit: "BRH Indonesia / Biro Ekonomi",
    tags: ["Ekspor", "Logistik", "Manufaktur"],
    location: "Surabaya",
    readMinutes: 3,
    views: 12650,
    publishedAt: "2026-12-05T16:10:00+07:00",
  },
  {
    id: "art-03",
    slug: "kapasitas-pusat-data-komputasi-ai-indonesia-tembus-1-2-gigawatt",
    title: "Kapasitas Pusat Data Komputasi AI di Indonesia Tembus 1,2 Gigawatt, Fokus Bergeser ke Efisiensi Energi",
    summary:
      "Operator fasilitas komputasi di Batam dan Bekasi mulai mengadopsi pendinginan cair langsung untuk menekan konsumsi air dan listrik.",
    content: `Investasi infrastruktur komputasi kecerdasan buatan di koridor Batam, Cikarang, dan Karawang mendorong total kapasitas terpasang pusat data Indonesia melampaui 1,2 gigawatt pada akhir tahun ini.

Lonjakan kepadatan daya per rak server membuat operator tidak lagi hanya bersaing pada luas lahan dan latensi kabel laut, melainkan pada efisiensi pendinginan dan ketersediaan pasokan listrik rendah karbon.

## Peralihan ke pendinginan cair

Sebagian besar fasilitas baru yang beroperasi sejak pertengahan tahun telah memasang sistem direct-to-chip liquid cooling guna menjaga rasio efisiensi daya (PUE) di bawah angka 1,35 di iklim tropis.

> "Klien korporasi perbankan dan riset kini memasukkan jejak energi serta kepastian residensi data lokal sebagai klausul utama kontrak."

Di sisi regulasi, pemerintah tengah memfinalisasi pedoman teknis klasifikasi data strategis sektor kesehatan dan keuangan agar ekosistem komputasi domestik dapat menyerap permintaan pelatihan model bahasa regional tanpa mengorbankan privasi warga.`,
    category: "Teknologi",
    format: "STANDARD",
    status: "PUBLISHED",
    isLead: 0,
    isBreaking: 0,
    coverImage: "/api/media/placeholders/pusat-data-ai.jpg",
    coverCaption:
      "Teknisi infrastruktur memeriksa kinerja pendinginan rak server di salah satu pusat data komersial.",
    coverCredit: "BRH Indonesia / Desk Teknologi",
    tags: ["Pusat Data", "AI", "Infrastruktur Digital"],
    location: "Batam",
    readMinutes: 4,
    views: 14980,
    publishedAt: "2026-12-05T15:30:00+07:00",
  },
  {
    id: "art-04",
    slug: "jejak-transmisi-plts-terapung-mengapa-listrik-bersih-belum-merata",
    title: "Di Balik Ekspansi PLTS Terapung: Hambatan Jaringan Transmisi yang Menahan Listrik Bersih Masuk ke Kota",
    summary:
      "Penelusuran lapangan BRH Indonesia menemukan kapasitas pembangkit surya tumbuh lebih cepat daripada kesiapan gardu pintar di sistem Jawa-Bali.",
    content: `Pembangunan pembangkit listrik tenaga surya (PLTS) terapung di sejumlah waduk besar Jawa Barat dan Jawa Tengah menunjukkan capaian kapasitas yang menjanjikan dalam dua tahun terakhir. Namun penelusuran data operasi harian dan wawancara dengan insinyur jaringan mengungkap persoalan struktural yang jarang dibahas: keterbatasan fleksibilitas jaringan transmisi.

Saat radiasi matahari mencapai puncaknya antara pukul 10.30 hingga 14.00 WIB, beberapa gardu induk terpaksa melakukan pembatasan serapan (curtailment) karena sistem transmisi belum dilengkapi penyimpanan baterai skala utilitas yang memadai.

## Ketimpangan investasi hulu dan jaringan

Dokumen perencanaan ketenagalistrikan memperlihatkan bahwa lebih dari dua pertiga pembiayaan transisi energi masih terfokus pada pembangunan unit pembangkit, sementara modernisasi jaringan pintar (smart grid) berjalan lebih lambat.

- Tanpa sistem penyimpanan baterai (BESS), fluktuasi awan tropis memaksa pembangkit cadangan tetap menyala pada beban minimum.
- Penguatan transmisi lintas provinsi membutuhkan pembebasan jalur yang rata-rata memakan waktu 18 hingga 24 bulan.
- Pelaku industri di kawasan manufaktur meminta skema sewa jaringan terbuka (power wheeling) dengan tarif transparan.

Para analis energi menilai keberhasilan target bauran energi bersih dalam lima tahun mendatang akan lebih ditentukan oleh seberapa cepat jaringan transmisi diperbarui, bukan semata oleh jumlah megaproyek pembangkit baru yang diresmikan.`,
    category: "Investigasi",
    format: "DEEP_DIVE",
    status: "PUBLISHED",
    isLead: 0,
    isBreaking: 0,
    coverImage: "/api/media/placeholders/plts-terapung.jpg",
    coverCaption:
      "Susunan panel surya terapung di waduk Jawa Barat pada pagi berkabut.",
    coverCredit: "BRH Indonesia / Liputan Khusus",
    tags: ["Energi Bersih", "PLTS", "Transmisi Listrik"],
    location: "Purwakarta",
    readMinutes: 7,
    views: 16210,
    publishedAt: "2026-12-05T14:20:00+07:00",
  },
  {
    id: "art-05",
    slug: "dpr-dan-pemerintah-sepakati-audit-terbuka-belanja-layanan-dasar-daerah",
    title: "DPR dan Pemerintah Sepakati Standar Audit Terbuka untuk Belanja Layanan Dasar Daerah",
    summary:
      "Mulai tahun anggaran mendatang, pemerintah kabupaten dan kota wajib mempublikasikan realisasi belanja pendidikan dan kesehatan dalam format data terbuka.",
    content: `Panitia kerja bersama di DPR dan Kementerian Keuangan menyepakati klausul keterbukaan data realisasi anggaran daerah pada revisi aturan tata kelola fiskal daerah.

Melalui ketentuan tersebut, setiap pemerintah kabupaten dan kota diwajibkan merilis rincian penyerapan anggaran layanan dasar—termasuk pengadaan obat puskesmas, rehabilitasi ruang kelas, dan air bersih—secara triwulanan dalam format data yang dapat dibaca mesin.

## Mengurangi kesenjangan informasi publik

Selama ini, laporan realisasi APBD kerap hanya tersedia dalam berkas ringkasan tahunan yang sulit ditelusuri warga maupun peneliti anggaran.

> "Keterbukaan format data per triwulan memungkinkan koreksi dini sebelum anggaran mengendap di akhir tahun."

Kementerian Dalam Negeri menyatakan portal agregasi nasional akan menyediakan standar pelaporan seragam tanpa membebani daerah dengan aplikasi baru yang terpisah.`,
    category: "Nasional",
    format: "STANDARD",
    status: "PUBLISHED",
    isLead: 0,
    isBreaking: 0,
    coverImage: "/api/media/placeholders/gedung-parlemen.jpg",
    coverCaption:
      "Kompleks lembaga legislatif di Jakarta menjelang pengesahan kesepakatan keterbukaan data fiskal daerah.",
    coverCredit: "BRH Indonesia / Desk Nasional",
    tags: ["APBD", "Transparansi", "Parlemen"],
    location: "Jakarta",
    readMinutes: 3,
    views: 9340,
    publishedAt: "2026-12-05T13:50:00+07:00",
  },
  {
    id: "art-06",
    slug: "lima-kota-besar-perluas-koridor-pejalan-kaki-dan-jalur-bus-pengumpan",
    title: "Lima Kota Besar Perluas Koridor Pejalan Kaki Terhubung Halte Pengumpan Sepanjang 42 Kilometer",
    summary:
      "Semarang, Bandung, Medan, Makassar, dan Surabaya menargetkan pengurangan ketergantungan kendaraan pribadi pada jarak perjalanan di bawah tiga kilometer.",
    content: `Lima pemerintah kota besar meluncurkan program penataan bersama koridor pejalan kaki yang tersambung langsung ke halte angkutan pengumpan sepanjang total 42 kilometer pada tahun anggaran berjalan.

Desain trotoar baru memprioritaskan keteduhan tajuk pohon, permukaan rata ramah pengguna kursi roda, drainase resapan, serta penyeberangan sebidang berkecepatan rendah di sekitar stasiun dan pasar kota.

## Belajar dari rendahnya tingkat berjalan kaki

Survei mobilitas perkotaan menunjukkan sebagian besar warga masih menggunakan sepeda motor untuk perjalanan pendek kurang dari dua kilometer karena terputusnya trotoar dan minimnya penerangan.

Dengan menyambungkan kawasan permukiman padat ke simpul angkutan umum, pemerintah kota berharap jumlah penumpang angkutan pengumpan meningkat minimal 25 persen dalam 12 bulan ke depan.`,
    category: "Kota & Daerah",
    format: "STANDARD",
    status: "PUBLISHED",
    isLead: 0,
    isBreaking: 0,
    coverImage: "/api/media/placeholders/koridor-kota.jpg",
    coverCaption:
      "Penataan ruang pejalan kaki dan simpul transit bus perkotaan yang mulai difungsikan bagi warga.",
    coverCredit: "BRH Indonesia / Biro Daerah",
    tags: ["Tata Kota", "Pejalan Kaki", "Transportasi"],
    location: "Bandung",
    readMinutes: 3,
    views: 8120,
    publishedAt: "2026-12-05T12:40:00+07:00",
  },
  {
    id: "art-07",
    slug: "bank-sentral-asean-perluas-pembayaran-qr-lintas-negara-untuk-umkm",
    title: "Bank Sentral ASEAN Perluas Penyelesaian Pembayaran QR Lintas Negara bagi Eksportir Mikro",
    summary:
      "Skema kliring mata uang lokal memangkas biaya konversi transaksi lintas batas di tujuh negara kawasan mulai awal tahun depan.",
    content: `Lima bank sentral utama di Asia Tenggara resmi menandatangani perluasan interkoneksi sistem pembayaran QR lintas negara agar mencakup transaksi perdagangan ritel daring dan invoice bernilai kecil milik pelaku UMKM.

Melalui penyelesaian langsung dalam mata uang lokal (local currency settlement), pelaku usaha kecil tidak lagi terbebani dua kali kurs perantara saat menerima pembayaran dari pembeli di Singapura, Malaysia, Thailand, Filipina, maupun Vietnam.

Otoritas moneter menargetkan volume transaksi ritel lintas batas tumbuh dua kali lipat seiring kemudahan integrasi pada dompet digital dan aplikasi perbankan domestik.`,
    category: "Global",
    format: "BRIEF",
    status: "PUBLISHED",
    isLead: 0,
    isBreaking: 0,
    coverImage: "/api/media/placeholders/pelabuhan-ekspor.jpg",
    coverCaption: "Aktivitas perdagangan kawasan Asia Tenggara terus didorong efisiensi pembayaran digital.",
    coverCredit: "BRH Indonesia / Biro Ekonomi",
    tags: ["ASEAN", "Pembayaran Digital", "UMKM"],
    location: "Singapura",
    readMinutes: 2,
    views: 7490,
    publishedAt: "2026-12-05T11:30:00+07:00",
  },
  {
    id: "art-08",
    slug: "opini-mengapa-ruang-redaksi-tetap-butuh-verifikasi-lambat-di-era-ai",
    title: "Mengapa Ruang Redaksi Tetap Membutuhkan Verifikasi Lambat di Tengah Banjir Ringkasan AI",
    summary:
      "Kecepatan merangkum bukan pengganti kehadiran jurnalis di lapangan; kepercayaan pembaca dibangun dari disiplin memeriksa satu fakta sebelum terbit.",
    content: `Ketika ringkasan otomatis dapat menghasilkan lima paragraf berita dalam hitungan detik, nilai utama sebuah ruang redaksi tidak lagi terletak pada siapa yang paling cepat mengulang siaran pers.

Kecepatan tanpa konteks justru memperbesar risiko kesalahan berantai. Satu angka yang keliru kutip di satu kanal dapat direplikasi puluhan mesin perangkum dalam waktu kurang dari sepuluh menit.

## Disiplin meja redaksi

Di ruang redaksi modern, teknologi seharusnya mengambil alih pekerjaan administratif—mengindeks dokumen publik, transkripsi wawancara, dan penelusuran arsip—bukan menggantikan keputusan editorial.

> "Pembaca datang ke portal berita bukan untuk membaca kalimat yang paling banyak, melainkan informasi yang sudah disaring dan dipertanggungjawabkan."

Karena itu, pemisahan tegas antara draf reporter, meja pemeriksaan redaktur, dan catatan verifikasi sebelum terbit bukan birokrasi kuno. Itulah infrastruktur kepercayaan yang membuat jurnalisme tetap relevan.`,
    category: "Opini",
    format: "OPINION",
    status: "PUBLISHED",
    isLead: 0,
    isBreaking: 0,
    coverImage: "/api/media/placeholders/gedung-parlemen.jpg",
    coverCaption: "Kolom Redaksi BRH Indonesia.",
    coverCredit: "BRH Indonesia",
    tags: ["Jurnalisme", "Media", "Literasi Digital"],
    location: "Jakarta",
    readMinutes: 4,
    views: 6890,
    publishedAt: "2026-12-05T09:15:00+07:00",
  },
];

async function ensureColumns(client, tableName, columns) {
  const info = await client.execute(`PRAGMA table_info("${tableName}")`);
  const existing = new Set(info.rows.map((r) => String(r.name)));
  for (const [col, def] of columns) {
    if (!existing.has(col)) {
      await client.execute(`ALTER TABLE "${tableName}" ADD COLUMN "${col}" ${def}`);
      console.log(`+ Added column ${tableName}.${col}`);
    }
  }
}

async function main() {
  loadEnvLocal();

  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;

  if (!url || !authToken) {
    throw new Error("TURSO_DATABASE_URL dan TURSO_AUTH_TOKEN belum diatur di .env.local");
  }

  const client = createClient({ url, authToken });

  // 1. Ensure base tables exist
  await client.execute(`
    CREATE TABLE IF NOT EXISTS "EditorAccount" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "name" TEXT NOT NULL,
      "email" TEXT NOT NULL,
      "role" TEXT NOT NULL DEFAULT 'REPORTER',
      "desk" TEXT NOT NULL DEFAULT 'Nasional',
      "jobTitle" TEXT NOT NULL DEFAULT 'Reporter',
      "active" BOOLEAN NOT NULL DEFAULT true,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS "Article" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "slug" TEXT NOT NULL,
      "title" TEXT NOT NULL,
      "summary" TEXT NOT NULL,
      "content" TEXT NOT NULL,
      "category" TEXT NOT NULL,
      "format" TEXT NOT NULL DEFAULT 'STANDARD',
      "status" TEXT NOT NULL DEFAULT 'DRAFT',
      "isLead" BOOLEAN NOT NULL DEFAULT false,
      "isBreaking" BOOLEAN NOT NULL DEFAULT false,
      "coverImage" TEXT,
      "coverCaption" TEXT,
      "coverCredit" TEXT,
      "tagsJson" TEXT NOT NULL DEFAULT '[]',
      "location" TEXT NOT NULL DEFAULT 'Jakarta',
      "readMinutes" INTEGER NOT NULL DEFAULT 3,
      "views" INTEGER NOT NULL DEFAULT 0,
      "authorId" TEXT NOT NULL,
      "reviewedById" TEXT,
      "publishedAt" DATETIME,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "Article_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "EditorAccount" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
      CONSTRAINT "Article_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "EditorAccount" ("id") ON DELETE SET NULL ON UPDATE CASCADE
    )
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS "EditorialNote" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "articleId" TEXT NOT NULL,
      "authorId" TEXT NOT NULL,
      "message" TEXT NOT NULL,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "EditorialNote_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT "EditorialNote_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "EditorAccount" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    )
  `);

  // 2. Apply auth, profile, granular RBAC & modular block columns idempotently
  await ensureColumns(client, "EditorAccount", [
    ["username", "TEXT NOT NULL DEFAULT ''"],
    ["passwordHash", "TEXT NOT NULL DEFAULT ''"],
    ["phone", "TEXT"],
    ["avatarUrl", "TEXT"],
    ["bio", "TEXT"],
    ["mustChangePassword", "BOOLEAN NOT NULL DEFAULT false"],
    ["permissionsJson", "TEXT"],
    ["allowedCategoriesJson", "TEXT"],
    ["lastLoginAt", "DATETIME"],
  ]);

  await ensureColumns(client, "Article", [
    ["blocksJson", "TEXT NOT NULL DEFAULT '[]'"],
  ]);

  // 3. Create EditorSession & LoginRateLimit tables
  await client.execute(`
    CREATE TABLE IF NOT EXISTS "EditorSession" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "tokenHash" TEXT NOT NULL,
      "accountId" TEXT NOT NULL,
      "userAgent" TEXT,
      "ipAddress" TEXT,
      "expiresAt" DATETIME NOT NULL,
      "lastUsedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "EditorSession_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "EditorAccount" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    )
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS "LoginRateLimit" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "identifier" TEXT NOT NULL,
      "attempts" INTEGER NOT NULL DEFAULT 1,
      "expiresAt" DATETIME NOT NULL,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 4. Create indexes idempotently
  const indexes = [
    `CREATE UNIQUE INDEX IF NOT EXISTS "EditorAccount_email_key" ON "EditorAccount"("email")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "EditorAccount_username_key" ON "EditorAccount"("username")`,
    `CREATE INDEX IF NOT EXISTS "EditorAccount_role_active_idx" ON "EditorAccount"("role", "active")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "EditorSession_tokenHash_key" ON "EditorSession"("tokenHash")`,
    `CREATE INDEX IF NOT EXISTS "EditorSession_accountId_expiresAt_idx" ON "EditorSession"("accountId", "expiresAt")`,
    `CREATE INDEX IF NOT EXISTS "EditorSession_expiresAt_idx" ON "EditorSession"("expiresAt")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "LoginRateLimit_identifier_key" ON "LoginRateLimit"("identifier")`,
    `CREATE INDEX IF NOT EXISTS "LoginRateLimit_expiresAt_idx" ON "LoginRateLimit"("expiresAt")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "Article_slug_key" ON "Article"("slug")`,
    `CREATE INDEX IF NOT EXISTS "Article_status_publishedAt_idx" ON "Article"("status", "publishedAt")`,
    `CREATE INDEX IF NOT EXISTS "Article_category_status_idx" ON "Article"("category", "status")`,
    `CREATE INDEX IF NOT EXISTS "Article_authorId_updatedAt_idx" ON "Article"("authorId", "updatedAt")`,
    `CREATE INDEX IF NOT EXISTS "EditorialNote_articleId_createdAt_idx" ON "EditorialNote"("articleId", "createdAt")`,
  ];
  for (const sql of indexes) {
    await client.execute(sql);
  }
  console.log("✓ Turso schema & indexes synchronized.");

  // 5. Seed Master Admin if no SUPER_ADMIN exists
  const masterUsername = process.env.MASTER_ADMIN_USERNAME || "masteradmin";
  const masterEmail = process.env.MASTER_ADMIN_EMAIL || "master@brh.id";
  const masterPassword = process.env.MASTER_ADMIN_PASSWORD || "BrhMaster#2026!";

  const existingMaster = await client.execute({
    sql: `SELECT "id", "username", "email" FROM "EditorAccount" WHERE "role" = 'SUPER_ADMIN' OR "username" = ? OR "email" = ? LIMIT 1`,
    args: [masterUsername, masterEmail],
  });

  let masterId;
  const nowIso = new Date().toISOString();

  if (existingMaster.rows.length === 0) {
    masterId = "ed-master-admin";
    const passwordHash = await hashPassword(masterPassword);
    await client.execute({
      sql: `
        INSERT INTO "EditorAccount" (
          "id", "name", "username", "email", "passwordHash", "phone", "bio",
          "role", "desk", "jobTitle", "active", "mustChangePassword",
          "createdAt", "updatedAt"
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'SUPER_ADMIN', ?, ?, 1, 0, ?, ?)
      `,
      args: [
        masterId,
        "Master Admin BRH",
        masterUsername,
        masterEmail,
        passwordHash,
        "6281100000000",
        "Pengelola utama ruang redaksi dan sistem publikasi BRH Indonesia.",
        "Redaksi Utama",
        "Pemimpin Redaksi & Master Admin",
        nowIso,
        nowIso,
      ],
    });
    console.log(`✓ Created Master Admin account: username=${masterUsername}, email=${masterEmail}`);
  } else {
    masterId = String(existingMaster.rows[0].id);
    console.log(
      `✓ Master Admin already exists (id=${masterId}, username=${existingMaster.rows[0].username}, email=${existingMaster.rows[0].email})`,
    );
  }

  // 6. Seed initial rich modular articles if Article table is empty
  const artCountRes = await client.execute(`SELECT COUNT(*) AS c FROM "Article"`);
  const artCount = Number(artCountRes.rows[0].c);

  if (artCount === 0) {
    for (const art of SEED_ARTICLES) {
      const blocks = markdownToBlocks(art.content, art.id);
      await client.execute({
        sql: `
          INSERT INTO "Article" (
            "id", "slug", "title", "summary", "content", "blocksJson",
            "category", "format", "status", "isLead", "isBreaking",
            "coverImage", "coverCaption", "coverCredit", "tagsJson",
            "location", "readMinutes", "views", "authorId", "reviewedById",
            "publishedAt", "createdAt", "updatedAt"
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        args: [
          art.id,
          art.slug,
          art.title,
          art.summary,
          art.content,
          JSON.stringify(blocks),
          art.category,
          art.format,
          art.status,
          art.isLead,
          art.isBreaking,
          art.coverImage,
          art.coverCaption,
          art.coverCredit,
          JSON.stringify(art.tags),
          art.location,
          art.readMinutes,
          art.views,
          masterId,
          masterId,
          art.publishedAt,
          art.publishedAt,
          art.publishedAt,
        ],
      });
    }
    console.log(`✓ Seeded ${SEED_ARTICLES.length} modular articles into Turso.`);
  } else {
    console.log(`✓ Articles already present (${artCount} rows), skipping seed.`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
