import type {
  Article,
  BriefingPoint,
  EditorAccount,
  EditorialNote,
  MediaPreset,
} from "./news-types";

export const MEDIA_PRESETS: MediaPreset[] = [
  {
    id: "jakarta-transit",
    label: "Koridor MRT & Langit Jakarta",
    src: "/api/media/placeholders/jakarta-transit.jpg",
    caption: "Rangkaian kereta lintas raya terpadu melintas di koridor utama Jakarta pada jam berangkat kerja.",
    credit: "BRH Indonesia / Dok. Redaksi",
  },
  {
    id: "pelabuhan-ekspor",
    label: "Terminal Peti Kemas Pelabuhan",
    src: "/api/media/placeholders/pelabuhan-ekspor.jpg",
    caption: "Aktivitas bongkar muat peti kemas ekspor di pelabuhan utama menjelang malam.",
    credit: "BRH Indonesia / Biro Ekonomi",
  },
  {
    id: "pusat-data-ai",
    label: "Koridor Pusat Data Komputasi",
    src: "/api/media/placeholders/pusat-data-ai.jpg",
    caption: "Teknisi memeriksa rak server berkapasitas tinggi di fasilitas pusat data komersial.",
    credit: "BRH Indonesia / Desk Teknologi",
  },
  {
    id: "plts-terapung",
    label: "PLTS Terapung Waduk Jawa Barat",
    src: "/api/media/placeholders/plts-terapung.jpg",
    caption: "Hamparan panel surya terapung di perairan waduk sebagai bagian transisi bauran energi bersih.",
    credit: "BRH Indonesia / Liputan Khusus",
  },
  {
    id: "gedung-parlemen",
    label: "Gedung Lembaga Legislatif",
    src: "/api/media/placeholders/gedung-parlemen.jpg",
    caption: "Suasana halaman kompleks parlemen jelang rapat kerja pembahasan RUU anggaran daerah.",
    credit: "BRH Indonesia / Desk Nasional",
  },
  {
    id: "koridor-kota",
    label: "Halte & Plaza Pejalan Kaki Kota",
    src: "/api/media/placeholders/koridor-kota.jpg",
    caption: "Integrasi jalur pejalan kaki dan halte angkutan pengumpan di pusat kota metropolitan.",
    credit: "BRH Indonesia / Biro Daerah",
  },
];

export const SEED_ACCOUNTS: EditorAccount[] = [
  {
    id: "ed-nadia",
    name: "Nadia Kusuma",
    email: "nadia.kusuma@brh.id",
    role: "CHIEF_EDITOR",
    desk: "Redaksi Utama",
    jobTitle: "Pemimpin Redaksi",
    active: true,
    createdAt: "2026-01-12T08:00:00+07:00",
  },
  {
    id: "ed-bima",
    name: "Bima Pratama",
    email: "bima.pratama@brh.id",
    role: "MANAGING_EDITOR",
    desk: "Nasional & Investigasi",
    jobTitle: "Redaktur Pelaksana",
    active: true,
    createdAt: "2026-01-15T08:30:00+07:00",
  },
  {
    id: "ed-raka",
    name: "Raka Mahendra",
    email: "raka.mahendra@brh.id",
    role: "REPORTER",
    desk: "Ekonomi",
    jobTitle: "Reporter Ekonomi & Industri",
    active: true,
    createdAt: "2026-02-04T09:00:00+07:00",
  },
  {
    id: "ed-siti",
    name: "Siti Rahmawati",
    email: "siti.rahmawati@brh.id",
    role: "REPORTER",
    desk: "Teknologi",
    jobTitle: "Reporter Teknologi & Kebijakan Digital",
    active: true,
    createdAt: "2026-02-18T09:15:00+07:00",
  },
];

