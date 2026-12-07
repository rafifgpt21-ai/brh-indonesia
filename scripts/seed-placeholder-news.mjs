import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";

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

function escapeHtml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildBlocks(article, prefix) {
  const blocks = [];
  let idx = 0;

  if (article.callout && article.callout.length > 0) {
    idx += 1;
    const listHtml = article.callout.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
    blocks.push({
      id: `${prefix}-blk-${idx}`,
      type: "callout",
      title: "Poin Kunci",
      content: `<ul>${listHtml}</ul>`,
      tone: article.format === "DEEP_DIVE" ? "accent" : "info",
    });
  }

  idx += 1;
  blocks.push({
    id: `${prefix}-blk-${idx}`,
    type: "text",
    content: [
      `<p><strong>${escapeHtml(article.location.toUpperCase())} — </strong>${escapeHtml(article.paragraphs[0])}</p>`,
      `<p>${escapeHtml(article.paragraphs[1])}</p>`,
      `<h2>${escapeHtml(article.subheading)}</h2>`,
      `<p>${escapeHtml(article.paragraphs[2])}</p>`,
    ].join(""),
  });

  if (article.quote) {
    idx += 1;
    blocks.push({
      id: `${prefix}-blk-${idx}`,
      type: "quote",
      content: article.quote.text,
      title: article.quote.speaker,
      caption: article.quote.role,
    });
  }

  const bulletsHtml =
    article.bullets && article.bullets.length > 0
      ? `<ul>${article.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul>`
      : "";
  const closingHtml = article.paragraphs
    .slice(3)
    .map((p) => `<p>${escapeHtml(p)}</p>`)
    .join("");
  if (bulletsHtml || closingHtml) {
    idx += 1;
    blocks.push({
      id: `${prefix}-blk-${idx}`,
      type: "text",
      content: `${bulletsHtml}${closingHtml}`,
    });
  }

  return blocks;
}

function buildPlainContent(article) {
  const parts = [
    `${article.location.toUpperCase()} — ${article.paragraphs[0]}`,
    article.paragraphs[1],
    `## ${article.subheading}`,
    article.paragraphs[2],
  ];
  if (article.quote) {
    parts.push(`> "${article.quote.text}" — ${article.quote.speaker} (${article.quote.role})`);
  }
  if (article.bullets && article.bullets.length > 0) {
    parts.push(article.bullets.map((b) => `- ${b}`).join("\n"));
  }
  for (const p of article.paragraphs.slice(3)) {
    parts.push(p);
  }
  return parts.join("\n\n");
}

const IMAGES = {
  jakarta: {
    src: "/api/media/placeholders/jakarta-transit.jpg",
    caption: "Mobilitas warga dan infrastruktur layanan publik di koridor utama perkotaan.",
    credit: "BRH Indonesia / Dok. Redaksi",
  },
  pelabuhan: {
    src: "/api/media/placeholders/pelabuhan-ekspor.jpg",
    caption: "Aktivitas bongkar muat dan distribusi logistik di terminal utama nasional.",
    credit: "BRH Indonesia / Biro Ekonomi",
  },
  datacenter: {
    src: "/api/media/placeholders/pusat-data-ai.jpg",
    caption: "Ruang operasi infrastruktur komputasi dan jaringan digital berkapasitas tinggi.",
    credit: "BRH Indonesia / Desk Teknologi",
  },
  plts: {
    src: "/api/media/placeholders/plts-terapung.jpg",
    caption: "Hamparan infrastruktur energi surya terapung dalam proyek transisi energi.",
    credit: "BRH Indonesia / Liputan Khusus",
  },
  parlemen: {
    src: "/api/media/placeholders/gedung-parlemen.jpg",
    caption: "Kompleks gedung lembaga negara menjelang pembahasan agenda kebijakan publik.",
    credit: "BRH Indonesia / Desk Nasional",
  },
  koridor: {
    src: "/api/media/placeholders/koridor-kota.jpg",
    caption: "Penataan ruang publik, jalur pejalan kaki, dan simpul transportasi daerah.",
    credit: "BRH Indonesia / Biro Daerah",
  },
};

const TARGET_PER_CATEGORY = 10;

const PLACEHOLDER_CATALOG = {
  Nasional: [
    {
      slug: "kementerian-kesehatan-perluas-rekam-medis-elektronik-terintegrasi-puskesmas",
      title: "Kementerian Kesehatan Perluas Rekam Medis Elektronik Terintegrasi ke 4.200 Puskesmas",
      summary: "Sinkronisasi data pasien antarfaskes ditargetkan memangkas waktu tunggu rujukan sekaligus mencegah pengulangan pemeriksaan laboratorium.",
      location: "Jakarta",
      format: "STANDARD",
      image: IMAGES.parlemen,
      tags: ["Kesehatan", "Digitalisasi", "Layanan Publik"],
      readMinutes: 4,
      views: 11240,
      subheading: "Standar pertukaran data antarfasilitas",
      paragraphs: [
        "Kementerian Kesehatan mempercepat implementasi sistem rekam medis elektronik terintegrasi di 4.200 puskesmas dan rumah sakit daerah pada semester ini sebagai bagian dari pembenahan layanan rujukan berjenjang.",
        "Melalui standar pertukaran data nasional, riwayat diagnosis, alergi obat, dan hasil pemeriksaan penunjang pasien dapat diakses secara aman oleh tenaga medis di fasilitas rujukan atas persetujuan pasien.",
        "Pengujian lapangan di tiga provinsi menunjukkan waktu administrasi rujukan turun rata-rata 35 menit per pasien, terutama pada kasus penyakit kronis yang memerlukan pemantauan rutin.",
        "Pemerintah juga menyiapkan pendampingan teknis jaringan luring-daring bagi puskesmas di wilayah kepulauan agar pencatatan tetap berjalan saat koneksi internet terganggu.",
      ],
      quote: {
        text: "Pasien tidak seharusnya membawa tumpukan berkas fotokopi setiap kali berpindah fasilitas layanan kesehatan.",
        speaker: "dr. Ratna Wulandari",
        role: "Direktur Transformasi Layanan Primer",
      },
      bullets: [
        "Enkripsi end-to-end diterapkan pada seluruh pertukaran data rujukan.",
        "Pelatihan operator puskesmas ditargetkan tuntas sebelum akhir kuartal kedua.",
        "Audit keamanan data berkala dilakukan bersama lembaga siber nasional.",
      ],
    },
    {
      slug: "pemerintah-tetapkan-peta-jalan-modernisasi-logistik-pangan-lintas-pulau",
      title: "Pemerintah Tetapkan Peta Jalan Modernisasi Logistik Pangan Lintas Pulau 2027–2030",
      summary: "Penambahan kapal kontainer berpendingin dan gudang penyangga regional difokuskan meredam disparitas harga beras, cabai, dan protein hewani.",
      location: "Jakarta",
      format: "STANDARD",
      image: IMAGES.pelabuhan,
      tags: ["Pangan", "Logistik", "Kebijakan Publik"],
      readMinutes: 4,
      views: 9850,
      subheading: "Menekan susut panen di jalur distribusi",
      paragraphs: [
        "Pemerintah pusat merilis peta jalan modernisasi logistik pangan lintas pulau guna mempersempit selisih harga bahan pokok antara sentra produksi di Jawa dan Sulawesi dengan wilayah konsumen di kawasan timur.",
        "Program tersebut memadukan penambahan armada kapal berpendingin, revitalisasi gudang penyangga di 18 pelabuhan pengumpan, serta sistem pemantauan stok berbasis data panen daerah.",
        "Kajian lintas kementerian mencatat tingkat susut pascapanen komoditas hortikultura masih berada di kisaran 18 hingga 24 persen akibat rantai dingin yang belum merata.",
        "Dengan skema pembiayaan campuran antara BUMN logistik dan koperasi produsen, pemerintah menargetkan biaya angkut pangan antarpulau turun hingga 15 persen dalam tiga tahun.",
      ],
      quote: {
        text: "Stabilitas harga pangan bukan hanya soal volume produksi, melainkan seberapa cepat dan segar komoditas sampai ke pasar.",
        speaker: "Hendra Kusuma",
        role: "Deputi Bidang Distribusi Pangan Nasional",
      },
      bullets: [
        "18 pelabuhan pengumpan mendapat prioritas pembangunan ruang pendingin.",
        "Jadwal pelayaran tol laut diselaraskan dengan kalender panen raya.",
        "Data stok gudang regional dibuka mingguan bagi pemerintah daerah.",
      ],
    },
    {
      slug: "kemendikbudristek-evaluasi-skema-beasiswa-vokasi-industri-manufaktur",
      title: "Skema Beasiswa Vokasi Terapan Diperluas untuk 25.000 Mahasiswa Teknik dan Energi",
      summary: "Kurikulum magang berbayar selama dua semester menjadi syarat utama kerja sama antara politeknik negeri dan perusahaan manufaktur.",
      location: "Jakarta",
      format: "STANDARD",
      image: IMAGES.jakarta,
      tags: ["Pendidikan", "Vokasi", "Tenaga Kerja"],
      readMinutes: 3,
      views: 8430,
      subheading: "Penyelarasan kompetensi bengkel dan pabrik",
      paragraphs: [
        "Pemerintah memperluas kuota beasiswa pendidikan vokasi terapan bagi 25.000 mahasiswa politeknik di bidang teknik manufaktur, otomasi industri, dan pemeliharaan pembangkit energi bersih.",
        "Berbeda dari skema sebelumnya, penerima beasiswa diwajibkan menjalani magang terstruktur selama dua semester penuh di fasilitas produksi mitra dengan sertifikasi kompetensi yang diakui asosiasi industri.",
        "Data penelusuran lulusan menunjukkan tingkat serapan kerja lulusan vokasi dengan program magang panjang mencapai 86 persen dalam enam bulan pertama setelah kelulusan.",
        "Sejumlah kawasan industri di Jawa Barat, Jawa Tengah, dan Batam telah menandatangani komitmen penyerapan lulusan sekaligus pembaruan peralatan praktik di kampus mitra.",
      ],
      quote: {
        text: "Kesenjangan terbesar selama ini adalah peralatan praktik kampus yang tertinggal dua generasi dari lini produksi pabrik.",
        speaker: "Prof. Bambang Sutrisno",
        role: "Ketua Forum Direktur Politeknik Negeri",
      },
      bullets: [
        "Prioritas diberikan pada program studi otomasi, mekatronika, dan energi terbarukan.",
        "Instruktur industri mengajar minimal 30 persen jam praktik laboratorium.",
      ],
    },
    {
      slug: "bmkg-pasang-40-stasiun-peringatan-dini-cuaca-ekstrem-di-jalur-pelayaran",
      title: "BMKG Pasang 40 Stasiun Peringatan Dini Cuaca Ekstrem di Jalur Pelayaran Utama",
      summary: "Sensor radar gelombang dan angin waktu nyata membantu nakhoda serta otoritas pelabuhan mengambil keputusan penundaan berlayar lebih presisi.",
      location: "Jakarta",
      format: "BRIEF",
      image: IMAGES.pelabuhan,
      tags: ["BMKG", "Cuaca Ekstrem", "Keselamatan Laut"],
      readMinutes: 2,
      views: 7620,
      subheading: "Pemutakhiran data gelombang setiap sepuluh menit",
      paragraphs: [
        "Badan Meteorologi, Klimatologi, dan Geofisika merampungkan pemasangan 40 stasiun pemantau cuaca maritim otomatis di sepanjang lintasan pelayaran padat Selat Sunda, Laut Jawa, hingga Selat Makassar.",
        "Perangkat tersebut mengirimkan data kecepatan angin, tinggi gelombang signifikan, dan tekanan udara setiap sepuluh menit langsung ke pusat kendali syahbandar dan aplikasi nelayan.",
        "Pembaruan sistem peringatan dini ini diharapkan mengurangi risiko kecelakaan kapal penyeberangan serta membantu nelayan kecil merencanakan jadwal melaut secara lebih aman.",
        "BMKG menargetkan integrasi penuh data maritim dengan sistem navigasi pelabuhan penyeberangan selesai sebelum puncak musim angin barat.",
      ],
      bullets: [
        "Peringatan otomatis dikirim melalui radio maritim dan pesan singkat berbasis lokasi.",
        "Jangkauan radar mencakup radius hingga 120 kilometer dari titik stasiun.",
      ],
    },
    {
      slug: "kpu-dan-bawaslu-susun-standar-audit-logistik-pemilu-berbasis-kode-unik",
      title: "Penyelenggara Pemilu Susun Standar Pelacakan Logistik Berbasis Kode Unik Terbuka",
      summary: "Setiap kotak dan formulir rekapitulasi akan dilengkapi penanda pelacakan digital untuk memudahkan pengawasan publik di tingkat kecamatan.",
      location: "Jakarta",
      format: "STANDARD",
      image: IMAGES.parlemen,
      tags: ["Pemilu", "Tata Kelola", "Transparansi"],
      readMinutes: 3,
      views: 6940,
      subheading: "Meminimalkan selisih distribusi di daerah terpencil",
      paragraphs: [
        "Penyelenggara pemilu bersama akademisi tata kelola menyusun standar baru pelacakan distribusi logistik berbasis kode unik yang dapat dipantau secara berjenjang dari gudang kabupaten hingga tempat pemungutan suara.",
        "Langkah ini diambil sebagai tindak lanjut evaluasi distribusi sebelumnya yang masih menyisakan kendala kekurangan surat suara dan keterlambatan pengiriman di wilayah pegunungan serta kepulauan.",
        "Dengan pemindaian pada setiap titik serah terima, pengawas dan pemantau independen dapat memverifikasi jumlah, kondisi segel, serta waktu kedatangan logistik secara lebih transparan.",
        "Uji coba sistem pelacakan dijadwalkan berlangsung di enam daerah dengan tingkat kesulitan geografis tinggi pada kuartal ketiga tahun ini.",
      ],
      quote: {
        text: "Pengawasan logistik yang rapi sejak gudang adalah fondasi utama untuk mencegah sengketa di hari pemungutan suara.",
        speaker: "Nadia Permata",
        role: "Peneliti Tata Kelola Kepemiluan",
      },
    },
    {
      slug: "kementerian-pu-percepat-rehabilitasi-jaringan-irigasi-tersier-di-12-lumbung-padi",
      title: "Rehabilitasi Jaringan Irigasi Tersier Dipercepat di 12 Kabupaten Lumbung Padi",
      summary: "Perbaikan saluran sepanjang 1.400 kilometer menargetkan peningkatan indeks pertanaman dari dua menjadi tiga kali panen per tahun.",
      location: "Karawang",
      format: "STANDARD",
      image: IMAGES.koridor,
      tags: ["Infrastruktur", "Pertanian", "Irigasi"],
      readMinutes: 3,
      views: 7210,
      subheading: "Mengurangi kebocoran air di tingkat petak sawah",
      paragraphs: [
        "Kementerian Pekerjaan Umum mempercepat program rehabilitasi jaringan irigasi tersier di 12 kabupaten sentra produksi beras di Jawa, Sumatera Selatan, dan Sulawesi Selatan.",
        "Total saluran sepanjang 1.400 kilometer yang mengalami sedimentasi dan kebocoran ditargetkan rampung diperbaiki sebelum memasuki musim tanam kedua.",
        "Selain pengerjaan fisik lining saluran, pemerintah melibatkan perkumpulan petani pemakai air untuk mengoperasikan pintu bagi air berbasis sensor ketinggian muka air.",
        "Langkah tersebut diproyeksikan menambah pasokan gabah kering giling nasional sedikitnya 420 ribu ton per tahun dari lahan baku sawah yang sudah ada.",
      ],
      bullets: [
        "Pengerjaan menggunakan skema padat karya melibatkan kelompok tani setempat.",
        "Sensor debit air dipasang pada 180 titik pintu bagi utama.",
      ],
    },
    {
      slug: "reformasi-layanan-paspor-elektronik-perluas-kuota-pengajuan-akhir-pekan",
      title: "Layanan Paspor Elektronik Perluas Kuota Pengajuan Akhir Pekan di 34 Kantor Imigrasi",
      summary: "Penambahan loket layanan Sabtu-Minggu dan antrean dinamis ditujukan mengurai kepadatan pemohon pekerja dan pelajar.",
      location: "Jakarta",
      format: "BRIEF",
      image: IMAGES.jakarta,
      tags: ["Imigrasi", "Layanan Publik", "Reformasi Birokrasi"],
      readMinutes: 2,
      views: 6410,
      subheading: "Waktu penerbitan dipangkas menjadi tiga hari kerja",
      paragraphs: [
        "Direktorat Jenderal Imigrasi memperluas layanan pengajuan paspor elektronik pada akhir pekan di 34 kantor imigrasi kelas utama dan mal pelayanan publik di seluruh Indonesia.",
        "Kebijakan tersebut merespons lonjakan permintaan paspor elektronik sebesar 38 persen sepanjang tahun terakhir seiring kemudahan bebas visa dan fasilitas gerbang otomatis di bandara internasional.",
        "Sistem antrean aplikasi juga diperbarui dengan fitur pengisian slot pembatalan otomatis sehingga kuota yang batal dapat langsung dimanfaatkan pemohon lain.",
        "Untuk pemohon lansia, penyandang disabilitas, dan balita, jalur prioritas tanpa antrean daring tetap dibuka setiap hari operasional.",
      ],
    },
    {
      slug: "bnpb-tingkatkan-kapasitas-gudang-logistik-kebencanaan-di-enam-koridor-rawan",
      title: "BNPB Tingkatkan Kapasitas Gudang Logistik Kebencanaan di Enam Koridor Rawan Gempa",
      summary: "Penempatan awal tenda pengungsi, penjernih air portabel, dan genset surya mempercepat respons darurat 24 jam pertama.",
      location: "Padang",
      format: "STANDARD",
      image: IMAGES.koridor,
      tags: ["Kebencanaan", "BNPB", "Mitigasi"],
      readMinutes: 3,
      views: 5980,
      subheading: "Standar respons cepat 6 jam pascabencana",
      paragraphs: [
        "Badan Nasional Penanggulangan Bencana menambah kapasitas penyimpanan dan pembaruan stok peralatan darurat di enam gudang logistik regional yang berada di koridor rawan gempa dan banjir bandang.",
        "Pengadaan kali ini memprioritaskan unit penjernih air minum bergerak, pembangkit listrik tenaga surya lipat, serta perangkat komunikasi satelit cadangan untuk menjangkau wilayah yang terputus akses daratnya.",
        "Simulasi distribusi lintas instansi menunjukkan penempatan awal logistik di tingkat regional mampu memangkas waktu tiba bantuan gelombang pertama dari 18 jam menjadi kurang dari 6 jam.",
        "BNPB juga menyelaraskan daftar inventaris gudang bersama pemerintah provinsi agar rotasi bahan pangan darurat tidak melewati masa kedaluwarsa.",
      ],
      quote: {
        text: "Ketersediaan air bersih dan komunikasi dalam enam jam pertama selalu menjadi penentu keselamatan penyintas.",
        speaker: "Brigjen (Purn) Agus Prabowo",
        role: "Deputi Logistik dan Peralatan Kebencanaan",
      },
    },
    {
      slug: "kementerian-lh-terapkan-pelaporan-emisi-industri-secara-kontinu-di-jawa-sumatera",
      title: "Pelaporan Emisi Cerobong Industri Secara Kontinu Diwajibkan di Koridor Jawa–Sumatera",
      summary: "Lebih dari 320 fasilitas manufaktur dan pembangkit wajib menautkan sensor kualitas udara ke dasbor pemantauan publik.",
      location: "Cilegon",
      format: "STANDARD",
      image: IMAGES.plts,
      tags: ["Lingkungan", "Kualitas Udara", "Regulasi"],
      readMinutes: 4,
      views: 8150,
      subheading: "Sanksi administratif otomatis bagi pelanggaran ambang batas",
      paragraphs: [
        "Kementerian Lingkungan Hidup resmi memberlakukan kewajiban pemantauan emisi cerobong secara kontinu (CEMS) bagi lebih dari 320 fasilitas industri semen, peleburan logam, petrokimia, dan pembangkit batu bara di koridor Jawa–Sumatera.",
        "Data partikulat halus dan sulfur dioksida yang terekam sensor akan terkirim otomatis setiap jam ke pusat pemantauan nasional dan ringkasannya ditampilkan pada portal publik.",
        "Fasilitas yang melampaui ambang batas baku mutu selama lebih dari 48 jam berturut-turut akan menerima peringatan otomatis serta kewajiban audit pengendalian pencemaran udara.",
        "Kalangan pemerhati kesehatan masyarakat menyambut langkah transparansi tersebut sembari menekankan perlunya kalibrasi independen terhadap sensor yang dipasang perusahaan.",
      ],
    },
    {
      slug: "perpustakaan-nasional-digitalisasi-120-ribu-naskah-arsip-sejarah-daerah",
      title: "Perpustakaan Nasional Rampungkan Digitalisasi 120 Ribu Naskah Arsip Sejarah Daerah",
      summary: "Koleksi surat kabar abad ke-19 dan manuskrip lokal kini dapat diakses terbuka oleh peneliti dan pelajar secara gratis.",
      location: "Jakarta",
      format: "BRIEF",
      image: IMAGES.parlemen,
      tags: ["Kebudayaan", "Arsip Digital", "Literasi"],
      readMinutes: 2,
      views: 5340,
      subheading: "Pemindaian resolusi tinggi bersama 28 daerah",
      paragraphs: [
        "Perpustakaan Nasional bersama 28 dinas perpustakaan daerah merampungkan tahap ketiga digitalisasi 120 ribu halaman manuskrip, peta lama, dan surat kabar daerah terbitan abad ke-19 hingga pertengahan abad ke-20.",
        "Seluruh berkas telah dilengkapi indeks teks yang dapat dicari sehingga memudahkan mahasiswa, jurnalis, dan sejarawan menelusuri dinamika sosial ekonomi daerah di masa lampau.",
        "Selain pelestarian fisik dari kerusakan kelembapan tropis, program ini juga melatih pustakawan daerah untuk melakukan konservasi kertas secara mandiri.",
        "Akses penuh portal arsip terbuka tidak dipungut biaya dan mendukung pengunduhan metadata untuk kebutuhan sitasi akademik.",
      ],
    },
  ],

  Ekonomi: [
    {
      slug: "bank-indonesia-pertahankan-suku-bunga-acuan-fokus-jaga-stabilitas-rupiah",
      title: "Bank Indonesia Pertahankan Suku Bunga Acuan, Likuiditas Kredit UMKM Diperlonggar",
      summary: "Insentif giro wajib minimum diperluas bagi bank yang menyalurkan pembiayaan ke sektor padat karya dan pangan lokal.",
      location: "Jakarta",
      format: "STANDARD",
      image: IMAGES.jakarta,
      tags: ["Bank Indonesia", "Moneter", "UMKM"],
      readMinutes: 4,
      views: 13420,
      subheading: "Dorong penyaluran kredit produktif kuartal berjalan",
      paragraphs: [
        "Rapat Dewan Gubernur Bank Indonesia memutuskan mempertahankan suku bunga acuan guna menjaga stabilitas nilai tukar rupiah dan memastikan inflasi tetap berada dalam kisaran sasaran tahunan.",
        "Bersamaan dengan keputusan tersebut, bank sentral memperluas kebijakan insentif likuiditas makroprudensial bagi perbankan yang meningkatkan porsi penyaluran kredit ke sektor UMKM, pertanian pangan, serta industri padat karya.",
        "Ekonom menilai kombinasi suku bunga stabil dan pelonggaran likuiditas selektif memberi ruang bagi perbankan menurunkan biaya dana kredit produktif tanpa memicu tekanan inflasi.",
        "Pertumbuhan kredit perbankan nasional hingga akhir bulan lalu tercatat berada di kisaran 10,8 persen secara tahunan dengan rasio kredit bermasalah tetap terkendali di bawah 2,4 persen.",
      ],
      quote: {
        text: "Stabilitas nilai tukar adalah jangkar utama kepercayaan dunia usaha dalam menyusun rencana belanja modal tahun depan.",
        speaker: "Dr. Ardiansyah Putra",
        role: "Kepala Ekonom Riset Makro Nusantara",
      },
      bullets: [
        "Insentif likuiditas tambahan berlaku mulai awal bulan depan.",
        "Sektor hilirisasi pangan dan logistik masuk daftar prioritas pembiayaan.",
      ],
    },
    {
      slug: "investasi-hilirisasi-baterai-kendaraan-listrik-serap-14-ribu-tenaga-kerja",
      title: "Ekspansi Pabrik Sel Baterai dan Katoda di Jawa–Maluku Serap 14 Ribu Tenaga Kerja Baru",
      summary: "Peningkatan nilai tambah nikel mulai bergeser dari produk antara menuju komponen sel baterai siap ekspor.",
      location: "Karawang",
      format: "STANDARD",
      image: IMAGES.pelabuhan,
      tags: ["Hilirisasi", "Kendaraan Listrik", "Investasi"],
      readMinutes: 4,
      views: 11890,
      subheading: "Penguatan rantai pasok komponen domestik",
      paragraphs: [
        "Realisasi investasi pabrik katoda dan sel baterai kendaraan listrik di koridor industri Karawang, Batang, dan Halmahera mencatat penyerapan lebih dari 14 ribu tenaga kerja baru sepanjang tahun ini.",
        "Peralihan dari ekspor bahan baku mentah menuju sel baterai dan paket modul mulai meningkatkan kontribusi manufaktur berteknologi menengah-tinggi terhadap neraca perdagangan nonmigas.",
        "Asosiasi industri otomotif mencatat tingkat komponen dalam negeri untuk kendaraan listrik rakitan lokal telah melampaui 45 persen pada kuartal keempat.",
        "Meski demikian, pelaku industri menyoroti perlunya percepatan pasokan listrik rendah karbon di kawasan industri agar produk baterai nasional memenuhi standar jejak karbon pasar Eropa.",
      ],
      bullets: [
        "Kapasitas produksi sel baterai nasional diproyeksikan naik dua kali lipat pada 2028.",
        "Program pelatihan teknisi elektro digelar bersama politeknik lokal.",
      ],
    },
    {
      slug: "inflasi-pangan-bergejolak-melandai-seiring-masuknya-panen-hortikultura",
      title: "Inflasi Pangan Bergejolak Melandai ke 2,9 Persen Seiring Panen Raya Hortikultura",
      summary: "Pasokan bawang merah, cabai rawit, dan beras medium dari Jawa Tengah serta NTB meredam tekanan harga ritel perkotaan.",
      location: "Semarang",
      format: "BRIEF",
      image: IMAGES.koridor,
      tags: ["Inflasi", "Harga Pangan", "BPS"],
      readMinutes: 2,
      views: 8760,
      subheading: "Daya beli rumah tangga menengah kembali terjaga",
      paragraphs: [
        "Laju inflasi kelompok bahan pangan bergejolak tercatat melandai ke level 2,9 persen secara tahunan menyusul masuknya masa panen raya hortikultura di sejumlah sentra produksi utama.",
        "Penurunan harga paling tajam terjadi pada komoditas bawang merah, cabai merah keriting, dan telur ayam ras di pasar tradisional wilayah Jawa dan Bali.",
        "Analis ritel memperkirakan terkendalinya harga pangan pokok akan membantu menjaga daya beli rumah tangga kelas menengah menjelang periode libur panjang akhir tahun.",
        "Tim pengendali inflasi daerah tetap mewaspadai potensi gangguan distribusi akibat curah hujan tinggi di jalur lintas Sumatera dan Kalimantan.",
      ],
    },
    {
      slug: "pasar-obligasi-hijau-korporasi-indonesia-tumbuh-34-persen-tahun-ini",
      title: "Penerbitan Obligasi Hijau Korporasi Indonesia Tumbuh 34 Persen, Diminati Investor Domestik",
      summary: "Dana hasil penerbitan paling banyak dialokasikan untuk proyek efisiensi energi pabrik, pengelolaan air, dan transportasi rendah emisi.",
      location: "Jakarta",
      format: "STANDARD",
      image: IMAGES.plts,
      tags: ["Keuangan Hijau", "Pasar Modal", "Obligasi"],
      readMinutes: 3,
      views: 7450,
      subheading: "Diversifikasi sumber pendanaan transisi energi",
      paragraphs: [
        "Total penerbitan surat utang berwawasan lingkungan atau green bond oleh korporasi dan perbankan Indonesia tumbuh 34 persen sepanjang tahun ini, didorong meningkatnya minat dana pensiun dan manajer investasi domestik.",
        "Mayoritas dana yang dihimpun mengalir ke pembiayaan pembangkit surya atap industri, peremajaan armada bus listrik perkotaan, serta fasilitas daur ulang air limbah manufaktur.",
        "Otoritas pasar modal mencatat tingkat kelebihan permintaan (oversubscription) rata-rata mencapai 2,3 kali pada penawaran obligasi hijau berperingkat investasi.",
        "Penyederhanaan taksonomi keuangan berkelanjutan disebut menjadi faktor kunci yang memudahkan emiten menengah mengakses pembiayaan hijau dengan kupon lebih kompetitif.",
      ],
      quote: {
        text: "Investor institusi kini melihat proyek transisi energi bukan sekadar kepatuhan ESG, melainkan aset dengan arus kas jangka panjang yang stabil.",
        speaker: "Siti Rahmawati",
        role: "Direktur Pengelolaan Aset Berkelanjutan",
      },
    },
    {
      slug: "ekspor-kopi-spesialti-dan-kakao-olahan-naik-17-persen-ke-pasar-asia-timur",
      title: "Ekspor Kopi Spesialti dan Kakao Olahan Naik 17 Persen ke Jepang dan Korea Selatan",
      summary: "Sertifikasi ketertelusuran kebun dan kemitraan langsung dengan koperasi petani mendongkrak harga jual ekspor.",
      location: "Makassar",
      format: "STANDARD",
      image: IMAGES.pelabuhan,
      tags: ["Ekspor", "Agribisnis", "Kopi"],
      readMinutes: 3,
      views: 6820,
      subheading: "Nilai tambah pengolahan pascapanen di daerah",
      paragraphs: [
        "Nilai ekspor kopi spesialti dan produk kakao olahan asal Indonesia ke pasar Jepang, Korea Selatan, dan Taiwan meningkat 17 persen dalam tiga kuartal terakhir.",
        "Kenaikan tersebut ditopang pergeseran pengiriman dari biji mentah menjadi bubuk kakao, lemak kakao, serta biji kopi sangrai dengan sertifikasi asal geografis dari Gayo, Toraja, Flores, dan Kintamani.",
        "Koperasi eksportir melaporkan bahwa penerapan catatan ketertelusuran digital (traceability) membuat pembeli luar negeri bersedia membayar premi harga 12 hingga 18 persen lebih tinggi.",
        "Kementerian Perdagangan tengah memperluas fasilitas uji mutu laboratorium di pelabuhan Makassar dan Belawan agar eksportir skala menengah tidak perlu mengirim sampel ke Jakarta.",
      ],
    },
    {
      slug: "industri-tekstil-mulai-pulih-lewat-peremajaan-mesin-hemat-energi",
      title: "Industri Tekstil Mulai Pulih Lewat Skema Pembiayaan Peremajaan Mesin Hemat Energi",
      summary: "Penggantian mesin tenun berusia di atas 15 tahun memangkas konsumsi listrik pabrik hingga 22 persen dan mempercepat pesanan ekspor.",
      location: "Bandung",
      format: "STANDARD",
      image: IMAGES.koridor,
      tags: ["Manufaktur", "Tekstil", "Industri"],
      readMinutes: 4,
      views: 7930,
      subheading: "Persaingan ketat menghadapi produk impor murah",
      paragraphs: [
        "Sejumlah pabrik tekstil dan produk tekstil di Jawa Barat serta Jawa Tengah mulai mencatatkan kenaikan utilisasi kapasitas ke level 74 persen setelah memanfaatkan skema pembiayaan peremajaan mesin hemat energi.",
        "Penggantian mesin pemintalan dan pencelupan generasi lama mampu menekan konsumsi listrik hingga 22 persen sekaligus menurunkan tingkat cacat kain pada pesanan garmen ekspor.",
        "Pelaku asosiasi mengakui tekanan produk impor berharga murah masih menjadi tantangan berat di pasar domestik, sehingga pengawasan kepabeanan dan standar SNI tetap dibutuhkan.",
        "Fokus ekspor tahun depan diarahkan pada kain teknis ramah lingkungan dan serat daur ulang yang permintaannya tumbuh stabil di pasar Amerika Utara dan Jepang.",
      ],
      bullets: [
        "Subsidi bunga kredit peremajaan mesin menyasar 85 perusahaan skala menengah.",
        "Utilisasi pabrik garmen berorientasi ekspor meningkat 6 poin persentase.",
      ],
    },
    {
      slug: "transaksi-qris-umkm-tembus-rekor-baru-di-pasar-tradisional-dan-kuliner",
      title: "Transaksi QRIS Pelaku UMKM Tumbuh 41 Persen, Adopsi Pasar Tradisional Makin Merata",
      summary: "Pencatatan arus kas digital mempermudah pedagang mikro mengakses kredit modal kerja tanpa agunan tambahan.",
      location: "Yogyakarta",
      format: "BRIEF",
      image: IMAGES.jakarta,
      tags: ["QRIS", "UMKM", "Ekonomi Digital"],
      readMinutes: 2,
      views: 9120,
      subheading: "Riwayat transaksi jadi basis skor kredit mikro",
      paragraphs: [
        "Volume transaksi pembayaran digital berbasis QRIS pada segmen usaha mikro dan kecil melonjak 41 persen sepanjang tahun berjalan, dengan pertumbuhan tercepat datang dari pedagang pasar tradisional dan kuliner di kota lapis kedua.",
        "Selain mempercepat proses pembayaran tanpa kendala uang kembalian, riwayat mutasi QRIS kini dimanfaatkan bank daerah untuk menilai kelayakan kredit modal kerja secara lebih objektif.",
        "Sejumlah pengelola pasar rakyat mencatat lebih dari 70 persen kios aktif telah menyediakan kanal pembayaran nontunai secara permanen.",
        "Asosiasi sistem pembayaran terus menggencarkan edukasi keamanan QR statis untuk mencegah modus penipuan tempel kode palsu di lapangan.",
      ],
    },
    {
      slug: "sektor-pariwisata-berkualitas-dorong-lama-tinggal-wisman-di-destinasi-superprioritas",
      title: "Lama Tinggal Wisatawan Mancanegara Naik ke 8,4 Hari, Belanja Ekonomi Lokal Menguat",
      summary: "Paket wisata budaya, bahari, dan ekowisata di Labuan Bajo, Danau Toba, dan Mandalika mulai menopang devisa jasa.",
      location: "Denpasar",
      format: "STANDARD",
      image: IMAGES.koridor,
      tags: ["Pariwisata", "Devisa", "Ekonomi Daerah"],
      readMinutes: 3,
      views: 6540,
      subheading: "Konektivitas penerbangan langsung jadi kunci",
      paragraphs: [
        "Rata-rata lama tinggal wisatawan mancanegara di Indonesia meningkat menjadi 8,4 hari pada kuartal keempat dengan rata-rata pengeluaran menembus USD 1.480 per kunjungan.",
        "Pertumbuhan tertinggi tercatat pada segmen wisata minat khusus seperti penyelaman berkelanjutan, jelajah kuliner daerah, serta ekowisata berbasis desa wisata di luar Bali.",
        "Pelaku perhotelan menilai pembukaan rute penerbangan langsung tambahan dari Australia, Singapura, dan Korea Selatan sangat membantu distribusi wisatawan ke destinasi superprioritas.",
        "Pemerintah daerah didorong menjaga kualitas pengelolaan sampah dan transparansi tarif transportasi lokal agar kepuasan wisatawan tetap tinggi.",
      ],
    },
    {
      slug: "penerimaan-pajak-digital-pmse-tumbuh-stabil-kontribusi-ekonomi-daring-menguat",
      title: "Penerimaan Pajak Ekonomi Digital Tumbuh 19 Persen, Basis Pemungut Kian Luas",
      summary: "Kontribusi PPN perdagangan melalui sistem elektronik dan pajak aset digital menopang penerimaan negara di sektor jasa.",
      location: "Jakarta",
      format: "BRIEF",
      image: IMAGES.datacenter,
      tags: ["Pajak", "Fiskal", "Ekonomi Digital"],
      readMinutes: 2,
      views: 6180,
      subheading: "Kesetaraan perlakuan usaha daring dan luring",
      paragraphs: [
        "Penerimaan pajak dari sektor ekonomi digital—mencakup PPN perdagangan melalui sistem elektronik (PMSE), layanan komputasi awan, dan transaksi teknologi finansial—tumbuh 19 persen dibandingkan periode yang sama tahun lalu.",
        "Kementerian Keuangan menyatakan perluasan penunjukan pemungut pajak lintas negara bertujuan menciptakan kesetaraan iklim usaha antara penyedia layanan digital global dan pelaku usaha dalam negeri.",
        "Integrasi sistem administrasi perpajakan inti (core tax) yang mulai berjalan bertahap juga diharapkan menekan biaya kepatuhan bagi perusahaan rintisan dan UMKM digital.",
        "Pengamat fiskal menilai transparansi pelaporan platform menjadi kunci untuk memperluas basis pajak tanpa perlu menaikkan tarif baru.",
      ],
    },
    {
      slug: "koperasi-nelayan-dan-budidaya-rumput-laut-terima-akses-pembiayaan-ekspor",
      title: "Koperasi Budidaya Rumput Laut di NTT dan Sulawesi Raih Akses Pembiayaan Ekspor Langsung",
      summary: "Skema resi gudang dan pabrik pengolahan karaginan lokal memangkas mata rantai tengkulak.",
      location: "Kupang",
      format: "STANDARD",
      image: IMAGES.pelabuhan,
      tags: ["Kelautan", "Koperasi", "Ekspor"],
      readMinutes: 3,
      views: 5790,
      subheading: "Meningkatkan pendapatan pembudidaya pesisir",
      paragraphs: [
        "Sebanyak 24 koperasi pembudidaya rumput laut di Nusa Tenggara Timur, Sulawesi Selatan, dan Maluku resmi terhubung dengan fasilitas pembiayaan ekspor langsung serta sistem resi gudang.",
        "Dengan menyimpan hasil panen kering di gudang terstandar saat harga sedang turun, pembudidaya dapat memperoleh dana talangan berbunga rendah tanpa terpaksa menjual murah ke perantara.",
        "Kehadiran unit pengolahan semi-refined carrageenan di tingkat kabupaten juga meningkatkan nilai jual rumput laut hingga dua kali lipat dibandingkan ekspor bahan mentah.",
        "Pembeli industri pangan dan kosmetik dari Asia serta Eropa mulai menjalin kontrak pasokan tahunan langsung dengan konsorsium koperasi daerah.",
      ],
    },
  ],

  Teknologi: [
    {
      slug: "operator-telekomunikasi-uji-coba-jaringan-5g-standalone-untuk-otomasi-pelabuhan",
      title: "Operator Telekomunikasi Uji Coba Jaringan 5G Standalone untuk Otomasi Derek Pelabuhan",
      summary: "Latensi di bawah 10 milidetik memungkinkan pengendalian derek peti kemas jarak jauh secara presisi di terminal ekspor.",
      location: "Surabaya",
      format: "STANDARD",
      image: IMAGES.pelabuhan,
      tags: ["5G", "Telekomunikasi", "Otomasi"],
      readMinutes: 4,
      views: 11420,
      subheading: "Pemanfaatan jaringan privat di kawasan industri",
      paragraphs: [
        "Konsorsium operator telekomunikasi nasional dan pengelola pelabuhan mulai menguji coba jaringan 5G Standalone (SA) privat untuk mendukung operasional derek peti kemas otomatis dan kendaraan pengangkut tanpa awak.",
        "Dengan latensi jaringan konsisten di bawah 10 milidetik, operator dapat mengendalikan beberapa unit derek dari ruang kendali terpusat dengan bantuan kamera definisi tinggi dan sensor jarak.",
        "Selain meningkatkan keselamatan kerja di area bongkar muat bersuhu tinggi, penerapan jaringan privat ini menekan gangguan sinyal yang kerap terjadi pada jaringan Wi-Fi industri konvensional.",
        "Hasil uji coba selama enam bulan akan menjadi rujukan komersialisasi jaringan 5G industri di sektor pertambangan, manufaktur otomotif, dan pergudangan otomatis.",
      ],
      quote: {
        text: "Nilai ekonomi terbesar 5G justru berada pada aplikasi industri berlatensi rendah, bukan semata kecepatan unduh ponsel.",
        speaker: "Dimas Prakoso",
        role: "Kepala Arsitektur Jaringan Korporasi",
      },
      bullets: [
        "Kapasitas unggah video pengawas meningkat empat kali lipat dibanding 4G.",
        "Keamanan data terjaga melalui pemisahan trafik jaringan lokal.",
      ],
    },
    {
      slug: "startup-agritech-kembangkan-model-prediksi-hama-padi-berbasis-citra-satelit",
      title: "Startup Agritech Lokal Kembangkan Prediksi Hama Padi Berbasis Citra Satelit dan Sensor Lahan",
      summary: "Peringatan dini serangan wereng dan kekurangan air dikirim ke ponsel penyuluh pertanian lima hari lebih awal.",
      location: "Bandung",
      format: "STANDARD",
      image: IMAGES.datacenter,
      tags: ["Agritech", "AI", "Pertanian Presisi"],
      readMinutes: 3,
      views: 9240,
      subheading: "Mengurangi penggunaan pestisida berlebih",
      paragraphs: [
        "Sebuah perusahaan rintisan teknologi pertanian asal Bandung bekerja sama dengan peneliti kampus mengembangkan platform prediksi serangan hama padi menggunakan kombinasi citra satelit multispektral dan sensor kelembapan tanah.",
        "Model pembelajaran mesin tersebut mendeteksi anomali warna daun dan suhu mikro lahan hingga lima hari sebelum gejala kerusakan terlihat jelas oleh mata telanjang.",
        "Uji coba pada 18 ribu hektare sawah di Subang dan Indramayu berhasil menurunkan kehilangan hasil panen hingga 14 persen sekaligus menghemat penggunaan pestisida sebesar 20 persen.",
        "Aplikasi dirancang ringan agar tetap dapat menampilkan peta peringatan dini pada ponsel kelas menengah di area dengan sinyal seluler terbatas.",
      ],
    },
    {
      slug: "bsrn-rilis-panduan-keamanan-api-perbankan-dan-fintech-terhadap-serangan-otomatis",
      title: "Panduan Baru Keamanan API Keuangan Wajibkan Deteksi Anomali Transaksi Waktu Nyata",
      summary: "Standar baru menekan risiko kebocoran kredensial dan penyalahgunaan antarmuka pemrograman pada aplikasi pembayaran.",
      location: "Jakarta",
      format: "STANDARD",
      image: IMAGES.datacenter,
      tags: ["Keamanan Siber", "Fintech", "API"],
      readMinutes: 4,
      views: 10310,
      subheading: "Menghadapi gelombang serangan berbasis skrip otomatis",
      paragraphs: [
        "Lembaga keamanan siber bersama asosiasi penyelenggara sistem pembayaran merilis pedoman teknis terbaru pengamanan antarmuka pemrograman aplikasi (API) bagi bank digital dan penyedia dompet elektronik.",
        "Aturan tersebut mewajibkan rotasi kunci autentikasi berkala, pembatasan laju permintaan adaptif, serta sistem deteksi anomali berbasis perilaku untuk mencegat serangan credential stuffing.",
        "Sepanjang tahun lalu, lebih dari separuh insiden keamanan aplikasi keuangan di kawasan Asia Tenggara bermula dari celah konfigurasi API pihak ketiga yang tidak terpantau.",
        "Penyelenggara diberi masa transisi enam bulan untuk menyelesaikan uji penetrasi independen sebelum audit kepatuhan penuh diberlakukan.",
      ],
      bullets: [
        "Autentikasi berlapis berbasis perangkat (passkey) mulai menggantikan OTP SMS.",
        "Log akses API wajib disimpan terenkripsi minimal 12 bulan untuk forensik.",
      ],
    },
    {
      slug: "riset-model-bahasa-daerah-nusantara-capai-18-bahasa-terbuka-untuk-pendidikan",
      title: "Konsorsium Kampus Rilis Korpus AI Terbuka untuk 18 Bahasa Daerah Nusantara",
      summary: "Dataset suara dan teks berlisensi terbuka disiapkan untuk mendukung penerjemah otomatis, layanan kesehatan, dan pelestarian bahasa ibu.",
      location: "Depok",
      format: "STANDARD",
      image: IMAGES.datacenter,
      tags: ["AI", "Bahasa Daerah", "Open Source"],
      readMinutes: 3,
      views: 8870,
      subheading: "Menjawab minimnya representasi bahasa lokal di model global",
      paragraphs: [
        "Konsorsium peneliti dari sembilan perguruan tinggi di Indonesia merilis korpus data terbuka berisi lebih dari 1.200 jam rekaman suara dan jutaan kalimat terverifikasi dalam 18 bahasa daerah Nusantara.",
        "Koleksi tersebut mencakup bahasa Jawa, Sunda, Minangkabau, Bugis, Bali, Batak Toba, Banjar, hingga bahasa daerah di kawasan timur yang selama ini minim terwakili dalam model AI global.",
        "Dengan lisensi terbuka untuk riset dan pendidikan, pengembang lokal dapat membangun asisten suara layanan kesehatan desa, alat bantu belajar siswa, serta sistem transkripsi arsip lisan.",
        "Tim peneliti melibatkan penutur asli dan budayawan setempat guna menjaga ketepatan nuansa bahasa dan mencegah bias terjemahan.",
      ],
      quote: {
        text: "Jika kita tidak membangun dataset bahasa kita sendiri, teknologi kecerdasan buatan hanya akan fasih berbicara dalam segelintir bahasa besar dunia.",
        speaker: "Dr. Ayu Lestari",
        role: "Koordinator Riset Pemrosesan Bahasa Alami",
      },
    },
    {
      slug: "pembangunan-kabel-laut-domestik-baru-perkuat-konektivitas-kalimantan-sulawesi",
      title: "Kabel Serat Optik Bawah Laut Baru Perkuat Redundansi Internet Kalimantan–Sulawesi",
      summary: "Jalur cadangan sepanjang 1.850 kilometer mengurangi risiko gangguan layanan internet saat terjadi perbaikan kabel utama.",
      location: "Balikpapan",
      format: "BRIEF",
      image: IMAGES.pelabuhan,
      tags: ["Kabel Laut", "Internet", "Infrastruktur Digital"],
      readMinutes: 2,
      views: 7190,
      subheading: "Dukungan bagi pusat data dan pemerintahan digital",
      paragraphs: [
        "Proyek penggelaran kabel serat optik bawah laut sepanjang 1.850 kilometer yang menghubungkan Balikpapan, Makassar, dan Manado resmi memasuki tahap pengujian akhir.",
        "Kabel berkapasitas 96 terabit per detik tersebut dirancang sebagai jalur redundansi utama agar trafik internet di kawasan tengah dan timur Indonesia tetap stabil bila jalur barat mengalami gangguan jangkar kapal.",
        "Penyedia layanan internet daerah memperkirakan latensi koneksi dari Kalimantan Timur menuju gerbang internasional di Batam dan Singapura dapat berkurang hingga 12 milidetik.",
        "Operasi komersial penuh dijadwalkan dimulai pada awal kuartal mendatang.",
      ],
    },
    {
      slug: "perangkat-iot-pemantau-kualitas-air-sungai-mulai-dipasang-di-das-citarum-brantas",
      title: "Sensor IoT Pemantau Kualitas Air Sungai Waktu Nyata Dipasang di DAS Citarum dan Brantas",
      summary: "Data keasaman, oksigen terlarut, dan kekeruhan dipublikasikan terbuka untuk mempercepat deteksi pembuangan limbah ilegal.",
      location: "Surabaya",
      format: "STANDARD",
      image: IMAGES.plts,
      tags: ["IoT", "Lingkungan", "Smart City"],
      readMinutes: 3,
      views: 6840,
      subheading: "Tenaga surya mandiri dengan perawatan rendah",
      paragraphs: [
        "Sebanyak 65 titik sensor Internet of Things (IoT) bertenaga surya mulai dioperasikan di sepanjang Daerah Aliran Sungai Citarum dan Brantas untuk memantau kualitas air secara waktu nyata.",
        "Perangkat yang dikembangkan bersama perekayasa lokal tersebut mengukur tingkat keasaman (pH), oksigen terlarut, suhu, dan kadar padatan tersuspensi setiap 15 menit.",
        "Ketika sensor mendeteksi lonjakan polutan secara mendadak pada malam hari, sistem langsung mengirim notifikasi koordinat kepada tim pengawas lingkungan daerah.",
        "Transparansi peta kualitas air ini diharapkan memperkuat pengawasan partisipatif oleh komunitas sungai dan pengelola air bersih daerah.",
      ],
    },
    {
      slug: "adopsi-cloud-sovereign-oleh-rumah-sakit-dan-pemda-meningkat-pesat",
      title: "Adopsi Komputasi Awan Berdaulat di Sektor Rumah Sakit dan Pemda Naik 48 Persen",
      summary: "Kepatuhan terhadap Undang-Undang Pelindungan Data Pribadi mendorong migrasi sistem dari server lama ke pusat data domestik.",
      location: "Bekasi",
      format: "STANDARD",
      image: IMAGES.datacenter,
      tags: ["Cloud", "Data Pribadi", "Pusat Data"],
      readMinutes: 3,
      views: 7530,
      subheading: "Efisiensi pemulihan bencana dan kepatuhan regulasi",
      paragraphs: [
        "Permintaan layanan komputasi awan lokal (sovereign cloud) dari rumah sakit daerah, universitas, dan pemerintah daerah meningkat 48 persen dalam setahun terakhir.",
        "Peningkatan ini dipicu oleh penerapan penuh ketentuan Undang-Undang Pelindungan Data Pribadi serta kebutuhan sistem pencadangan otomatis untuk menghadapi ancaman ransomware.",
        "Pengelola TI rumah sakit melaporkan bahwa pemindahan arsip radiologi dan sistem antrean ke pusat data domestik bersertifikasi menurunkan waktu henti layanan hingga 70 persen.",
        "Meski demikian, penyedia layanan menekankan bahwa migrasi infrastruktur harus dibarengi pelatihan kebersihan siber bagi seluruh pegawai operasional.",
      ],
    },
    {
      slug: "desain-chip-mikrokontroler-kampus-indonesia-masuk-tahap-uji-fabrikasi",
      title: "Prototipe Mikrokontroler Rancangan Peneliti Indonesia Masuk Tahap Uji Fabrikasi",
      summary: "Chip hemat daya berbasis arsitektur RISC-V ditargetkan untuk perangkat meteran listrik pintar dan sensor pertanian.",
      location: "Bandung",
      format: "STANDARD",
      image: IMAGES.datacenter,
      tags: ["Semikonduktor", "RISC-V", "Riset"],
      readMinutes: 4,
      views: 9650,
      subheading: "Membangun talenta desain sirkuit terpadu nasional",
      paragraphs: [
        "Tim peneliti teknik elektro dan mitra industri elektronika nasional resmi mengirimkan rancangan mikrokontroler hemat daya berbasis arsitektur terbuka RISC-V ke fasilitas fabrikasi mitra untuk tahap uji coba wafer.",
        "Chip tersebut dirancang khusus untuk kebutuhan perangkat pintar dalam negeri seperti meteran listrik prabayar, sensor cuaca, dan pengendali irigasi otomatis yang selama ini sepenuhnya bergantung pada impor.",
        "Selain mengejar kemandirian komponen strategis, proyek ini menjadi wadah pelatihan langsung bagi lebih dari 120 insinyur muda desain sirkuit terpadu (IC design).",
        "Pengujian fungsional sampel silikon pertama dijadwalkan berlangsung dalam lima bulan ke depan sebelum memasuki tahap sertifikasi industri.",
      ],
    },
    {
      slug: "platform-verifikasi-identitas-digital-mulai-terapkan-tanda-tangan-elektronik-tersertifikasi",
      title: "Penggunaan Tanda Tangan Elektronik Tersertifikasi di Layanan Publik Tembus 85 Juta Dokumen",
      summary: "Otentikasi kriptografis memangkas pemalsuan dokumen perizinan usaha, akta, dan kontrak pengadaan.",
      location: "Jakarta",
      format: "BRIEF",
      image: IMAGES.jakarta,
      tags: ["Identitas Digital", "E-Government", "Keamanan"],
      readMinutes: 2,
      views: 6290,
      subheading: "Integrasi lintas kementerian dan notaris",
      paragraphs: [
        "Total dokumen resmi yang disahkan menggunakan tanda tangan elektronik tersertifikasi sepanjang tahun ini menembus 85 juta berkas, mencakup izin berusaha, dokumen kependudukan, hingga kontrak pengadaan barang dan jasa.",
        "Penggunaan sertifikat elektronik memungkinkan keaslian dokumen diverifikasi dalam hitungan detik melalui pemindaian kode QR tanpa perlu legalisasi basah berulang.",
        "Sejumlah pemerintah daerah mencatat penghematan biaya kertas dan pengiriman fisik hingga miliaran rupiah per tahun sejak alur persetujuan dipindahkan ke sistem digital.",
      ],
    },
    {
      slug: "komunitas-pengembang-dorong-standar-aksesibilitas-web-untuk-aplikasi-layanan-publik",
      title: "Komunitas Pengembang Dorong Audit Aksesibilitas Web pada Aplikasi Layanan Publik",
      summary: "Kesesuaian pembaca layar, kontras warna, dan navigasi papan ketik dinilai masih minim di banyak portal instansi.",
      location: "Yogyakarta",
      format: "STANDARD",
      image: IMAGES.datacenter,
      tags: ["Aksesibilitas", "Web", "Inklusi Digital"],
      readMinutes: 3,
      views: 5890,
      subheading: "Layanan digital harus ramah warga disabilitas",
      paragraphs: [
        "Koalisi pengembang perangkat lunak dan organisasi penyandang disabilitas merilis laporan audit aksesibilitas terhadap 60 portal layanan publik populer di tingkat pusat dan daerah.",
        "Temuan awal menunjukkan baru sekitar seperempat situs yang memenuhi standar dasar navigasi pembaca layar, label formulir yang jelas, serta rasio kontras teks yang memadai bagi pengguna dengan gangguan penglihatan.",
        "Komunitas tersebut merilis panduan komponen antarmuka terbuka gratis yang dapat langsung diadopsi tim pengembang instansi tanpa biaya lisensi tambahan.",
        "Kementerian terkait menyatakan siap memasukkan kriteria aksesibilitas WCAG sebagai bagian dari penilaian tahunan sistem pemerintahan berbasis elektronik.",
      ],
    },
  ],

  "Kota & Daerah": [
    {
      slug: "pemkot-semarang-operasikan-18-bus-listrik-pengumpan-di-koridor-permukiman",
      title: "Pemkot Semarang Operasikan 18 Bus Listrik Pengumpan Menjangkau Kawasan Permukiman Bukit",
      summary: "Armada berukuran sedang dipilih agar lincah melintasi jalan kolektor sempit menuju koridor utama Trans Semarang.",
      location: "Semarang",
      format: "STANDARD",
      image: IMAGES.koridor,
      tags: ["Transportasi Daerah", "Bus Listrik", "Semarang"],
      readMinutes: 3,
      views: 8420,
      subheading: "Mengurai kemacetan jam pulang kerja",
      paragraphs: [
        "Pemerintah Kota Semarang mulai mengoperasikan 18 unit bus listrik pengumpan berukuran sedang yang menghubungkan kawasan permukiman di Semarang atas menuju koridor utama Trans Semarang.",
        "Penggunaan bus berlantai rendah dengan radius putar ringkas memungkinkan layanan angkutan umum menjangkau jalan kolektor yang sebelumnya tidak dapat dilalui bus besar.",
        "Tarif terintegrasi memungkinkan penumpang berpindah dari bus pengumpan ke koridor utama tanpa membayar ulang dalam rentang waktu 90 menit.",
        "Dinas Perhubungan mencatat tingkat keterisian awal mencapai 68 persen pada pekan pertama operasi dan menargetkan penambahan stasiun pengisian daya di dua terminal ujung.",
      ],
      quote: {
        text: "Warga mau beralih ke angkutan umum jika jarak berjalan dari rumah ke halte tidak lebih dari lima menit.",
        speaker: "Ir. Eko Prasetyo",
        role: "Kepala Dinas Perhubungan Kota Semarang",
      },
    },
    {
      slug: "surabaya-perluas-taman-retensi-dan-pompa-otomatis-di-enam-titik-rawan-genangan",
      title: "Surabaya Bangun Enam Taman Retensi Baru untuk Meredam Genangan Hujan Ekstrem",
      summary: "Ruang terbuka hijau berfungsi ganda sebagai taman warga saat kemarau dan penampung air sementara saat hujan deras.",
      location: "Surabaya",
      format: "STANDARD",
      image: IMAGES.koridor,
      tags: ["Drainase", "Tata Kota", "Surabaya"],
      readMinutes: 3,
      views: 7910,
      subheading: "Pendekatan kota spons menghadapi curah hujan tinggi",
      paragraphs: [
        "Pemerintah Kota Surabaya merampungkan pembangunan enam taman retensi multifungsi di wilayah Surabaya barat dan selatan yang selama ini kerap mengalami genangan saat hujan berintensitas tinggi.",
        "Dengan kapasitas tampung gabungan lebih dari 45 ribu meter kubik, cekungan resapan ini bekerja bersama rumah pompa otomatis untuk memperlambat aliran air ke saluran primer.",
        "Pada musim kemarau, area tersebut difungsikan sebagai lapangan olahraga warga, lintasan lari, dan ruang teduh lingkungan lengkap dengan penerangan tenaga surya.",
        "Evaluasi saat hujan deras pekan lalu menunjukkan durasi genangan di jalan arteri sekitar turun dari rata-rata dua jam menjadi kurang dari 25 menit.",
      ],
      bullets: [
        "Material paving berpori dipasang pada seluruh area parkir dan jalur pejalan kaki.",
        "Sensor ketinggian air terhubung langsung ke ruang kendali banjir kota.",
      ],
    },
    {
      slug: "bandung-revitalisasi-pasar-tradisional-dengan-fasilitas-pengolahan-sampah-organik",
      title: "Bandung Revitalisasi Lima Pasar Tradisional Lengkap dengan Unit Pengolah Sampah Organik",
      summary: "Sisa sayur dan buah diolah langsung menjadi kompos dan pakan budidaya maggot untuk menekan beban TPA regional.",
      location: "Bandung",
      format: "STANDARD",
      image: IMAGES.koridor,
      tags: ["Pengelolaan Sampah", "Pasar Rakyat", "Bandung"],
      readMinutes: 3,
      views: 7340,
      subheading: "Memangkas 32 ton timbulan sampah pasar per hari",
      paragraphs: [
        "Lima pasar tradisional utama di Kota Bandung kini dilengkapi unit pengolahan sampah organik terpadu di lokasi sebagai bagian dari strategi darurat pengurangan pengiriman sampah ke tempat pemrosesan akhir regional.",
        "Setiap pagi, petugas pasar memilah sisa sayuran, kulit buah, dan limbah pangan pedagang untuk langsung diproses menggunakan metode biokonversi maggot dan komposter aerobik.",
        "Pengelola pasar mencatat volume residu yang harus diangkut truk ke TPA berkurang hingga 60 persen dalam dua bulan pertama penerapan.",
        "Selain lingkungan pasar menjadi lebih bersih dan tidak berbau, hasil kompos dimanfaatkan langsung untuk penghijauan taman kota dan kebun urban warga.",
      ],
    },
    {
      slug: "makassar-kembangkan-koridor-pesisir-ramah-pejalan-kaki-dan-pelaku-kuliner-lokal",
      title: "Makassar Tata Ulang Koridor Pesisir Sepanjang 3,2 Kilometer dengan Zona Kuliner Terpadu",
      summary: "Penataan lapak UMKM, jalur sepeda, dan sistem pengolahan air limbah menjaga kebersihan kawasan wisata pantai.",
      location: "Makassar",
      format: "STANDARD",
      image: IMAGES.koridor,
      tags: ["Tata Kota", "UMKM", "Makassar"],
      readMinutes: 3,
      views: 6890,
      subheading: "Menggabungkan ruang publik dan ekonomi warga",
      paragraphs: [
        "Pemerintah Kota Makassar merampungkan penataan tahap pertama koridor pesisir sepanjang 3,2 kilometer yang memadukan promenade pejalan kaki, jalur sepeda, dan sentra kuliner UMKM lokal.",
        "Sebanyak 140 pelaku usaha kuliner yang sebelumnya berjualan tidak teratur di bahu jalan kini menempati kios seragam yang dilengkapi saluran pengolahan air limbah dapur dan sambungan air bersih.",
        "Penataan ini tidak hanya mengembalikan fungsi bahu jalan sehingga kemacetan sore hari berkurang, tetapi juga meningkatkan omzet pedagang hingga 30 persen pada akhir pekan.",
        "Tahap kedua penataan akan menambahkan dermaga tambat perahu wisata tradisional serta ruang amfiteater seni daerah.",
      ],
    },
    {
      slug: "medan-percepat-integrasi-angkutan-pengumpan-menuju-stasiun-kereta-bandara",
      title: "Medan Percepat Integrasi Angkutan Pengumpan Menuju Stasiun Kereta Perkotaan dan Bandara",
      summary: "Penataan ulang rute angkot modern dan halte transfer mempermudah mobilitas pekerja dari Deli Serdang dan Binjai.",
      location: "Medan",
      format: "BRIEF",
      image: IMAGES.jakarta,
      tags: ["Transportasi", "Medan", "Aglomerasi"],
      readMinutes: 2,
      views: 6120,
      subheading: "Sinergi pemerintah kota dan kabupaten penyangga",
      paragraphs: [
        "Pemerintah Kota Medan bersama pemerintah kabupaten penyangga menyepakati penataan ulang enam rute angkutan pengumpan agar berhenti langsung di pelataran stasiun kereta perkotaan.",
        "Pembayaran nontunai seragam dan papan informasi jadwal keberangkatan waktu nyata mulai dipasang di 24 halte utama sepanjang koridor pusat kota.",
        "Langkah ini ditujukan mengurangi ketergantungan komuter dari Binjai dan Deli Serdang terhadap kendaraan pribadi yang selama ini memadati ruas jalan masuk Medan setiap pagi.",
      ],
    },
    {
      slug: "yogyakarta-batasi-kendaraan-bermotor-di-kawasan-cagar-budaya-pada-akhir-pekan",
      title: "Yogyakarta Terapkan Zona Rendah Emisi Akhir Pekan di Kawasan Sumbu Filosofi",
      summary: "Pengunjung diarahkan menggunakan kantong parkir tepi kawasan dan shuttle listrik untuk menjaga kualitas udara serta kenyamanan pejalan kaki.",
      location: "Yogyakarta",
      format: "STANDARD",
      image: IMAGES.koridor,
      tags: ["Cagar Budaya", "Zona Rendah Emisi", "Yogyakarta"],
      readMinutes: 3,
      views: 8730,
      subheading: "Kualitas udara membaik signifikan saat uji coba",
      paragraphs: [
        "Pemerintah Daerah Istimewa Yogyakarta resmi menerapkan skema zona rendah emisi pada akhir pekan di sebagian koridor Sumbu Filosofi untuk melindungi kawasan cagar budaya dari kepadatan kendaraan bermotor.",
        "Pengunjung luar kota diarahkan memarkir kendaraan di empat kantong parkir penyangga yang terhubung dengan layanan shuttle listrik gratis setiap sepuluh menit.",
        "Pengukuran kualitas udara selama empat pekan uji coba mencatat penurunan konsentrasi partikulat halus hingga 28 persen pada Sabtu dan Minggu malam.",
        "Pelaku usaha kerajinan dan kuliner di sepanjang koridor melaporkan peningkatan arus pejalan kaki yang membuat pengalaman belanja lebih nyaman bagi wisatawan keluarga.",
      ],
    },
    {
      slug: "balikpapan-bangun-instalasi-pengolahan-air-bersih-baru-antisipasi-pertumbuhan-penduduk",
      title: "Balikpapan Bangun Instalasi Pengolahan Air Bersih Berkapasitas 300 Liter per Detik",
      summary: "Proyek penyediaan air baku ditargetkan menambah 28 ribu sambungan rumah tangga baru di wilayah utara dan timur kota.",
      location: "Balikpapan",
      format: "STANDARD",
      image: IMAGES.plts,
      tags: ["Air Bersih", "Infrastruktur Daerah", "Kalimantan"],
      readMinutes: 3,
      views: 6450,
      subheading: "Menjawab lonjakan kebutuhan air kawasan penyangga",
      paragraphs: [
        "Pemerintah Kota Balikpapan bersama perusahaan daerah air minum memulai konstruksi instalasi pengolahan air bersih baru berkapasitas 300 liter per detik untuk mengantisipasi pertumbuhan penduduk yang pesat.",
        "Fasilitas tersebut memanfaatkan interkoneksi sumber air baku waduk regional sekaligus mengganti jaringan pipa distribusi lama sepanjang 42 kilometer guna menekan tingkat kehilangan air.",
        "Penambahan kapasitas ini diharapkan memperluas cakupan layanan air perpipaan hingga 28 ribu sambungan rumah tangga baru di kecamatan Balikpapan Utara dan Timur.",
        "Target uji alir tahap pertama dijadwalkan berlangsung pada semester kedua tahun depan.",
      ],
    },
    {
      slug: "solo-hadirkan-perpustakaan-kelurahan-berbasis-ruang-kerja-bersama-untuk-pelajar",
      title: "Solo Sulap 12 Balai Kelurahan Jadi Ruang Belajar Bersama dan Perpustakaan Digital",
      summary: "Akses internet cepat, ruang diskusi, dan koleksi buku terbuka hingga malam hari bagi pelajar serta pekerja lepas lokal.",
      location: "Surakarta",
      format: "BRIEF",
      image: IMAGES.koridor,
      tags: ["Literasi", "Ruang Publik", "Solo"],
      readMinutes: 2,
      views: 5620,
      subheading: "Menghidupkan kembali fasilitas warga di tingkat kelurahan",
      paragraphs: [
        "Pemerintah Kota Surakarta menata ulang 12 balai kelurahan menjadi ruang belajar bersama dan perpustakaan digital yang beroperasi hingga pukul 21.00 WIB setiap hari.",
        "Fasilitas tersebut menyediakan akses internet fiber gratis, ruang diskusi kedap suara, serta layanan pelatihan keterampilan digital dasar bagi pelaku usaha mikro setempat.",
        "Sejak dibuka tiga bulan lalu, tingkat kunjungan pelajar dan mahasiswa melampaui 1.800 orang per pekan.",
      ],
    },
    {
      slug: "denpasar-dan-badung-sepakati-pengelolaan-bersama-koridor-bus-wisata-dan-sampah",
      title: "Denpasar dan Badung Sepakati Pengelolaan Bersama Koridor Bus dan Pengolahan Sampah Terpadu",
      summary: "Kerja sama lintas batas administrasi menyasar titik macet utama Kuta–Sanur dan pengurangan timbulan sampah plastik.",
      location: "Denpasar",
      format: "STANDARD",
      image: IMAGES.koridor,
      tags: ["Bali", "Kerja Sama Daerah", "Tata Kota"],
      readMinutes: 3,
      views: 7280,
      subheading: "Menembus sekat kewenangan kabupaten dan kota",
      paragraphs: [
        "Pemerintah Kota Denpasar dan Kabupaten Badung menandatangani kesepakatan pengelolaan bersama layanan transportasi publik lintas wilayah serta fasilitas pengolahan sampah terpadu berbasis RDF.",
        "Selama ini, kemacetan pada poros Kuta, Seminyak, hingga Sanur sulit diurai karena perbedaan perencanaan rute angkutan dan fasilitas parkir antardaerah.",
        "Melalui badan pengelola bersama, kedua daerah akan berbagi pembiayaan subsidi operasional bus serta menstandarkan pemilahan sampah dari hotel dan restoran.",
        "Pelaku industri pariwisata menilai kolaborasi lintas daerah ini mendesak untuk menjaga daya saing Bali selatan dalam jangka panjang.",
      ],
    },
    {
      slug: "jayapura-resmikan-pusat-pelatihan-ekonomi-kreatif-dan-digital-bagi-pemuda-papua",
      title: "Jayapura Resmikan Pusat Pelatihan Ekonomi Kreatif dan Pemasaran Digital Pemuda Papua",
      summary: "Studio fotografi produk, inkubasi desain kriya, dan klinik pengemasan membantu produk lokal menembus pasar nasional.",
      location: "Jayapura",
      format: "STANDARD",
      image: IMAGES.datacenter,
      tags: ["Ekonomi Kreatif", "Papua", "UMKM"],
      readMinutes: 3,
      views: 6390,
      subheading: "Memperkuat rantai nilai produk lokal",
      paragraphs: [
        "Pemerintah daerah bersama komunitas kreatif meresmikan pusat pelatihan ekonomi kreatif di Jayapura yang menyediakan studio produksi konten, klinik desain kemasan, serta pendampingan pemasaran daring bagi wirausaha muda Papua.",
        "Program angkatan pertama diikuti lebih dari 180 pelaku usaha di bidang kopi pegunungan, noken modern, olahan sagu, dan fesyen etnik.",
        "Dengan standar pengemasan yang lebih tahan kirim serta integrasi logistik udara bersubsidi, sejumlah produk lokal mulai mencatat pesanan rutin dari pembeli di Jawa dan Sulawesi.",
        "Pengelola menargetkan setidaknya 50 merek lokal naik kelas dan mengantongi izin edar nasional dalam satu tahun ke depan.",
      ],
    },
  ],

  Global: [
    {
      slug: "ktt-iklim-asia-pasifik-sepakati-dana-adaptasi-pesisir-untuk-negara-kepulauan",
      title: "Forum Iklim Asia-Pasifik Sepakati Dana Adaptasi Pesisir USD 4,5 Miliar bagi Negara Kepulauan",
      summary: "Pendanaan hibah dan pinjaman lunak diprioritaskan untuk rehabilitasi mangrove, tanggul alami, serta sistem peringatan banjir rob.",
      location: "Tokyo",
      format: "STANDARD",
      image: IMAGES.plts,
      tags: ["Iklim", "Asia-Pasifik", "Diplomasi"],
      readMinutes: 4,
      views: 10240,
      subheading: "Fokus beralih ke pendanaan adaptasi konkret",
      paragraphs: [
        "Pertemuan tingkat menteri iklim kawasan Asia-Pasifik menyepakati pembentukan fasilitas pendanaan adaptasi pesisir senilai USD 4,5 miliar guna melindungi kota-kota pantai dan negara kepulauan dari kenaikan muka air laut.",
        "Berbeda dari skema sebelumnya yang lebih banyak berbentuk pinjaman komersial, sedikitnya 40 persen alokasi dana baru ini disalurkan dalam bentuk hibah langsung untuk proyek perlindungan ekosistem mangrove dan sistem peringatan dini rob.",
        "Delegasi negara-negara kepulauan menekankan pentingnya prosedur pencairan yang lebih ringkas agar pemerintah daerah di garis depan krisis iklim dapat segera mengakses bantuan teknis.",
        "Indonesia bersama Filipina dan negara-negara Pasifik tercatat sebagai kandidat utama penerima tahap awal program restorasi sabuk hijau pesisir.",
      ],
      quote: {
        text: "Bagi negara kepulauan, adaptasi pesisir bukan agenda sepuluh tahun lagi, melainkan kebutuhan perlindungan warga hari ini.",
        speaker: "Kenji Takahashi",
        role: "Utusan Khusus Pendanaan Iklim Kawasan",
      },
    },
    {
      slug: "uni-eropa-dan-asean-percepat-negosiasi-standar-sertifikasi-produk-berkelanjutan",
      title: "Uni Eropa dan ASEAN Bahas Pengakuan Bersama Sertifikasi Produk Pertanian Berkelanjutan",
      summary: "Harmonisasi data ketertelusuran diharapkan mempermudah petani kecil kelapa sawit, kopi, dan karet memenuhi aturan bebas deforestasi.",
      location: "Brussel",
      format: "STANDARD",
      image: IMAGES.pelabuhan,
      tags: ["Uni Eropa", "ASEAN", "Perdagangan"],
      readMinutes: 4,
      views: 9410,
      subheading: "Meringankan beban kepatuhan pekebun rakyat",
      paragraphs: [
        "Perunding perdagangan ASEAN dan Uni Eropa menggelar putaran dialog teknis untuk menyepakati pengakuan bersama sistem sertifikasi keberlanjutan dan peta geolokasi kebun guna memperlancar arus ekspor komoditas pertanian.",
        "Fokus utama pembahasan adalah memastikan jutaan petani kecil kopi, kakao, karet, dan kelapa sawit di Asia Tenggara tidak tersingkir dari rantai pasok Eropa akibat tingginya biaya verifikasi mandiri.",
        "Kedua pihak menjajaki pemanfaatan basis data nasional yang sudah diverifikasi satelit agar pelaku usaha tidak perlu mengunggah ulang berkas kepatuhan di setiap pengiriman.",
        "Asosiasi eksportir kawasan berharap kesepakatan teknis dapat dicapai sebelum implementasi penuh aturan bea masuk karbon dan ketertelusuran tahap berikutnya.",
      ],
    },
    {
      slug: "jalur-pelayaran-laut-merah-mulai-pulih-tarif-kontainer-global-turun-14-persen",
      title: "Arus Pelayaran Internasional Berangsur Normal, Tarif Kontainer Global Turun 14 Persen",
      summary: "Penurunan premi asuransi maritim dan pemangkasan waktu tempuh kapal kargo memberi angin segar bagi rantai pasok Asia–Eropa.",
      location: "Singapura",
      format: "BRIEF",
      image: IMAGES.pelabuhan,
      tags: ["Pelayaran", "Logistik Global", "Perdagangan"],
      readMinutes: 2,
      views: 8320,
      subheading: "Waktu pengiriman kembali lebih terprediksi",
      paragraphs: [
        "Indeks tarif pengapalan peti kemas global tercatat turun 14 persen dalam dua bulan terakhir seiring meningkatnya jumlah kapal kargo yang kembali melintasi jalur utama perdagangan Asia–Eropa.",
        "Pemulihan bertahap tersebut memangkas waktu tempuh pelayaran hingga 10 hari dibandingkan rute memutar, sekaligus menurunkan beban premi asuransi risiko perang bagi eksportir manufaktur.",
        "Pengelola pelabuhan hub di Singapura dan Tanjung Pelepas melaporkan jadwal sandar kapal mulai kembali stabil sehingga antrean transshipment berkurang signifikan.",
      ],
    },
    {
      slug: "jepang-dan-korea-selatan-perluas-koridor-impor-amonia-hijau-dari-asia-tenggara",
      title: "Jepang dan Korea Selatan Perluas Kemitraan Pasokan Amonia Hijau dari Asia Tenggara",
      summary: "Kontrak jangka panjang bahan bakar rendah karbon membuka peluang investasi baru di pembangkit panas bumi dan hidro regional.",
      location: "Seoul",
      format: "STANDARD",
      image: IMAGES.plts,
      tags: ["Energi Bersih", "Asia Timur", "Investasi"],
      readMinutes: 3,
      views: 7640,
      subheading: "Dekarbonisasi pembangkit listrik dan pelayaran",
      paragraphs: [
        "Konsorsium perusahaan energi Jepang dan Korea Selatan menandatangani nota kesepahaman pembelian jangka panjang amonia hijau dan hidrogen rendah karbon dari sejumlah proyek energi terbarukan di Asia Tenggara.",
        "Bahan bakar sintetis tersebut disiapkan untuk teknologi co-firing pembangkit listrik serta bahan bakar kapal kargo generasi baru guna mengejar target penurunan emisi industri 2035.",
        "Analis energi menilai potensi panas bumi dan tenaga air yang melimpah di Indonesia serta Malaysia menempatkan kawasan ini sebagai pemasok kompetitif di pasar Asia Timur.",
        "Tantangan utama yang masih dibahas adalah standar sertifikasi emisi sepanjang siklus produksi serta kesiapan terminal ekspor kriogenik.",
      ],
    },
    {
      slug: "regulator-global-sepakati-kerangka-uji-keamanan-model-ai-lintas-negara",
      title: "Jaringan Lembaga Keamanan AI 14 Negara Sepakati Protokol Uji Risiko Model Generatif",
      summary: "Standar pengujian bersama menyasar pencegahan disinformasi otomatis, celah siber, serta keandalan sistem di sektor vital.",
      location: "London",
      format: "STANDARD",
      image: IMAGES.datacenter,
      tags: ["AI", "Regulasi Global", "Keamanan Siber"],
      readMinutes: 4,
      views: 10980,
      subheading: "Menghindari tumpang tindih aturan antarnegara",
      paragraphs: [
        "Jaringan lembaga keamanan kecerdasan buatan dari 14 negara—termasuk perwakilan kawasan Asia-Pasifik dan Eropa—menyepakati protokol pengujian bersama untuk mengevaluasi risiko model AI generatif sebelum dirilis ke publik.",
        "Kerangka sukarela yang terukur ini mencakup uji ketahanan terhadap serangan manipulasi perintah, deteksi konten sintetis menyesatkan, serta transparansi sumber data latih pada aplikasi kesehatan dan keuangan.",
        "Para regulator berharap kesamaan metodologi pengujian dapat mengurangi beban kepatuhan bagi perusahaan teknologi yang beroperasi lintas yurisdiksi sekaligus meningkatkan perlindungan konsumen.",
        "Laporan evaluasi perdana dari protokol bersama ini dijadwalkan dipublikasikan pada pertengahan tahun depan.",
      ],
    },
    {
      slug: "india-dan-asean-perkuat-kerja-sama-rantai-pasok-bahan-baku-farmasi",
      title: "India dan ASEAN Perkuat Kerja Sama Rantai Pasok Bahan Baku Obat dan Vaksin Regional",
      summary: "Alih teknologi produksi bahan aktif farmasi ditujukan mengurangi kerentanan pasokan obat esensial saat krisis kesehatan.",
      location: "New Delhi",
      format: "STANDARD",
      image: IMAGES.parlemen,
      tags: ["Kesehatan Global", "Farmasi", "ASEAN"],
      readMinutes: 3,
      views: 6850,
      subheading: "Diversifikasi sumber bahan baku obat esensial",
      paragraphs: [
        "Menteri kesehatan negara-negara ASEAN dan India menyepakati kemitraan rantai pasok bahan baku obat aktif (API) serta percepatan pengakuan bersama hasil uji klinis untuk vaksin penyakit tropis.",
        "Kesepakatan tersebut mendorong investasi bersama pembangunan fasilitas produksi bahan baku farmasi di Asia Tenggara guna mengurangi ketergantungan impor tunggal.",
        "Selain ketahanan pasokan saat kondisi darurat, integrasi standar pengawasan obat diharapkan mempercepat ketersediaan terapi generik berkualitas dengan harga lebih terjangkau bagi masyarakat kawasan.",
      ],
    },
    {
      slug: "australia-tingkatkan-kuota-beasiswa-dan-riset-transisi-energi-dengan-kampus-indonesia",
      title: "Australia dan Indonesia Perluas Konsorsium Riset Transisi Energi dan Pertanian Iklim",
      summary: "Pendanaan riset bersama difokuskan pada penyimpanan baterai jaringan, varietas padi tahan kekeringan, dan pertukaran peneliti muda.",
      location: "Canberra",
      format: "BRIEF",
      image: IMAGES.plts,
      tags: ["Pendidikan", "Diplomasi", "Energi"],
      readMinutes: 2,
      views: 5940,
      subheading: "Kolaborasi universitas dan industri bilateral",
      paragraphs: [
        "Pemerintah Australia dan Indonesia memperluas program hibah riset bersama di bidang penyimpanan energi baterai skala jaringan dan pengembangan varietas pangan adaptif perubahan iklim.",
        "Sebanyak 16 proyek kolaborasi antara universitas kedua negara akan menerima pendanaan multi-tahun lengkap dengan skema pertukaran peneliti pascadoktoral.",
        "Hasil riset diarahkan memiliki jalur komersialisasi langsung bersama perusahaan utilitas dan koperasi pertanian di kedua negara.",
      ],
    },
    {
      slug: "bank-dunia-proyeksikan-pertumbuhan-asia-tenggara-tetap-tertinggi-di-antara-kawasan-berkembang",
      title: "Bank Dunia Proyeksikan Ekonomi Asia Tenggara Tumbuh 4,9 Persen, Ditopang Permintaan Domestik",
      summary: "Investasi infrastruktur digital, manufaktur elektronik, dan pemulihan pariwisata meredam perlambatan ekonomi negara maju.",
      location: "Washington",
      format: "STANDARD",
      image: IMAGES.jakarta,
      tags: ["Ekonomi Global", "Bank Dunia", "ASEAN"],
      readMinutes: 3,
      views: 8740,
      subheading: "Reformasi logistik jadi pembeda utama",
      paragraphs: [
        "Dalam laporan prospek ekonomi kawasan terbarunya, Bank Dunia memproyeksikan pertumbuhan ekonomi Asia Tenggara tetap tangguh di kisaran 4,9 persen, melampaui rata-rata pertumbuhan kawasan berkembang lainnya.",
        "Konsumsi rumah tangga yang stabil, arus relokasi pabrik elektronik serta komponen energi bersih, dan pulihnya sektor jasa pariwisata menjadi penopang utama di tengah ketidakpastian perdagangan global.",
        "Kendati demikian, lembaga tersebut mengingatkan pentingnya reformasi produktivitas, peningkatan kualitas pendidikan vokasi, serta efisiensi logistik agar negara-negara kawasan mampu keluar dari jebakan pendapatan menengah.",
      ],
    },
    {
      slug: "kota-kota-besar-eropa-perluas-jaringan-kereta-malam-lintas-negara-tekan-emisi-penerbangan",
      title: "Eropa Perluas Jaringan Kereta Malam Lintas Negara untuk Pangkas Emisi Penerbangan Jarak Pendek",
      summary: "Rute baru menghubungkan Paris, Berlin, Wina, dan Milan dengan okupansi penumpang melonjak lebih dari 75 persen.",
      location: "Wina",
      format: "STANDARD",
      image: IMAGES.jakarta,
      tags: ["Transportasi", "Eropa", "Emisi Karbon"],
      readMinutes: 3,
      views: 6470,
      subheading: "Kebangkitan moda rel jarak menengah",
      paragraphs: [
        "Operator perkeretaapian lintas negara di Eropa kembali memperluas jaringan kereta tidur malam yang menghubungkan pusat-pusat ekonomi utama seperti Paris, Berlin, Wina, Zurich, dan Milan.",
        "Minat penumpang terhadap perjalanan darat rendah emisi melonjak tajam setelah armada gerbong generasi baru menawarkan kabin privat berbiaya terjangkau dan koneksi internet stabil.",
        "Pengamat transportasi mencatat kebijakan pajak penerbangan jarak pendek serta integrasi tiket rel lintas negara menjadi pendorong utama pergeseran preferensi pelancong bisnis dan keluarga.",
      ],
    },
    {
      slug: "pbb-luncurkan-inisiatif-data-satelit-terbuka-untuk-pemantauan-kekeringan-pertanian",
      title: "PBB Luncurkan Portal Data Satelit Terbuka untuk Pemantauan Kekeringan Pertanian Negara Berkembang",
      summary: "Akses gratis peta kelembapan tanah dan indeks vegetasi membantu kementerian pertanian mengantisipasi gagal panen lebih dini.",
      location: "Roma",
      format: "BRIEF",
      image: IMAGES.plts,
      tags: ["Pangan Global", "PBB", "Satelit"],
      readMinutes: 2,
      views: 5830,
      subheading: "Peringatan dini musim tanam berbasis data",
      paragraphs: [
        "Organisasi Pangan dan Pertanian PBB (FAO) meluncurkan portal pemantauan kekeringan berbasis citra satelit terbuka yang dapat diakses gratis oleh pemerintah daerah dan lembaga riset pertanian di negara berkembang.",
        "Platform tersebut menyajikan peta anomali curah hujan, kelembapan tanah, dan tingkat kesehatan tanaman dengan pembaruan mingguan hingga resolusi tingkat kecamatan.",
        "Informasi dini tersebut diharapkan membantu penyesuaian jadwal tanam serta distribusi benih tahan kering sebelum dampak El Nino meluas.",
      ],
    },
  ],

  Investigasi: [
    {
      slug: "menelusuri-jalur-sampah-elektronik-ilegal-dari-gudang-pelabuhan-ke-bengkel-ilegal",
      title: "Menelusuri Jalur Sampah Elektronik Ilegal: Dari Gudang Pesisir ke Bengkel Pembakaran Terbuka",
      summary: "Liputan tiga bulan BRH Indonesia mengungkap celah pengawasan impor komponen bekas dan paparan logam berat di permukiman sekitar.",
      location: "Batam",
      format: "DEEP_DIVE",
      image: IMAGES.pelabuhan,
      tags: ["Investigasi", "Limbah B3", "Lingkungan"],
      readMinutes: 7,
      views: 15840,
      subheading: "Rantai gelap pembongkaran papan sirkuit",
      callout: [
        "14 lokasi pembongkaran ilegal ditemukan beroperasi di sekitar kawasan pergudangan pesisir.",
        "Uji sampel tanah di dua titik menunjukkan kadar timbal melampaui baku mutu aman.",
        "Celah klasifikasi kode barang bekas pakai masih dimanfaatkan importir perantara.",
      ],
      paragraphs: [
        "Di balik deretan gudang logistik di pinggiran kawasan pelabuhan, aktivitas pembongkaran ribuan perangkat komputer, papan sirkuit, dan baterai bekas berlangsung setiap malam tanpa fasilitas pengolahan limbah berbahaya.",
        "Penelusuran lapangan BRH Indonesia selama tiga bulan menemukan bahwa sebagian komponen masuk menggunakan dokumen barang modal bukan baru yang tidak melalui verifikasi fungsi di pelabuhan asal.",
        "Para pekerja harian memisahkan tembaga dan serpihan emas menggunakan pembakaran terbuka serta larutan asam sederhana, meninggalkan asap pekat dan limbah cair yang mengalir ke saluran warga.",
        "Pengamat hukum lingkungan menilai penindakan tidak cukup hanya menyasar pekerja bengkel kecil, melainkan harus memutus jaringan importir berizin yang menyalahgunakan kuota barang bekas serta memperluas fasilitas daur ulang resmi.",
      ],
      quote: {
        text: "Selama tidak ada skema pengumpulan resmi yang mudah diakses, limbah elektronik akan selalu mengalir ke jalur informal yang paling berisiko.",
        speaker: "Dr. Hendro Wijaya",
        role: "Peneliti Toksikologi Lingkungan",
      },
      bullets: [
        "Kementerian terkait menyatakan telah membekukan tiga izin importir untuk audit lanjutan.",
        "Warga sekitar mendesak pemeriksaan kesehatan berkala bagi anak-anak di radius satu kilometer.",
      ],
    },
    {
      slug: "jejak-kebocoran-pipa-air-bersih-di-kota-besar-mengapa-40-persen-air-hilang-sebelum-ke-warga",
      title: "Jejak Kebocoran Pipa Air Bersih: Mengapa Hingga 38 Persen Air Hilang Sebelum Sampai ke Rumah Warga",
      summary: "Analisis data 20 PDAM memperlihatkan pipa berusia setengah abad dan rendahnya investasi peremajaan menggerus akses air layak.",
      location: "Jakarta",
      format: "DEEP_DIVE",
      image: IMAGES.koridor,
      tags: ["Investigasi", "Air Bersih", "Tata Kelola"],
      readMinutes: 6,
      views: 13920,
      subheading: "Pipa tua di bawah jalan arteri yang terus ditambal",
      callout: [
        "Rata-rata tingkat kehilangan air (NRW) di 20 kota besar masih berada di kisaran 34–38 persen.",
        "Lebih dari separuh jaringan pipa sekunder berusia di atas 30 tahun.",
        "Warga di pinggiran kota terpaksa membayar air tangki hingga lima kali lipat tarif perpipaan.",
      ],
      paragraphs: [
        "Setiap hari, ratusan juta liter air yang telah diolah dengan biaya tinggi merembes hilang di bawah aspal kota-kota besar Indonesia sebelum pernah menyentuh keran pelanggan.",
        "Penelusuran dokumen audit kinerja terhadap 20 perusahaan daerah air minum menunjukkan bahwa rata-rata tingkat kehilangan air non-rekening (NRW) masih bertahan di kisaran 34 hingga 38 persen, jauh di atas standar sehat 20 persen.",
        "Selain kebocoran fisik akibat pipa besi tua yang tergerus korosi dan getaran lalu lintas berat, keterbatasan anggaran modal membuat banyak daerah hanya mampu melakukan tambal sulam darurat.",
        "Ironisnya, ketika jutaan liter air hilang di pusat kota, rumah tangga berpenghasilan rendah di kawasan pinggiran harus membeli air jeriken dengan biaya per meter kubik hingga lima kali lebih mahal.",
      ],
      quote: {
        text: "Menurunkan kebocoran sebesar 10 persen saja setara dengan membangun dua instalasi pengolahan air baru tanpa perlu mencari sumber sungai tambahan.",
        speaker: "Ir. Ratih Kusumawati",
        role: "Pakar Infrastruktur Air Perkotaan",
      },
    },
    {
      slug: "di-balik-antrean-panjang-pupuk-bersubsidi-celah-data-lahan-dan-penebusan-kios",
      title: "Di Balik Antrean Pupuk Bersubsidi: Celah Data Luas Lahan dan Praktik Penebusan Berpaket",
      summary: "Liputan di empat sentra padi menemukan ribuan petani penggarap belum tercatat akurat dalam basis data penerima.",
      location: "Indramayu",
      format: "DEEP_DIVE",
      image: IMAGES.koridor,
      tags: ["Investigasi", "Pertanian", "Subsidi"],
      readMinutes: 6,
      views: 12780,
      subheading: "Ketimpangan antara kartu penerima dan penggarap riil",
      callout: [
        "Wawancara terhadap 90 petani penggarap di empat kabupaten mengungkap 31 persen tidak memegang kartu penerima sendiri.",
        "Praktik penjualan paket wajib dengan pupuk nonsubsidi masih ditemukan di tingkat kios.",
      ],
      paragraphs: [
        "Menjelang musim tanam pertama, antrean panjang petani di depan kios penyalur pupuk bersubsidi kembali berulang di sejumlah lumbung padi Jawa dan Sumatera meskipun pemerintah menyatakan stok gudang mencukupi.",
        "Penelusuran lapangan BRH Indonesia menemukan persoalan utama bukan semata pada volume produksi pabrik, melainkan ketidaksinkronan antara data kepemilikan lahan dan identitas petani penggarap riil di lapangan.",
        "Di beberapa kecamatan, petani penyewa lahan yang tidak tercatat pada pembaruan data tahunan terpaksa menebus pupuk lewat perantara dengan selisih harga 15 hingga 25 persen di atas harga eceran tertinggi.",
        "Digitalisasi penebusan berbasis KTP dinilai menjadi langkah maju, namun pengawasan di tingkat kios dan pemutakhiran data desa setiap musim tanam tetap menjadi kunci agar subsidi tepat sasaran.",
      ],
    },
    {
      slug: "menelusuri-bisnis-pinjaman-daring-ilegal-berkedok-koperasi-simpan-pinjam",
      title: "Menelusuri Aplikasi Pinjaman Ilegal Berkedok Koperasi: Bagaimana Data Kontak Warga Diperjualbelikan",
      summary: "Investigasi digital menemukan pola kloning aplikasi yang terus berganti nama dalam hitungan hari setelah diblokir.",
      location: "Jakarta",
      format: "DEEP_DIVE",
      image: IMAGES.datacenter,
      tags: ["Investigasi", "Keamanan Digital", "Konsumen"],
      readMinutes: 7,
      views: 16450,
      subheading: "Siklus cepat aplikasi kloning dan server luar negeri",
      callout: [
        "Tim menemukan 27 berkas aplikasi berbeda yang terhubung ke empat klaster server penagihan yang sama.",
        "Izin akses kontak dan galeri tetap diminta meski tidak relevan dengan penilaian kredit.",
      ],
      paragraphs: [
        "Meski ribuan tautan pinjaman daring ilegal telah diblokir setiap tahun, keluhan warga terkait teror penagihan dan penyebaran data pribadi masih terus bermunculan dengan pola yang hampir identik.",
        "Analisis teknis terhadap 27 berkas instalasi aplikasi yang beredar melalui pesan singkat dan iklan media sosial mengungkap bahwa sebagian besar merupakan kloning antarmuka yang terhubung ke klaster server yang sama.",
        "Begitu satu nama aplikasi masuk daftar blokir, operator mengganti logo, menggunakan nama yang menyerupai koperasi simpan pinjam resmi, lalu menyebarkannya kembali dalam waktu kurang dari 72 jam.",
        "Ahli forensik digital menilai penindakan perlu difokuskan pada pelacakan aliran rekening penampung dana (payment gateway) serta penertiban jual beli rekening penampungan.",
      ],
      quote: {
        text: "Memblokir tautan aplikasi ibarat memangkas daun; selama jalur transfer dan rekening penampungnya dibiarkan, aplikasi baru akan tumbuh lagi besok.",
        speaker: "Raka Mahendra",
        role: "Analis Forensik Siber Independen",
      },
    },
    {
      slug: "audit-terbuka-proyek-penerangan-jalan-tenaga-surya-mengapa-ribuan-tiang-padam-sebelum-dua-tahun",
      title: "Mengapa Ribuan Lampu Jalan Tenaga Surya Padam Sebelum Dua Tahun? Penelusuran Spesifikasi Baterai",
      summary: "Pemeriksaan lapangan di tujuh kabupaten menemukan ketidaksesuaian kapasitas baterai dengan dokumen pengadaan.",
      location: "Garut",
      format: "DEEP_DIVE",
      image: IMAGES.plts,
      tags: ["Investigasi", "Pengadaan Publik", "Energi"],
      readMinutes: 6,
      views: 11890,
      subheading: "Pemangkasan kualitas komponen di bawah standar",
      callout: [
        "Dari 420 titik lampu jalan yang disurvei di tujuh kabupaten, 34 persen tidak menyala penuh hingga subuh.",
        "Pengujian sampel baterai menunjukkan kapasitas riil lebih rendah 30 persen dari label spesifikasi.",
      ],
      paragraphs: [
        "Proyek pengadaan penerangan jalan umum tenaga surya (PJUTS) bernilai ratusan miliar rupiah di jalan-jalan penghubung antardesa seharusnya bertahan minimal lima tahun tanpa penggantian komponen utama.",
        "Namun pengecekan lapangan BRH Indonesia di tujuh kabupaten menemukan sedikitnya sepertiga tiang lampu yang baru dipasang dua tahun terakhir sudah padam total atau hanya menyala kurang dari tiga jam selepas magrib.",
        "Pembongkaran sampel boks baterai bersama teknisi independen mengungkap penggunaan sel baterai rekondisi dengan kapasitas simpan jauh di bawah standar dokumen lelang.",
        "Minimnya anggaran pemeliharaan pascaserah terima serta absennya pengujian sampel acak oleh laboratorium independen sebelum pembayaran lunas membuka celah penyimpangan mutu.",
      ],
    },
    {
      slug: "mengurai-kemacetan-kronis-pelabuhan-penyeberangan-kapal-tua-dan-jadwal-bongkar-tidak-sinkron",
      title: "Mengurai Antrean Kronis Pelabuhan Penyeberangan: Armada Tua dan Jadwal Sandar yang Tak Sinkron",
      summary: "Analisis data operasi harian menunjukkan waktu bongkar muat di dermaga kerap melampaui batas standar hingga 40 persen.",
      location: "Merak",
      format: "DEEP_DIVE",
      image: IMAGES.pelabuhan,
      tags: ["Investigasi", "Transportasi Laut", "Logistik"],
      readMinutes: 5,
      views: 10640,
      subheading: "Beban truk kelebihan muatan melambatkan ramp door",
      paragraphs: [
        "Setiap kali volume kendaraan logistik meningkat tipis di akhir pekan atau cuaca berangin, antrean truk sepanjang beberapa kilometer nyaris selalu terjadi di akses menuju pelabuhan penyeberangan tersibuk nasional.",
        "Penelusuran jadwal operasi harian memperlihatkan bahwa persoalan tidak hanya terletak pada jumlah dermaga, melainkan pada kecepatan layanan kapal berusia tua dan ketidaksinkronan pengaturan muatan.",
        "Truk dengan beban berlebih (ODOL) sering memerlukan waktu lebih lama saat bermanuver di jembatan gerak (ramp door), memicu efek domino keterlambatan hingga 45 menit pada pelayaran berikutnya.",
        "Pengamat transportasi maritim mendorong penerapan standar kecepatan minimum kapal secara tegas serta penimbangan muatan otomatis jauh sebelum kendaraan memasuki area pelabuhan.",
      ],
    },
    {
      slug: "penelusuran-ruang-terbuka-hijau-kota-besar-selisih-data-administrasi-dan-tutupan-kanopi-riil",
      title: "Selisih Data Ruang Terbuka Hijau: Antara Klaim Administrasi dan Tutupan Kanopi di Citra Satelit",
      summary: "Pemetaan satelit di delapan kota metropolitan memperlihatkan banyak lahan hijau berubah fungsi menjadi area perkerasan.",
      location: "Jakarta",
      format: "DEEP_DIVE",
      image: IMAGES.koridor,
      tags: ["Investigasi", "Tata Kota", "Lingkungan"],
      readMinutes: 6,
      views: 12150,
      subheading: "Pulau panas perkotaan kian terasa di permukiman padat",
      callout: [
        "Analisis citra satelit 2021–2026 mencatat penyusutan tutupan kanopi pohon di enam dari delapan kota sampel.",
        "Suhu permukaan di kelurahan minim vegetasi tercatat 4,5 derajat Celsius lebih tinggi pada siang hari.",
      ],
      paragraphs: [
        "Laporan resmi banyak pemerintah kota masih mencantumkan angka luas ruang terbuka hijau mendekati target 20 persen, namun pemetaan citra satelit beresolusi tinggi menunjukkan gambaran berbeda di permukaan.",
        "Analisis BRH Indonesia bersama peneliti penginderaan jauh terhadap delapan kota metropolitan menemukan bahwa sebagian area yang dicatat sebagai ruang hijau sebenarnya telah tertutup perkerasan semen, lahan parkir, atau bangunan semipermanen.",
        "Dampaknya paling dirasakan warga di permukiman padat yang mengalami efek pulau panas perkotaan dengan suhu permukaan hingga 4,5 derajat Celsius lebih tinggi dibandingkan kawasan berkanopi rimbun.",
        "Para perencana kota menekankan perlunya audit ruang hijau berbasis tutupan kanopi hidup, bukan sekadar pewarnaan zona di peta rencana tata ruang.",
      ],
    },
    {
      slug: "menelusuri-jalur-distribusi-obat-sirup-dan-suplemen-tanpa-izin-edar-di-lokapasar",
      title: "Menelusuri Peredaran Suplemen Tanpa Izin Edar di Lokapasar: Mengapa Akun Penjual Terus Bermunculan",
      summary: "Pengujian kata kunci dan penelusuran toko daring menemukan celah moderasi otomatis yang mudah diakali penjual.",
      location: "Jakarta",
      format: "DEEP_DIVE",
      image: IMAGES.datacenter,
      tags: ["Investigasi", "Kesehatan", "E-Commerce"],
      readMinutes: 5,
      views: 10120,
      subheading: "Trik ejaan dan gambar terpotong lolos filter platform",
      paragraphs: [
        "Meskipun otoritas pengawas obat dan makanan rutin mengumumkan daftar produk berbahaya serta meminta penurunan tautan, suplemen kesehatan tanpa izin edar masih mudah ditemukan di sejumlah lokapasar besar.",
        "Pengujian pencarian yang dilakukan redaksi menemukan penjual menggunakan variasi ejaan, simbol tambahan pada judul produk, serta foto kemasan yang sengaja diburamkan untuk menghindari filter kata kunci otomatis.",
        "Ketika satu akun toko ditutup, produk yang sama muncul kembali melalui akun baru menggunakan alamat pengiriman gudang yang identik di pinggiran kota besar.",
        "Lembaga perlindungan konsumen mendorong verifikasi nomor izin edar otomatis terhubung langsung ke basis data regulator sebelum produk kategori kesehatan dapat ditayangkan.",
      ],
    },
    {
      slug: "di-balik-tingginya-biaya-servis-alat-kesehatan-rumah-sakit-daerah-ketergantungan-vendor-tunggal",
      title: "Di Balik Mahalnya Biaya Perawatan Alat Kesehatan RSUD: Ketergantungan Suku Cadang Vendor Tunggal",
      summary: "Dokumen pengadaan di lima rumah sakit daerah memperlihatkan perangkat pencitraan medis kerap mangkrak berbulan-bulan.",
      location: "Makassar",
      format: "DEEP_DIVE",
      image: IMAGES.parlemen,
      tags: ["Investigasi", "Kesehatan", "Anggaran Daerah"],
      readMinutes: 6,
      views: 9780,
      subheading: "Kontrak pembelian tanpa jaminan pemeliharaan jangka panjang",
      paragraphs: [
        "Di beberapa rumah sakit umum daerah, mesin pemindai CT-Scan dan peralatan laboratorium canggih bernilai miliaran rupiah terpaksa berhenti beroperasi berbulan-bulan hanya karena kerusakan satu modul sensor.",
        "Penelusuran dokumen pengadaan di lima RSUD menunjukkan bahwa sebagian besar kontrak pembelian alat kesehatan pada masa lalu tidak menyertakan klausul garansi purnajual multi-tahun maupun ketersediaan suku cadang dengan harga terukur.",
        "Akibatnya, saat masa garansi satu tahun berakhir, rumah sakit terjebak pada ketergantungan teknisi dan suku cadang vendor tunggal dengan biaya perbaikan yang melampaui pagu pemeliharaan tahunan.",
        "Kementerian Kesehatan kini mulai mendorong skema pengadaan berbasis biaya kepemilikan total (total cost of ownership) agar keandalan layanan pasien tidak terputus.",
      ],
    },
    {
      slug: "peta-kerentanan-jembatan-kabupaten-di-jalur-logistik-desa-ribuan-titik-butuh-audit-struktur",
      title: "Peta Kerentanan Jembatan Kabupaten di Jalur Logistik Desa: Ratusan Titik Butuh Audit Struktur",
      summary: "Beban truk tambang dan perkebunan yang melintasi jalan kelas III mempercepat kerusakan jembatan penghubung antarkecamatan.",
      location: "Palembang",
      format: "DEEP_DIVE",
      image: IMAGES.koridor,
      tags: ["Investigasi", "Infrastruktur", "Keselamatan"],
      readMinutes: 6,
      views: 11050,
      subheading: "Keterbatasan anggaran pemeliharaan rutin daerah",
      paragraphs: [
        "Runtuhnya beberapa jembatan penghubung antarkecamatan dalam dua tahun terakhir memperlihatkan masalah laten yang jarang tersorot: menumpuknya beban pemeliharaan jembatan tua di bawah kewenangan pemerintah kabupaten.",
        "Data inventarisasi kondisi jalan daerah menunjukkan ratusan jembatan rangka baja berusia lebih dari 25 tahun di jalur logistik pertanian dan perkebunan kini memikul beban truk yang jauh melampaui batas tonase desain awalnya.",
        "Keterbatasan anggaran pemeliharaan rutin membuat pemeriksaan struktur berkala kerap tertunda hingga kerusakan terlihat jelas pada pondasi atau lantai jembatan.",
        "Pakar teknik sipil menyarankan pembentukan sistem pemeringkatan risiko jembatan nasional berbasis inspeksi rutin agar dana bantuan pusat dapat diprioritaskan pada titik paling kritis.",
      ],
    },
  ],

  Opini: [
    {
      slug: "opini-mengukur-keberhasilan-transportasi-publik-dari-waktu-tempuh-bukan-panjang-aspal",
      title: "Mengukur Keberhasilan Kota dari Waktu Tempuh Angkutan Umum, Bukan Panjang Aspal Baru",
      summary: "Pelebaran jalan raya berulang kali terbukti hanya mengundang kemacetan baru; kota yang sehat memprioritaskan efisiensi ruang gerak warga.",
      location: "Jakarta",
      format: "OPINION",
      image: IMAGES.jakarta,
      tags: ["Opini", "Tata Kota", "Transportasi"],
      readMinutes: 4,
      views: 9120,
      subheading: "Jebakan pelebaran jalan yang tak pernah selesai",
      paragraphs: [
        "Selama beberapa dekade, jawaban paling populer atas kemacetan di kota-kota besar kita hampir selalu seragam: melebarkan ruas jalan, membangun jalan layang baru, atau menambah kapasitas parkir di pusat bisnis.",
        "Padahal pengalaman berbagai kota metropolitan di dunia menunjukkan fenomena permintaan terinduksi: setiap tambahan ruang aspal bagi mobil pribadi akan kembali penuh dalam hitungan beberapa tahun.",
        "Sudah saatnya indikator keberhasilan mobilitas kota digeser dari berapa kilometer jalan baru yang dibangun menjadi seberapa cepat, aman, dan terjangkau warga dapat mencapai tempat kerja dengan angkutan umum serta berjalan kaki.",
        "Investasi pada trotoar teduh, jadwal bus yang pasti, dan tarif terintegrasi mungkin tidak semegah peresmian jalan layang, tetapi dampaknya langsung mengembalikan dua jam hidup warga setiap hari.",
      ],
      quote: {
        text: "Kota maju bukanlah kota tempat orang miskin mampu membeli mobil, melainkan kota tempat orang kaya memilih naik angkutan umum.",
        speaker: "Catatan Kolom BRH",
        role: "Rubrik Opini Perkotaan",
      },
    },
    {
      slug: "opini-transisi-energi-yang-adil-harus-dimulai-dari-keterbukaan-tarif-dan-data-jaringan",
      title: "Transisi Energi yang Adil Harus Dimulai dari Keterbukaan Data Jaringan Listrik",
      summary: "Tanpa transparansi kapasitas gardu dan skema jual beli listrik bersih, investasi energi terbarukan akan terus berjalan lambat.",
      location: "Jakarta",
      format: "OPINION",
      image: IMAGES.plts,
      tags: ["Opini", "Energi Bersih", "Kebijakan"],
      readMinutes: 4,
      views: 7840,
      subheading: "Mengakhiri ketidakpastian bagi pengembang lokal",
      paragraphs: [
        "Target bauran energi bersih sering terdengar ambisius di panggung konferensi, namun tersendat ketika berhadapan dengan realitas teknis di tingkat gardu induk dan kontrak jual beli listrik.",
        "Salah satu hambatan terbesar yang jarang dibahas secara terbuka adalah asimetri informasi mengenai kapasitas serap jaringan transmisi di tiap wilayah.",
        "Jika peta kapasitas gardu dan jadwal penguatan transmisi dibuka secara berkala kepada publik dan pelaku industri, pengembang pembangkit surya, angin, maupun mikrohidro dapat merencanakan lokasi investasi secara jauh lebih efisien.",
        "Keterbukaan data bukan ancaman bagi keandalan sistem kelistrikan; justru itulah prasyarat agar transisi energi berlangsung murah, terukur, dan dipercaya investor maupun konsumen.",
      ],
    },
    {
      slug: "opini-mengapa-literasi-data-harus-menjadi-pelajaran-dasar-di-sekolah-menengah",
      title: "Mengapa Literasi Data dan Statistik Dasar Harus Menjadi Kecakapan Wajib di Sekolah Menengah",
      summary: "Di tengah banjir grafik media sosial dan klaim angka sepihak, kemampuan membaca konteks data sama pentingnya dengan membaca teks.",
      location: "Yogyakarta",
      format: "OPINION",
      image: IMAGES.datacenter,
      tags: ["Opini", "Pendidikan", "Literasi Digital"],
      readMinutes: 4,
      views: 8390,
      subheading: "Melatih nalar kritis terhadap angka dan grafik",
      paragraphs: [
        "Setiap hari, masyarakat disuguhi puluhan potongan grafik, persentase pertumbuhan, dan hasil jajak pendapat yang beredar cepat di layar ponsel tanpa penjelasan metodologi.",
        "Tanpa bekal literasi data yang memadai, grafik dengan sumbu yang dipotong atau sampel yang bias sangat mudah membentuk kesimpulan publik yang keliru.",
        "Pendidikan sekolah menengah perlu menggeser pembelajaran statistika dari sekadar menghafal rumus hitung manual menjadi kemampuan praktis mempertanyakan sumber data, ukuran sampel, serta perbedaan antara korelasi dan sebab-akibat.",
        "Warga yang melek data adalah pertahanan terbaik sebuah demokrasi di era kecerdasan buatan dan informasi serba instan.",
      ],
    },
    {
      slug: "opini-pasar-tradisional-bukan-peninggalan-masa-lalu-melainkan-infrastruktur-ketahanan-kota",
      title: "Pasar Tradisional Bukan Peninggalan Masa Lalu, Melainkan Infrastruktur Ketahanan Pangan Kota",
      summary: "Revitalisasi pasar rakyat yang bersih, terang, dan terhubung logistik petani menjaga stabilitas harga sekaligus denyut ekonomi warga.",
      location: "Bandung",
      format: "OPINION",
      image: IMAGES.koridor,
      tags: ["Opini", "Ekonomi Rakyat", "Pangan"],
      readMinutes: 3,
      views: 7210,
      subheading: "Menata tanpa meminggirkan pedagang lama",
      paragraphs: [
        "Di banyak kota, pasar tradisional kerap dipandang sebagai ruang kumuh yang harus digeser oleh pusat perbelanjaan modern atau dibiarkan kalah bersaing oleh rantai ritel berjaringan.",
        "Pandangan tersebut melupakan peran vital pasar rakyat sebagai saluran terpendek yang menghubungkan hasil panen petani sekitar dengan dapur jutaan keluarga perkotaan setiap pagi.",
        "Revitalisasi pasar seharusnya berfokus pada sanitasi, pencahayaan alami, pengelolaan sampah organik, dan kepastian sewa kios yang terjangkau—bukan mengubahnya menjadi bangunan beton mahal yang justru membuat pedagang lama tersingkir.",
        "Ketika pasar rakyat dikelola secara modern namun tetap inklusif, ia menjadi benteng ekonomi lokal sekaligus ruang perjumpaan sosial yang menghidupkan kota.",
      ],
    },
    {
      slug: "opini-bahaya-mengukur-inovasi-pemerintah-dari-jumlah-aplikasi-yang-diluncurkan",
      title: "Bahaya Mengukur Inovasi Birokrasi dari Jumlah Aplikasi Baru yang Diluncurkan",
      summary: "Warga tidak membutuhkan puluhan aplikasi terpisah dengan akun berbeda; yang dibutuhkan adalah satu layanan yang cepat dan tuntas.",
      location: "Jakarta",
      format: "OPINION",
      image: IMAGES.parlemen,
      tags: ["Opini", "Birokrasi", "Teknologi Publik"],
      readMinutes: 4,
      views: 10450,
      subheading: "Saatnya konsolidasi dan keberpihakan pada pengguna",
      paragraphs: [
        "Dalam beberapa tahun terakhir, peluncuran aplikasi ponsel baru seolah menjadi simbol wajib keberhasilan reformasi birokrasi di berbagai instansi pusat maupun daerah.",
        "Namun bagi warga sebagai pengguna akhir, menjamurnya ratusan aplikasi terpisah justru menciptakan beban baru: memori ponsel penuh, registrasi berulang, serta data kependudukan yang tetap harus difotokopi saat datang ke loket.",
        "Transformasi digital pemerintahan seharusnya diukur dari seberapa banyak formulir yang berhasil dihapus dan seberapa singkat waktu penyelesaian urusan warga, bukan dari banyaknya ikon aplikasi yang dirilis.",
        "Konsolidasi layanan dalam portal terpadu berbasis pertukaran data antarinstansi memang kurang gemerlap secara seremonial, tetapi jauh lebih bermakna bagi pelayanan publik.",
      ],
      quote: {
        text: "Aplikasi terbaik bagi layanan publik sering kali adalah sistem di belakang layar yang membuat warga tidak perlu lagi mengunduh aplikasi tambahan.",
        speaker: "Redaksi Kolom Kebijakan",
        role: "BRH Indonesia",
      },
    },
    {
      slug: "opini-hilirisasi-bukan-hanya-soal-tambang-tetapi-juga-pangan-dan-kelautan",
      title: "Hilirisasi Bukan Hanya Soal Tambang, Melainkan Juga Pangan, Rempah, dan Kelautan",
      summary: "Industrialisasi berbasis sumber daya terbarukan mampu menyerap tenaga kerja lebih luas dan merata di daerah pesisir serta pedesaan.",
      location: "Makassar",
      format: "OPINION",
      image: IMAGES.pelabuhan,
      tags: ["Opini", "Ekonomi", "Hilirisasi"],
      readMinutes: 4,
      views: 8160,
      subheading: "Memperluas dampak nilai tambah ke sektor padat karya",
      paragraphs: [
        "Diskusi mengenai hilirisasi industri di ruang publik kita kerap didominasi oleh proyek smelter mineral bernilai investasi raksasa yang bersifat padat modal.",
        "Padahal Indonesia memiliki keunggulan komparatif luar biasa pada komoditas terbarukan seperti rumput laut, kakao, kopi, rempah, perikanan tangkap, dan hasil hutan bukan kayu yang melibatkan puluhan juta keluarga.",
        "Membangun fasilitas pengolahan skala menengah di dekat sentra produksi—lengkap dengan rantai dingin, standar mutu laboratorium, dan akses pembiayaan koperasi—akan menyebarkan nilai tambah ekonomi secara jauh lebih merata.",
        "Hilirisasi yang seimbang antara industri berat dan agro-maritim akan membuat pertumbuhan ekonomi nasional lebih tahan guncangan sekaligus inklusif.",
      ],
    },
    {
      slug: "opini-mengembalikan-budaya-berjalan-kaki-di-iklim-tropis-mulai-dari-pohon-peneduh",
      title: "Mengembalikan Budaya Berjalan Kaki di Kota Tropis Dimulai dari Pohon Peneduh, Bukan Slogan",
      summary: "Trotoar lebar tanpa tajuk pohon dan penyeberangan aman hanya menjadi dekorasi beton di bawah terik matahari siang.",
      location: "Surabaya",
      format: "OPINION",
      image: IMAGES.koridor,
      tags: ["Opini", "Tata Kota", "Iklim Tropis"],
      readMinutes: 3,
      views: 7530,
      subheading: "Desain ruang jalan yang menghormati iklim lokal",
      paragraphs: [
        "Sering kali muncul anggapan bahwa masyarakat Indonesia malas berjalan kaki karena cuaca tropis yang panas dan lembap. Padahal persoalan sesungguhnya jauh lebih konkret: desain jalan kita jarang memberi perlindungan bagi pejalan kaki.",
        "Trotoar yang terputus oleh jalan masuk ruko, permukaan licin saat hujan, tidak adanya kanopi atau pohon peneduh, serta lampu penyeberangan yang tidak dipatuhi membuat perjalanan 500 meter terasa melelahkan dan berisiko.",
        "Pengalaman sejumlah koridor hijau di Singapura, Surabaya, hingga beberapa ruas Jakarta membuktikan bahwa begitu jalur pejalan kaki teduh, rata, dan tersambung ke halte, warga dengan sendirinya memilih berjalan kaki.",
        "Menanam pohon peneduh berakar aman dan menertibkan fungsi trotoar adalah kebijakan kesehatan masyarakat sekaligus mitigasi panas kota yang paling murah.",
      ],
    },
    {
      slug: "opini-keamanan-siber-umkm-titik-lemah-yang-terlupakan-dalam-ekonomi-digital",
      title: "Keamanan Siber UMKM: Titik Lemah yang Terlupakan di Tengah Pesatnya Ekonomi Digital",
      summary: "Saat jutaan usaha kecil beralih ke pembayaran dan pembukuan daring, perlindungan terhadap peretasan akun masih minim pendampingan.",
      location: "Jakarta",
      format: "OPINION",
      image: IMAGES.datacenter,
      tags: ["Opini", "UMKM", "Keamanan Siber"],
      readMinutes: 3,
      views: 6980,
      subheading: "Edukasi praktis lebih mendesak daripada jargon teknis",
      paragraphs: [
        "Kita patut merayakan cepatnya jutaan pelaku usaha mikro dan kecil mengadopsi pembayaran QR, pemasaran media sosial, dan aplikasi kasir berbasis awan dalam lima tahun terakhir.",
        "Namun di balik lonjakan transaksi digital tersebut, literasi keamanan akun masih tertinggal jauh. Banyak pemilik toko masih memakai kata sandi yang sama di berbagai layanan atau mudah terjebak tautan palsu berkedok pembaruan rekening.",
        "Satu insiden pengambilalihan akun media sosial atau saldo dompet usaha dapat melumpuhkan modal kerja keluarga yang dikumpulkan bertahun-tahun.",
        "Platform teknologi, perbankan, dan dinas koperasi perlu menyediakan panduan keamanan berbahasa sederhana serta jalur pemulihan akun darurat yang cepat bagi pelaku usaha kecil.",
      ],
    },
    {
      slug: "opini-anggaran-daerah-terbuka-adalah-awal-bukan-akhir-dari-pengawasan-publik",
      title: "Anggaran Daerah Terbuka Adalah Awal, Bukan Akhir dari Pengawasan Publik",
      summary: "Publikasi data APBD dalam format terbuka perlu diikuti jurnalisme data lokal dan forum musyawarah warga yang bermakna.",
      location: "Semarang",
      format: "OPINION",
      image: IMAGES.parlemen,
      tags: ["Opini", "APBD", "Transparansi"],
      readMinutes: 4,
      views: 6420,
      subheading: "Menghubungkan tabel anggaran dengan layanan sehari-hari",
      paragraphs: [
        "Kewajiban mempublikasikan realisasi belanja layanan dasar daerah dalam format data terbuka merupakan langkah penting dalam sejarah tata kelola fiskal Indonesia.",
        "Akan tetapi, merilis ratusan ribu baris tabel anggaran di situs pemerintah tidak otomatis memperbaiki ruang kelas yang bocor atau mempercepat pasokan obat di puskesmas.",
        "Data terbuka baru bertenaga ketika diterjemahkan oleh jurnalis lokal, akademisi kampus daerah, dan kelompok warga menjadi pertanyaan konkret mengenai kualitas hasil belanja publik.",
        "Transparansi adalah pintu masuk; akuntabilitas nyata hanya lahir ketika ada keberanian untuk menindaklanjuti temuan warga dalam siklus penganggaran berikutnya.",
      ],
    },
    {
      slug: "opini-merawat-ekosistem-media-lokal-yang-sehat-di-tengah-dominasi-algoritma",
      title: "Merawat Ekosistem Media Lokal yang Sehat di Tengah Dominasi Algoritma Platform",
      summary: "Ketika informasi daerah hanya bergantung pada konten viral, persoalan warga yang kompleks kehilangan ruang pengawalan.",
      location: "Jakarta",
      format: "OPINION",
      image: IMAGES.parlemen,
      tags: ["Opini", "Media", "Jurnalisme"],
      readMinutes: 4,
      views: 7110,
      subheading: "Liputan daerah adalah fondasi informasi nasional",
      paragraphs: [
        "Perubahan algoritma distribusi konten membuat banyak media daerah menghadapi dilema berat: mengejar judul sensasional demi trafik cepat atau mempertahankan liputan kebijakan lokal yang membutuhkan waktu verifikasi lebih panjang.",
        "Padahal sebagian besar keputusan yang paling langsung menyentuh kehidupan warga—mulai dari tarif air bersih, zonasi sekolah, perbaikan jalan desa, hingga pengawasan lingkungan—berlangsung di tingkat kabupaten dan kota.",
        "Jika media lokal melemah, masyarakat kehilangan mata dan telinga independen yang mengawal jalannya pemerintahan sehari-hari.",
        "Dukungan pembaca terhadap jurnalisme bermutu, diversifikasi model bisnis redaksi, serta kemitraan yang adil dengan platform digital menjadi pekerjaan rumah bersama yang tak bisa ditunda.",
      ],
    },
  ],
};