export const SEED_ARTICLES: Article[] = [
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
    isLead: true,
    isBreaking: true,
    coverImage: "/api/media/placeholders/jakarta-transit.jpg",
    coverCaption:
      "Rangkaian kereta perkotaan melintas di koridor layang Jakarta saat jam berangkat kerja, Selasa (2/12).",
    coverCredit: "BRH Indonesia / Dok. Redaksi",
    tags: ["Transportasi Publik", "Jabodetabek", "Kebijakan Publik"],
    location: "Jakarta",
    readMinutes: 4,
    views: 18420,
    authorId: "ed-bima",
    reviewedById: "ed-nadia",
    publishedAt: "2026-12-02T16:45:00+07:00",
    createdAt: "2026-12-02T13:20:00+07:00",
    updatedAt: "2026-12-02T16:45:00+07:00",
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
    isLead: false,
    isBreaking: false,
    coverImage: "/api/media/placeholders/pelabuhan-ekspor.jpg",
    coverCaption:
      "Deretan derek peti kemas beroperasi di terminal ekspor utama menjelang pergantian jadwal pelayaran.",
    coverCredit: "BRH Indonesia / Biro Ekonomi",
    tags: ["Ekspor", "Logistik", "Manufaktur"],
    location: "Surabaya",
    readMinutes: 3,
    views: 12650,
    authorId: "ed-raka",
    reviewedById: "ed-bima",
    publishedAt: "2026-12-02T16:10:00+07:00",
    createdAt: "2026-12-02T11:40:00+07:00",
    updatedAt: "2026-12-02T16:10:00+07:00",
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
    isLead: false,
    isBreaking: false,
    coverImage: "/api/media/placeholders/pusat-data-ai.jpg",
    coverCaption:
      "Teknisi infrastruktur memeriksa kinerja pendinginan rak server di salah satu pusat data komersial.",
    coverCredit: "BRH Indonesia / Desk Teknologi",
    tags: ["Pusat Data", "AI", "Infrastruktur Digital"],
    location: "Batam",
    readMinutes: 4,
    views: 14980,
    authorId: "ed-siti",
    reviewedById: "ed-nadia",
    publishedAt: "2026-12-02T15:30:00+07:00",
    createdAt: "2026-12-02T10:05:00+07:00",
    updatedAt: "2026-12-02T15:30:00+07:00",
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
    isLead: false,
    isBreaking: false,
    coverImage: "/api/media/placeholders/plts-terapung.jpg",
    coverCaption:
      "Susunan panel surya terapung di waduk Jawa Barat pada pagi berkabut, November 2026.",
    coverCredit: "BRH Indonesia / Liputan Khusus",
    tags: ["Energi Bersih", "PLTS", "Transmisi Listrik"],
    location: "Purwakarta",
    readMinutes: 7,
    views: 16210,
    authorId: "ed-nadia",
    reviewedById: "ed-bima",
    publishedAt: "2026-12-02T14:20:00+07:00",
    createdAt: "2026-11-30T09:00:00+07:00",
    updatedAt: "2026-12-02T14:20:00+07:00",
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
    isLead: false,
    isBreaking: false,
    coverImage: "/api/media/placeholders/gedung-parlemen.jpg",
    coverCaption:
      "Kompleks lembaga legislatif di Jakarta menjelang pengesahan kesepakatan keterbukaan data fiskal daerah.",
    coverCredit: "BRH Indonesia / Desk Nasional",
    tags: ["APBD", "Transparansi", "Parlemen"],
    location: "Jakarta",
    readMinutes: 3,
    views: 9340,
    authorId: "ed-bima",
    reviewedById: "ed-nadia",
    publishedAt: "2026-12-02T13:50:00+07:00",
    createdAt: "2026-12-02T09:15:00+07:00",
    updatedAt: "2026-12-02T13:50:00+07:00",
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
    isLead: false,
    isBreaking: false,
    coverImage: "/api/media/placeholders/koridor-kota.jpg",
    coverCaption:
      "Penataan ruang pejalan kaki dan simpul transit bus perkotaan yang mulai difungsikan bagi warga.",
    coverCredit: "BRH Indonesia / Biro Daerah",
    tags: ["Tata Kota", "Pejalan Kaki", "Transportasi"],
    location: "Bandung",
    readMinutes: 3,
    views: 8120,
    authorId: "ed-raka",
    reviewedById: "ed-bima",
    publishedAt: "2026-12-02T12:40:00+07:00",
    createdAt: "2026-12-02T08:40:00+07:00",
    updatedAt: "2026-12-02T12:40:00+07:00",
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
    isLead: false,
    isBreaking: false,
    coverImage: "/api/media/placeholders/pelabuhan-ekspor.jpg",
    coverCaption: "Aktivitas perdagangan kawasan Asia Tenggara terus didorong efisiensi pembayaran digital.",
    coverCredit: "BRH Indonesia / Biro Ekonomi",
    tags: ["ASEAN", "Pembayaran Digital", "UMKM"],
    location: "Singapura",
    readMinutes: 2,
    views: 7490,
    authorId: "ed-raka",
    reviewedById: "ed-nadia",
    publishedAt: "2026-12-02T11:30:00+07:00",
    createdAt: "2026-12-02T08:00:00+07:00",
    updatedAt: "2026-12-02T11:30:00+07:00",
  },
  {
    id: "art-08",
    slug: "kilas-bmkg-peringatkan-peningkatan-curah-hujan-pantai-utara-jawa",
    title: "BMKG Catat Peningkatan Curah Hujan Dasarian Pertama Desember di Pesisir Utara Jawa",
    summary:
      "Warga di wilayah bantaran sungai dan jalur logistik pantura diminta mewaspadai potensi genangan saat pasang maksimum sore hingga malam.",
    content: `Badan Meteorologi, Klimatologi, dan Geofisika (BMKG) merilis pembaruan prospek cuaca dasarian pertama Desember yang menunjukkan peningkatan pertumbuhan awan hujan di sepanjang pesisir utara Jawa dan sebagian Kalimantan Selatan.

Kombinasi angin monsun barat yang menguat dan fase pasang air laut maksimum berpotensi menimbulkan genangan rob di sejumlah titik rendah di Semarang, Pekalongan, dan pesisir utara Jakarta.

Pemerintah daerah telah diminta memastikan kesiapan pompa air pengendali banjir serta membersihkan saluran drainase primer sepanjang jalur distribusi logistik.`,
    category: "Kota & Daerah",
    format: "BRIEF",
    status: "PUBLISHED",
    isLead: false,
    isBreaking: false,
    coverImage: "/api/media/placeholders/koridor-kota.jpg",
    coverCaption: "Pemantauan drainase kota diperketat memasuki puncak musim hujan awal Desember.",
    coverCredit: "BRH Indonesia / Biro Daerah",
    tags: ["Cuaca", "BMKG", "Pantura"],
    location: "Semarang",
    readMinutes: 2,
    views: 11240,
    authorId: "ed-bima",
    reviewedById: "ed-nadia",
    publishedAt: "2026-12-02T10:55:00+07:00",
    createdAt: "2026-12-02T09:50:00+07:00",
    updatedAt: "2026-12-02T10:55:00+07:00",
  },
  {
    id: "art-09",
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
    isLead: false,
    isBreaking: false,
    coverImage: "/api/media/placeholders/gedung-parlemen.jpg",
    coverCaption: "Kolom Redaksi BRH Indonesia — Edisi Desember 2026.",
    coverCredit: "BRH Indonesia",
    tags: ["Jurnalisme", "Media", "Literasi Digital"],
    location: "Jakarta",
    readMinutes: 4,
    views: 6890,
    authorId: "ed-nadia",
    reviewedById: "ed-nadia",
    publishedAt: "2026-12-02T09:15:00+07:00",
    createdAt: "2026-12-01T19:00:00+07:00",
    updatedAt: "2026-12-02T09:15:00+07:00",
  },
  {
    id: "art-10",
    slug: "kilas-ihsg-dibuka-menguat-sektor-infrastruktur-dan-perbankan-memimpin",
    title: "Pasar Saham Domestik Menguat di Sesi Kedua, Saham Infrastruktur dan Perbankan Memimpin Penguatan",
    summary:
      "Aliran dana asing kembali mencatat beli bersih seiring rilis data inflasi inti yang stabil di kisaran target bank sentral.",
    content: `Indeks harga saham domestik bergerak di zona hijau sepanjang perdagangan sesi kedua hari ini, ditopang penguatan emiten perbankan berkapitalisasi besar serta saham infrastruktur logistik.

Pelaku pasar merespons positif rilis inflasi inti bulanan yang terjaga stabil sehingga memberi ruang kepastian suku bunga bagi pembiayaan sektor riil menjelang tutup tahun.`,
    category: "Ekonomi",
    format: "BRIEF",
    status: "PUBLISHED",
    isLead: false,
    isBreaking: false,
    coverImage: "/api/media/placeholders/pelabuhan-ekspor.jpg",
    coverCaption: "Kinerja sektor infrastruktur logistik turut menopang penguatan indeks pasar domestik.",
    coverCredit: "BRH Indonesia / Biro Ekonomi",
    tags: ["Pasar Modal", "Inflasi", "Perbankan"],
    location: "Jakarta",
    readMinutes: 2,
    views: 5830,
    authorId: "ed-raka",
    reviewedById: "ed-bima",
    publishedAt: "2026-12-02T15:05:00+07:00",
    createdAt: "2026-12-02T14:15:00+07:00",
    updatedAt: "2026-12-02T15:05:00+07:00",
  },
  {
    id: "art-11",
    slug: "aturan-baru-audit-keamanan-aplikasi-layanan-publik-siap-diterapkan",
    title: "Aturan Baru Audit Keamanan Aplikasi Layanan Publik Wajibkan Uji Penetrasi Berkala Tiap Enam Bulan",
    summary:
      "Instansi pusat dan daerah tidak lagi diperbolehkan meluncurkan layanan digital warga tanpa laporan pengujian kerentanan independen.",
    content: `Kementerian Komunikasi dan Digital bersama Badan Siber dan Sandi Negara menyiapkan regulasi turunan yang mewajibkan seluruh aplikasi layanan publik berbasis data kependudukan menjalani uji penetrasi independen setiap enam bulan.

Naskah rancangan tersebut juga mewajibkan pengelola sistem mempublikasikan ringkasan status pemulihan apabila terjadi gangguan layanan lebih dari empat jam.

## Standar minimum keamanan siber instansi

- Enkripsi penuh data sensitif warga baik saat transit maupun saat tersimpan di server.
- Pemisahan kredensial administrator menggunakan autentikasi multi-faktor perangkat keras.
- Pelaporan insiden awal paling lambat 24 jam sejak anomali terdeteksi.

Sejumlah pengamat keamanan siber menyambut baik kewajiban tersebut namun menekankan perlunya kejelasan anggaran audit bagi pemerintah daerah dengan sumber daya teknologi terbatas.`,
    category: "Teknologi",
    format: "STANDARD",
    status: "IN_REVIEW",
    isLead: false,
    isBreaking: false,
    coverImage: "/api/media/placeholders/pusat-data-ai.jpg",
    coverCaption: "Pengawasan sistem layanan digital pemerintah diperketat melalui uji keamanan berkala.",
    coverCredit: "BRH Indonesia / Desk Teknologi",
    tags: ["Keamanan Siber", "Layanan Publik", "Regulasi"],
    location: "Jakarta",
    readMinutes: 3,
    views: 0,
    authorId: "ed-siti",
    reviewedById: null,
    publishedAt: null,
    createdAt: "2026-12-02T14:50:00+07:00",
    updatedAt: "2026-12-02T16:30:00+07:00",
  },
  {
    id: "art-12",
    slug: "skema-pembiayaan-mikro-nelayan-pesisir-timur-mulai-disusun",
    title: "Skema Pembiayaan Mikro Berbasis Cold Storage untuk Nelayan Pesisir Timur Mulai Disusun",
    summary:
      "Kementerian Kelautan dan bank daerah menyiapkan kredit kolektif fasilitas rantai dingin guna menekan susut hasil tangkapan hingga separuhnya.",
    content: `Kementerian Kelautan dan Perikanan bersama konsorsium bank pembangunan daerah mulai merancang skema kredit mikro kolektif bagi koperasi nelayan di wilayah pesisir timur Indonesia untuk membangun fasilitas pendingin portabel di dermaga pendaratan ikan.

Selama ini, ketiadaan fasilitas rantai dingin memaksa nelayan menjual hasil tangkapan dengan harga jauh lebih rendah saat cuaca panas atau jadwal kapal angkut tertunda.

[Catatan reporter: Menunggu konfirmasi besaran plafon kredit per koperasi dari Direktur Pembiayaan sebelum diajukan ke meja redaktur.]`,
    category: "Ekonomi",
    format: "STANDARD",
    status: "DRAFT",
    isLead: false,
    isBreaking: false,
    coverImage: "/api/media/placeholders/pelabuhan-ekspor.jpg",
    coverCaption: "Fasilitas rantai dingin menjadi prioritas peningkatan nilai tambah hasil tangkapan pesisir.",
    coverCredit: "BRH Indonesia / Biro Ekonomi",
    tags: ["Kelautan", "Kredit Mikro", "Indonesia Timur"],
    location: "Makassar",
    readMinutes: 2,
    views: 0,
    authorId: "ed-raka",
    reviewedById: null,
    publishedAt: null,
    createdAt: "2026-12-02T15:40:00+07:00",
    updatedAt: "2026-12-02T16:20:00+07:00",
  },
];

export const SEED_NOTES: EditorialNote[] = [
  {
    id: "note-1",
    articleId: "art-11",
    authorId: "ed-siti",
    message: "Sudah dikonfirmasi ke juru bicara BSSN terkait tenggat pelaporan insiden 24 jam. Siap ditinjau untuk tayang sore ini.",
    createdAt: "2026-12-02T16:30:00+07:00",
  },
  {
    id: "note-2",
    articleId: "art-11",
    authorId: "ed-bima",
    message: "Judul dan isi sudah padat. Saya cek satu kutipan tambahan dari pengamat kebijakan publik sebelum saya setujui terbit.",
    createdAt: "2026-12-02T16:42:00+07:00",
  },
  {
    id: "note-3",
    articleId: "art-12",
    authorId: "ed-raka",
    message: "Draf awal dari wawancara lapangan Makassar. Masih menunggu dokumen plafon kredit dari BPD.",
    createdAt: "2026-12-02T16:20:00+07:00",
  },
];

export const SEED_BRIEFING: BriefingPoint[] = [
  {
    id: "br-1",
    time: "16:45",
    text: "Uji coba batas tarif harian MRT-LRT-KRL Jabodetabek dimulai di 84 stasiun terintegrasi.",
    articleSlug: "integrasi-tarif-tunggal-mrt-lrt-krl-jabodetabek-mulai-uji-coba-penuh",
  },
  {
    id: "br-2",
    time: "16:10",
    text: "Dwelling time tiga pelabuhan ekspor utama turun 19% pasca-integrasi manifest digital.",
    articleSlug: "waktu-bongkar-muat-pelabuhan-utama-turun-ekspor-manufaktur-rebound",
  },
  {
    id: "br-3",
    time: "15:30",
    text: "Kapasitas pusat data AI nasional menembus 1,2 GW dengan adopsi pendinginan cair.",
    articleSlug: "kapasitas-pusat-data-komputasi-ai-indonesia-tembus-1-2-gigawatt",
  },
  {
    id: "br-4",
    time: "13:50",
    text: "Pemda diwajibkan merilis data realisasi belanja pendidikan & kesehatan per triwulan.",
    articleSlug: "dpr-dan-pemerintah-sepakati-audit-terbuka-belanja-layanan-dasar-daerah",
  },
];