async function main() {
  loadEnvLocal();

  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;

  if (!url || !authToken) {
    throw new Error("TURSO_DATABASE_URL dan TURSO_AUTH_TOKEN belum diatur di .env.local");
  }

  const client = createClient({ url, authToken });

  // 1. Find author (prefer SUPER_ADMIN, fallback to any active EditorAccount)
  const authorRes = await client.execute(`
    SELECT "id", "name", "role" FROM "EditorAccount"
    WHERE "active" = 1
    ORDER BY CASE "role"
      WHEN 'SUPER_ADMIN' THEN 1
      WHEN 'CHIEF_EDITOR' THEN 2
      WHEN 'MANAGING_EDITOR' THEN 3
      ELSE 4
    END
    LIMIT 1
  `);

  if (authorRes.rows.length === 0) {
    throw new Error("Tidak ada EditorAccount aktif. Jalankan npm run db:bootstrap terlebih dahulu.");
  }

  const authorId = String(authorRes.rows[0].id);

  // 2. Inspect existing articles per category and existing slugs
  const existingRes = await client.execute(`SELECT "id", "slug", "category" FROM "Article"`);
  const existingSlugs = new Set(existingRes.rows.map((r) => String(r.slug)));
  const countsByCategory = new Map();
  for (const row of existingRes.rows) {
    const cat = String(row.category);
    countsByCategory.set(cat, (countsByCategory.get(cat) ?? 0) + 1);
  }

  const categories = Object.keys(PLACEHOLDER_CATALOG);
  // Base timestamp: 2026-12-06 11:30:00+07:00, stepping back in staggered intervals
  const baseTimeMs = new Date("2026-12-06T11:30:00+07:00").getTime();

  let insertedTotal = 0;

  for (let catIdx = 0; catIdx < categories.length; catIdx += 1) {
    const category = categories[catIdx];
    const currentCount = countsByCategory.get(category) ?? 0;
    let needed = Math.max(0, TARGET_PER_CATEGORY - currentCount);

    if (needed === 0) {
      console.log(`• ${category}: sudah ${currentCount} artikel (>= ${TARGET_PER_CATEGORY}), dilewati.`);
      continue;
    }

    const candidates = PLACEHOLDER_CATALOG[category];
    let insertedForCat = 0;

    for (let i = 0; i < candidates.length && needed > 0; i += 1) {
      const item = candidates[i];
      if (existingSlugs.has(item.slug)) continue;

      const catKey = category.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const id = `art-ph-${catKey}-${String(i + 1).padStart(2, "0")}`;
      const blocks = buildBlocks(item, id);
      const content = buildPlainContent(item);

      // Interleave timestamps across categories so homepage/latest feed is well-mixed
      const offsetMinutes = (i * categories.length + catIdx) * 47 + 20;
      const publishedIso = new Date(baseTimeMs - offsetMinutes * 60 * 1000).toISOString();

      await client.execute({
        sql: `
          INSERT INTO "Article" (
            "id", "slug", "title", "summary", "content", "blocksJson",
            "category", "format", "status", "isLead", "isBreaking",
            "coverImage", "coverCaption", "coverCredit", "tagsJson",
            "location", "readMinutes", "views", "authorId", "reviewedById",
            "publishedAt", "createdAt", "updatedAt"
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PUBLISHED', 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        args: [
          id,
          item.slug,
          item.title,
          item.summary,
          content,
          JSON.stringify(blocks),
          category,
          item.format,
          i === 0 && catIdx < 3 ? 1 : 0,
          item.image.src,
          item.image.caption,
          item.image.credit,
          JSON.stringify(item.tags),
          item.location,
          item.readMinutes,
          item.views,
          authorId,
          authorId,
          publishedIso,
          publishedIso,
          publishedIso,
        ],
      });

      existingSlugs.add(item.slug);
      insertedForCat += 1;
      insertedTotal += 1;
      needed -= 1;
    }

    console.log(
      `✓ ${category}: menambahkan ${insertedForCat} artikel (total sekarang ${currentCount + insertedForCat}).`,
    );
  }

  console.log(`\nSelesai! Total artikel baru yang ditambahkan: ${insertedTotal}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
