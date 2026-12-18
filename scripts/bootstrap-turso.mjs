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

function slugify(input) {
  return String(input || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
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

const DEFAULT_CATEGORIES = [
  { id: "cat-nasional", slug: "nasional", name: "Nasional", description: "Berita kebijakan publik, pemerintahan, hukum, dan peristiwa utama tingkat nasional.", accentColor: "#bf091c", sortOrder: 1 },
  { id: "cat-ekonomi", slug: "ekonomi", name: "Ekonomi", description: "Perkembangan bisnis, pasar keuangan, UMKM, logistik, dan kebijakan fiskal.", accentColor: "#0f766e", sortOrder: 2 },
  { id: "cat-teknologi", slug: "teknologi", name: "Teknologi", description: "Inovasi digital, kecerdasan buatan, keamanan siber, dan ekosistem teknologi.", accentColor: "#1d4ed8", sortOrder: 3 },
  { id: "cat-kota-daerah", slug: "kota-daerah", name: "Kota & Daerah", description: "Liputan daerah, tata kota, transportasi publik, dan layanan warga di seluruh Indonesia.", accentColor: "#b45309", sortOrder: 4 },
  { id: "cat-global", slug: "global", name: "Global", description: "Dinamika kawasan ASEAN, geopolitik dunia, dan ekonomi internasional.", accentColor: "#4338ca", sortOrder: 5 },
  { id: "cat-investigasi", slug: "investigasi", name: "Investigasi", description: "Liputan mendalam berbasis data lapangan, dokumen resmi, dan penelusuran panjang.", accentColor: "#991b1b", sortOrder: 6 },
  { id: "cat-opini", slug: "opini", name: "Opini", description: "Esai, kolom pakar, dan sudut pandang redaksi mengenai isu strategis publik.", accentColor: "#334155", sortOrder: 7 },
];

const DEFAULT_LOCATIONS = [
  { name: "Jakarta", province: "DKI Jakarta", sortOrder: 1 },
  { name: "Surabaya", province: "Jawa Timur", sortOrder: 2 },
  { name: "Bandung", province: "Jawa Barat", sortOrder: 3 },
  { name: "Semarang", province: "Jawa Tengah", sortOrder: 4 },
  { name: "Yogyakarta", province: "DI Yogyakarta", sortOrder: 5 },
  { name: "Medan", province: "Sumatera Utara", sortOrder: 6 },
  { name: "Makassar", province: "Sulawesi Selatan", sortOrder: 7 },
  { name: "Denpasar", province: "Bali", sortOrder: 8 },
  { name: "Batam", province: "Kepulauan Riau", sortOrder: 9 },
  { name: "Nusantara", province: "Kalimantan Timur", sortOrder: 10 },
  { name: "Purwakarta", province: "Jawa Barat", sortOrder: 11 },
  { name: "Singapura", province: "Internasional", sortOrder: 12 },
];

const DEFAULT_STATIC_PAGES = [
  {
    id: "pg-tentang",
    slug: "tentang",
    title: "About Us — BRH Indonesia",
    summary:
      "Beyond Information, Towards Understanding.\nTempat kita membaca peristiwa, memahami dunia.",
    seoTitle: "About Us",
    seoDescription:
      "BRH Indonesia adalah jejaring media dan pengetahuan digital multiplatform — Beyond Information, Towards Understanding. Tempat kita membaca peristiwa, memahami dunia.",
    contentHtml: [
      `<p>BRH Indonesia adalah jejaring media dan pengetahuan digital multiplatform (<em>integrated digital media and knowledge network</em>) yang menyajikan berita strategis, analisis mendalam, wawancara eksklusif, serta perspektif kredibel seputar politik, ekonomi, bisnis, geopolitik, sosial-budaya, dan disrupsi teknologi.</p>`,
      `<p>Di tengah lanskap media yang kian bising, BRH Indonesia menggabungkan standar jurnalisme profesional, kedalaman riset, teknologi digital, dan jejaring intelektual kelas atas. Kami menjawab kebutuhan publik dan para pengambil keputusan modern: bukan sekadar mengetahui apa yang terjadi, melainkan memahami mengapa peristiwa itu terjadi, apa implikasi strategisnya, dan ke mana arah perubahannya.</p>`,
      `<h2>OUR STORY</h2>`,
      `<h3>A New Media Network, Built on Decades of Experience</h3>`,
      `<p>Revolusi digital menghadirkan kelimpahan informasi yang belum pernah terjadi sebelumnya, namun sekaligus menciptakan paradoks besar di industri media: kecepatan kerap menyingkirkan akurasi, dan sensasi mengalahkan substansi.</p>`,
      `<blockquote><p>Information is abundant. Understanding is scarce.</p></blockquote>`,
      `<p>BRH Indonesia hadir untuk menjawab celah pasar dan kebutuhan intelektual tersebut sebagai model media generasi baru. Jejaring ini didirikan oleh <strong>Budi Rahman Hakim, Ph.D.</strong>—jurnalis senior, eksekutif industri media, akademisi, dan penulis dengan rekam jejak lebih dari seperempat abad di dunia pers nasional.</p>`,
      `<p>Memulai karier sebagai wartawan pada tahun 2000, ia menguasai seluruh spektrum operasional dan bisnis media—mulai dari redaktur, general manager, pimpinan perusahaan, hingga direktur di lingkungan Rakyat Merdeka Media Group (yang tumbuh dalam ekosistem Jawa Pos Group). Di level organisasi profesi, ia mengemban amanah sebagai Bendahara Umum Persatuan Wartawan Indonesia (PWI) Pusat selama dua periode. Hingga kini, ia tetap aktif sebagai wartawan senior Rakyat Merdeka sekaligus akademisi di UIN Syarif Hidayatullah Jakarta, peneliti, dan penulis.</p>`,
      `<p>Kombinasi pengalaman dari ruang redaksi, ruang direksi, hingga mimbar akademik melahirkan fondasi strategis BRH Indonesia: sebuah institusi media modern yang tidak sekadar mengulang model bisnis lama, melainkan memadukan disiplin jurnalistik, efisiensi teknologi, dan keberlanjutan komersial dalam satu ekosistem yang bernilai tinggi.</p>`,
      `<blockquote><p>Rooted in Journalism. Powered by Knowledge. Driven by Innovation.</p></blockquote>`,
      `<h2>OUR AUDIENCE</h2>`,
      `<h3>Connecting the Thinking Generation</h3>`,
      `<p>BRH Indonesia menjangkau segmen audiens bernilai tinggi (<em>high-value audience</em>) yang tidak dibatasi oleh demografi usia, melainkan disatukan oleh ketajaman nalar, daya pengaruh, dan kesadaran terhadap perubahan global. Kami menyebut mereka <strong>The Thinking Generation</strong>.</p>`,
      `<p>Mereka adalah para pengambil keputusan, pengusaha, eksekutif profesional, pembuat kebijakan, akademisi, pemimpin komunitas, mahasiswa unggulan, hingga diaspora Indonesia. Mereka bukan sekadar konsumen konten viral; mereka adalah kelompok kritis yang membutuhkan konteks jernih mengenai dinamika kekuasaan, arah ekonomi, inovasi teknologi, serta implikasi kebijakan bagi bisnis dan kehidupan mereka.</p>`,
      `<p>Bagi BRH Indonesia, pengetahuan tidak boleh terisolasi di menara gading. Kami mengemas isu-isu kompleks menjadi narasi yang jernih, relevan, dan strategis—mempertemukan kedalaman substansi dengan kemudahan akses bagi publik luas.</p>`,
      `<h2>OUR ECOSYSTEM</h2>`,
      `<h3>One Media Network. Multiple Platforms. Scalable Impact.</h3>`,
      `<p>Menjawab pola konsumsi audiens modern yang lintas medium, BRH Indonesia beroperasi dengan model digital-first, multiplatform, dan network-driven. Seluruh distribusi terintegrasi secara sinergis melalui <a href="https://brhindonesia.com">brhindonesia.com</a>, YouTube, Facebook, Instagram, dan TikTok dalam satu identitas editorial yang solid.</p>`,
      `<p>Melalui brhindonesia.com, kami menghadirkan kurasi berita strategis, analisis kebijakan, opini pakar, dan laporan mendalam yang terstruktur. Sementara itu, kekuatan audiovisual kami dibangun di atas tiga pilar kekayaan intelektual (<em>intellectual property</em>):</p>`,
      `<ul><li><strong>BRH DIALOG:</strong> Forum percakapan mendalam bersama tokoh publik, pemimpin bisnis, akademisi, dan pengambil kebijakan untuk membedah agenda strategis Indonesia dan dunia.</li><li><strong>BRH INSIGHT:</strong> Pembacaan tajam dan analisis kritis berbasis data serta konteks terhadap dinamika aktual, ekonomi-politik, dan kebijakan publik.</li><li><strong>BRH WISDOM:</strong> Ruang refleksi mengenai kepemimpinan, etika, nilai kemanusiaan, dan kebijaksanaan dalam menavigasi kompleksitas zaman modern.</li></ul>`,
      `<p>Ekosistem ini dirancang untuk bertumbuh secara terukur melalui jaringan kontributor, komunitas kreator, newsletter eksekutif, laporan khusus, forum publik, riset kolaboratif, hingga pengembangan produk pengetahuan.</p>`,
      `<h2>OUR EDITORIAL COMMITMENT</h2>`,
      `<h3>Credibility Before Popularity</h3>`,
      `<p>Dalam ekonomi atensi yang sering mengorbankan kualitas demi trafik sesaat, BRH Indonesia menempatkan kepercayaan (<em>trust equity</em>) sebagai aset paling bernilai—baik bagi pembaca maupun bagi mitra bisnis kami.</p>`,
      `<p>Kami menerapkan disiplin verifikasi, independensi redaksi, pemisahan tegas antara fakta dan opini, serta keberimbangan sudut pandang. Bagi kami, ketajaman analisis harus berjalan seiring dengan kejernihan, dan sikap kritis tetap berpijak pada etika serta solusi.</p>`,
      `<p>Standar editorial yang tinggi ini sekaligus menjadi jaminan <em>brand safety</em> terbaik di ruang digital. Kami memanfaatkan kecerdasan buatan dan teknologi modern untuk meningkatkan produktivitas serta presisi distribusi, namun integritas jurnalistik, kendali redaksional, dan penghormatan terhadap martabat manusia tetap menjadi fondasi utama kami.</p>`,
      `<h2>OUR BUSINESS VISION &amp; PARTNERSHIP</h2>`,
      `<h3>Building a Sustainable, Partner-Ready Media Ecosystem</h3>`,
      `<p>Di BRH Indonesia, misi sosial dan kinerja bisnis yang sehat adalah dua pilar yang saling menguatkan. Kami memahami bahwa daya saing media masa depan tidak lagi ditentukan oleh <em>vanity metrics</em> semata, melainkan oleh kualitas audiens, kredibilitas merek, kekuatan komunitas, serta kepemilikan kekayaan intelektual (IP) yang relevan.</p>`,
      `<p>Dengan struktur operasional yang ramping (<em>lean</em>), adaptif, dan berbasis kolaborasi jejaring pakar serta kreator, BRH Indonesia menghadirkan kapasitas produksi yang efisien dengan dampak komunikasi yang terukur. Kami membuka ruang kemitraan strategis bagi korporasi, institusi, merek, dan pengambil keputusan melalui berbagai skema kolaborasi bernilai tinggi:</p>`,
      `<ul><li><strong>Integrated Multiplatform Campaigns &amp; Sponsorship:</strong> Penempatan merek yang selaras dengan audiens pengambil keputusan di lingkungan konten yang kredibel dan aman (<em>brand-safe</em>).</li><li><strong>Executive Storytelling &amp; Thought Leadership:</strong> Produksi konten audiovisual, wawancara tematik, dan publikasi analisis untuk memperkuat reputasi serta otoritas mitra di ruang publik.</li><li><strong>Strategic Forums &amp; Knowledge Products:</strong> Penyelenggaraan diskusi publik, forum bisnis-kebijakan, laporan khusus, hingga riset kolaboratif yang berdampak langsung.</li></ul>`,
      `<p>Kami memilih bermitra dengan pihak-pihak yang menghargai integritas editorial, mengutamakan kualitas jangkauan, dan memiliki visi bersama untuk menghasilkan nilai ekonomi sekaligus kontribusi sosial jangka panjang.</p>`,
      `<blockquote><p>Creating Value. Building Trust. Making Impact.</p></blockquote>`,
      `<h2>OUR VISION</h2>`,
      `<h3>A More Informed, Thoughtful, and Humane Society</h3>`,
      `<p>BRH Indonesia bercita-cita menjadi jejaring media dan pengetahuan digital yang kredibel, berpengaruh, inovatif, dan berkelanjutan—tumbuh dari Indonesia, diperhitungkan di tingkat global.</p>`,
      `<p>Kami membayangkan Indonesia yang tidak sekadar menjadi pasar konsumsi informasi dunia, tetapi produsen gagasan, pengetahuan, dan kepemimpinan pemikiran. Sebuah bangsa yang kemajuannya tidak hanya tercermin dari angka pertumbuhan ekonomi dan adopsi teknologi, melainkan juga dari mutu percakapan publik, kematangan demokrasi, dan kesejahteraan warganya.</p>`,
      `<p>Kepercayaan adalah investasi jangka panjang yang ditempa melalui konsistensi dan integritas. Sebab masyarakat yang memahami dunianya memiliki peluang terbesar untuk memenangkan masa depannya—dan bangsa yang jernih membaca persoalannya akan selalu menemukan jalan menuju kemajuan.</p>`,
    ].join(""),
    isSystem: 1,
    showInFooter: 1,
  },
  {
    id: "pg-pedoman-media-siber",
    slug: "pedoman-media-siber",
    title: "Pedoman Pemberitaan Media Siber",
    summary: "Pedoman operasional pemberitaan BRH Indonesia mengacu pada Peraturan Dewan Pers Nomor 1/Peraturan-DP/III/2012.",
    contentHtml: `<p>Kemerdekaan berpendapat, kemerdekaan berekspresi, dan kemerdekaan pers adalah hak asasi manusia yang dilindungi Pancasila, Undang-Undang Dasar 1945, dan Deklarasi Universal Hak Asasi Manusia PBB. BRH Indonesia tunduk dan berpedoman penuh pada <strong>Undang-Undang Nomor 40 Tahun 1999 tentang Pers</strong> serta <strong>Pedoman Pemberitaan Media Siber Dewan Pers</strong>.</p><h2>1. Verifikasi dan Keberimbangan Berita</h2><p>Pada prinsipnya setiap berita wajib melalui verifikasi. Berita yang dapat merugikan pihak lain memerlukan verifikasi pada berita yang sama untuk memenuhi prinsip akurasi dan keberimbangan.</p><h2>2. Ralat, Koreksi, dan Hak Jawab</h2><p>Ralat, koreksi, dan hak jawab merujuk pada UU Pers, Kode Etik Jurnalistik, dan Pedoman Hak Jawab Dewan Pers. Ralat, koreksi, dan/atau hak jawab wajib ditautkan (<em>hyperlink</em>) pada berita yang diralat, dikoreksi, atau yang diberi hak jawab disertai waktu pemuatan tanpa dipungut biaya.</p><h2>3. Pencabutan Berita</h2><p>Berita yang sudah dipublikasikan tidak dapat dicabut karena alasan penyensoran dari pihak luar redaksi, kecuali terkait masalah SARA, kesusilaan, masa depan anak, pengalaman traumatik korban, atau pertimbangan khusus lain yang ditetapkan Dewan Pers. Pencabutan berita wajib disertai alasan pencabutan dan diumumkan kepada publik.</p><h2>4. Iklan & Konten Bersponsor</h2><p>BRH Indonesia membedakan secara tegas antara produk berita dan iklan/advertorial dengan penandaan eksplisit pada setiap konten komersial.</p>`,
    isSystem: 1,
    showInFooter: 1,
  },
  {
    id: "pg-kode-etik",
    slug: "kode-etik",
    title: "Kode Etik Jurnalistik & Kebijakan AI",
    summary: "Standar etika wartawan BRH Indonesia, perlindungan narasumber, dan aturan transparansi penggunaan teknologi AI.",
    contentHtml: `<p>Seluruh wartawan, redaktur, dan kontributor BRH Indonesia wajib mematuhi <strong>Kode Etik Jurnalistik (KEJ)</strong> yang ditetapkan Dewan Pers.</p><h2>Komitmen Etika Utama</h2><ul><li>Menghasilkan berita yang akurat, berimbang, dan tidak beritikad buruk.</li><li>Selalu menguji informasi, memberitakan secara berimbang, tidak mencampurkan fakta dan opini yang menghakimi, serta menerapkan asas praduga tak bersalah.</li><li>Tidak menerima suap dan menolak segala bentuk intervensi komersial terhadap independensi redaksi.</li><li>Melindungi identitas korban kejahatan susila dan anak di bawah umur yang menjadi pelaku maupun korban.</li></ul><h2>Transparansi Penggunaan AI</h2><p>Teknologi kecerdasan buatan (AI) di Ruang Redaksi BRH Indonesia hanya digunakan sebagai alat bantu administratif (seperti transkripsi wawancara, pengecekan ejaan, dan usulan ringkasan) di bawah pengawasan penuh editor manusia. BRH Indonesia tidak menerbitkan berita otomatis tanpa verifikasi jurnalis dan mencantumkan label transparansi apabila AI digunakan dalam penyusunan elemen tertentu.</p>`,
    isSystem: 1,
    showInFooter: 1,
  },
  {
    id: "pg-info-iklan",
    slug: "info-iklan",
    title: "Info Iklan & Kerja Sama Media",
    summary: "Pilihan slot iklan banner berstandar nyaman, konten advertorial transparan, dan kerja sama liputan bersama BRH Indonesia.",
    contentHtml: `<p>BRH Indonesia menawarkan ruang penayangan iklan digital yang bersih, terukur, dan menjaga kenyamanan pembaca tanpa pop-up mengganggu.</p><h2>Pilihan Kerja Sama</h2><ul><li><strong>Banner Display (Desktop & Mobile):</strong> Penempatan strategis di puncak halaman, rail samping, dan sisipan dalam artikel dengan laporan tayang & klik transparan.</li><li><strong>Konten Bersponsor (Advertorial):</strong> Artikel informasi mitra yang disusun profesional dengan label <em>Advertorial</em> resmi.</li><li><strong>Sponsor Liputan Khusus & Buletin:</strong> Dukungan untuk seri liputan tematik atau buletin harian.</li></ul><p>Hubungi tim bisnis kami melalui formulir di halaman <a href="/kirim-laporan">Kontak & Pengajuan</a> atau email resmi yang tertera pada <a href="/redaksi-kami">Box Redaksi</a>.</p>`,
    isSystem: 1,
    showInFooter: 1,
  },
  {
    id: "pg-kebijakan-privasi",
    slug: "kebijakan-privasi",
    title: "Kebijakan Privasi",
    summary: "Penjelasan mengenai pengumpulan, penggunaan, dan perlindungan data pribadi pembaca BRH Indonesia.",
    contentHtml: `<p>BRH Indonesia menghormati privasi pembaca dan mematuhi ketentuan perlindungan data pribadi yang berlaku di Indonesia (UU PDP).</p><h2>Data yang Kami Kumpulkan</h2><ul><li><strong>Tanpa akun:</strong> Preferensi tampilan (ukuran teks, mode baca) dan daftar baca tersimpan disimpan secara lokal di perangkat Anda.</li><li><strong>Dengan akun / buletin / formulir:</strong> Nama dan alamat email yang Anda berikan secara sukarela hanya digunakan untuk layanan yang Anda pilih (buletin, sinkronisasi simpanan, atau tindak lanjut Hak Jawab).</li><li><strong>Analitik agregat:</strong> Kami mengukur statistik pembacaan secara agregat untuk meningkatkan kualitas berita tanpa menjual data pribadi Anda kepada pihak ketiga.</li></ul>`,
    isSystem: 1,
    showInFooter: 1,
  },
  {
    id: "pg-syarat-ketentuan",
    slug: "syarat-ketentuan",
    title: "Syarat & Ketentuan",
    summary: "Ketentuan penggunaan layanan, hak cipta konten, dan aturan partisipasi pembaca pada portal BRH Indonesia.",
    contentHtml: `<p>Dengan mengakses situs BRH Indonesia, Anda menyetujui ketentuan penggunaan layanan berikut.</p><h2>Hak Cipta Konten</h2><p>Seluruh teks, foto, video, dan grafis karya redaksi BRH Indonesia dilindungi Undang-Undang Hak Cipta. Pengutipan sebagian materi untuk kepentingan jurnalistik atau edukasi wajib mencantumkan sumber <strong>BRH Indonesia</strong> beserta tautan aktif ke halaman asli.</p><h2>Partisipasi Pembaca</h2><p>Pembaca yang mengirim komentar, laporan warga, atau pengajuan hak jawab bertanggung jawab penuh atas kebenaran informasi yang dikirimkan dan dilarang memuat ujaran kebencian, fitnah, atau pelanggaran privasi.</p>`,
    isSystem: 1,
    showInFooter: 1,
  },
];

const DEFAULT_AD_SLOTS = [
  { id: "slot-header-top", code: "HEADER_TOP", name: "Banner Atas Beranda", placement: "HEADER_TOP", afterParagraph: 0, enabledDesktop: 1, enabledMobile: 1, active: 0 },
  { id: "slot-sidebar-rail", code: "SIDEBAR_RAIL", name: "Rail Samping Beranda", placement: "SIDEBAR_RAIL", afterParagraph: 0, enabledDesktop: 1, enabledMobile: 0, active: 0 },
  { id: "slot-in-article", code: "IN_ARTICLE", name: "Sisipan Dalam Artikel", placement: "IN_ARTICLE", afterParagraph: 3, enabledDesktop: 1, enabledMobile: 1, active: 0 },
  { id: "slot-article-bottom", code: "ARTICLE_BOTTOM", name: "Bawah Artikel", placement: "ARTICLE_BOTTOM", afterParagraph: 0, enabledDesktop: 1, enabledMobile: 1, active: 0 },
  { id: "slot-index-native", code: "INDEX_NATIVE", name: "Kartu Sponsor Indeks", placement: "INDEX_NATIVE", afterParagraph: 4, enabledDesktop: 1, enabledMobile: 1, active: 0 },
];

const DEFAULT_SITE_SETTINGS = [
  {
    key: "brand",
    group: "general",
    valueJson: JSON.stringify({
      siteName: "BRH Indonesia",
      tagline: "Jejaring Media, Analisis & Perspektif · Membaca Peristiwa, Memahami Dunia.",
      logoUrl: "",
      logoDarkUrl: "",
      faviconUrl: "",
      accentColor: "#bf091c",
      timezone: "WIB",
      footerNote: "BRH Indonesia · Membaca Peristiwa, Memahami Dunia.",
    }),
  },
  {
    key: "company",
    group: "company",
    valueJson: JSON.stringify({
      legalEntity: "PT Berita Rakyat Harapan Indonesia",
      address: "Jl. Kebon Sirih Raya No. 42, Jakarta Pusat 10340, Indonesia",
      phone: "+62 21 5000 1234",
      whatsapp: "6281100000000",
      editorialEmail: "redaksi@brh.id",
      complaintsEmail: "hakjawab@brh.id",
      advertisingEmail: "iklan@brh.id",
      dewanPersStatus: "Dalam Proses / Terdaftar Standar Media Siber Dewan Pers",
      dewanPersCertUrl: "",
      socialX: "",
      socialInstagram: "",
      socialFacebook: "",
      socialYoutube: "",
      socialTiktok: "",
      socialTelegram: "",
      socialWhatsappChannel: "",
    }),
  },
  {
    key: "seo",
    group: "seo",
    valueJson: JSON.stringify({
      titleTemplate: "%s — BRH Indonesia",
      defaultTitle: "BRH Indonesia — Jejaring Media, Analisis & Perspektif",
      defaultDescription:
        "Jejaring Media, Analisis & Perspektif. Membaca Peristiwa, Memahami Dunia — berita strategis, analisis mendalam, wawancara eksklusif, dan perspektif kredibel.",
      defaultOgImage: "",
      siteUrl: "https://brhindonesia.com",
      googleVerification: "",
      bingVerification: "",
      allowSearchIndexing: true,
      allowAiCrawlers: false,
      customRobotsRules: "",
    }),
  },
  {
    key: "features",
    group: "features",
    valueJson: JSON.stringify({
      showArticleAuthor: false,
      showArticleTakeaways: false,
      readerThemeToggle: true,
      audioTts: true,
      commentsEnabled: true,
      commentsAutoApprove: false,
      reactionsEnabled: true,
      readerAccountsEnabled: true,
      newsletterEnabled: true,
      webPushEnabled: true,
      adsEnabled: false,
      supporterEnabled: false,
      supporterTitle: "Dukung Jurnalisme Independen BRH Indonesia",
      supporterDescription: "Kontribusi pembaca membantu kami menjaga liputan mendalam bebas tekanan dan iklan berlebihan.",
      supporterPaymentUrl: "",
      aiCopilotEnabled: true,
      maintenanceMode: false,
      maintenanceMessage: "BRH Indonesia sedang melakukan pembaruan sistem singkat. Kami akan segera kembali.",
    }),
  },
  {
    key: "integrations",
    group: "integrations",
    isSecret: 1,
    valueJson: JSON.stringify({
      ga4MeasurementId: "",
      plausibleDomain: "",
      adsensePublisherId: "",
      resendApiKey: "",
      newsletterFromEmail: "buletin@brh.id",
      telegramBotToken: "",
      telegramChannelId: "",
      webhookPublishUrl: "",
      aiProvider: "builtin",
      aiApiKey: "",
      aiModel: "gemini-2.5-flash",
      vapidPublicKey: "",
      vapidPrivateKey: "",
      cronSecret: "",
    }),
  },
];

const DEFAULT_HOMEPAGE_SECTIONS = [
  { id: "sec-broadsheet", type: "BROADSHEET_HERO", title: "Berita Utama & Pilihan", enabled: true, sourceMode: "HYBRID", categorySlug: "", format: "", limit: 4, pinnedArticleIds: [], pinExpiresAt: null, deduplicate: true },
  { id: "sec-special", type: "SPECIAL_SERIES_BANNER", title: "Liputan Khusus", enabled: true, sourceMode: "AUTO", categorySlug: "", format: "", limit: 1, pinnedArticleIds: [], pinExpiresAt: null, deduplicate: false },
  { id: "sec-expert-column", type: "EXPERT_COLUMN", title: "Kolom Pakar", enabled: true, sourceMode: "AUTO", categorySlug: "", format: "", limit: 5, pinnedArticleIds: [], pinExpiresAt: null, deduplicate: true },
  { id: "sec-spotlight", type: "SPOTLIGHT_DEEP_OPINION", title: "Laporan Mendalam & Kolom Opini", enabled: true, sourceMode: "AUTO", categorySlug: "", format: "", limit: 2, pinnedArticleIds: [], pinExpiresAt: null, deduplicate: true },
  { id: "sec-index", type: "INDEX_FEED", title: "Indeks Berita", enabled: true, sourceMode: "AUTO", categorySlug: "", format: "", limit: 8, pinnedArticleIds: [], pinExpiresAt: null, deduplicate: true },
  { id: "sec-briefing", type: "DAILY_BRIEFING", title: "Ringkasan Hari Ini", enabled: true, sourceMode: "AUTO", categorySlug: "", format: "", limit: 4, pinnedArticleIds: [], pinExpiresAt: null, deduplicate: false },
];

const SEED_EXPERTS = [
  {
    id: "exp-hendra-wijaya",
    slug: "prof-hendra-wijaya",
    name: "Prof. Dr. Hendra Wijaya",
    title: "Guru Besar Kebijakan Publik",
    organization: "Universitas Nusantara",
    avatarUrl: "/images/experts/pakar-01.svg",
    bio: "Akademisi kebijakan publik dan keuangan negara yang banyak meneliti desentralisasi fiskal, tata kelola anggaran daerah, dan reformasi birokrasi.",
    clearanceMode: "ALL_CLEARED",
  },
  {
    id: "exp-ratna-puspitasari",
    slug: "dr-ratna-puspitasari",
    name: "Dr. Ratna Puspitasari",
    title: "Peneliti Senior Transportasi",
    organization: "Institut Mobilitas Indonesia",
    avatarUrl: "/images/experts/pakar-02.svg",
    bio: "Peneliti transportasi perkotaan dan perencanaan ruang yang berfokus pada integrasi angkutan massal serta mobilitas ramah komuter.",
    clearanceMode: "ALL_CLEARED",
  },
  {
    id: "exp-bambang-sutrisno",
    slug: "prof-bambang-sutrisno",
    name: "Prof. Bambang Sutrisno",
    title: "Pakar Geopolitik & Energi",
    organization: "Pusat Kajian Strategis Nasional",
    avatarUrl: "/images/experts/pakar-03.svg",
    bio: "Pengamat geopolitik kawasan Indo-Pasifik, ketahanan energi nasional, dan diplomasi mineral strategis.",
    clearanceMode: "ALL_CLEARED",
  },
  {
    id: "exp-dimas-prakoso",
    slug: "dr-dimas-prakoso",
    name: "Dr. Ir. Dimas Prakoso",
    title: "Praktisi Infrastruktur Digital & AI",
    organization: "Forum Tata Kelola Data",
    avatarUrl: "/images/experts/pakar-04.svg",
    bio: "Insinyur sistem komputasi skala besar yang aktif mengkaji arsitektur pusat data rendah karbon dan regulasi kecerdasan buatan di Asia Tenggara.",
    clearanceMode: "ALL_CLEARED",
  },
  {
    id: "exp-sari-indrawati",
    slug: "dr-sari-indrawati",
    name: "dr. Sari Indrawati, M.P.H.",
    title: "Analis Kebijakan Kesehatan",
    organization: "Jaringan Kesehatan Masyarakat",
    avatarUrl: "/images/experts/pakar-05.svg",
    bio: "Epidemiolog dan analis sistem kesehatan yang menekankan penguatan layanan kesehatan primer serta ketahanan tenaga medis daerah.",
    clearanceMode: "ALL_CLEARED",
  },
];

const SEED_EXPERT_ARTICLES = [
  {
    id: "art-kolom-01",
    expertId: "exp-hendra-wijaya",
    slug: "menata-ulang-arsitektur-fiskal-daerah-di-tengah-perlambatan-global",
    title: "Menata Ulang Arsitektur Fiskal Daerah di Tengah Perlambatan Global",
    summary:
      "Ketergantungan pemerintah daerah pada dana transfer pusat perlu diimbangi reformasi basis pendapatan lokal yang produktif dan tidak membebani usaha kecil.",
    content: `Arsitektur fiskal daerah tidak pernah berdiri di ruang hampa. Ia selalu berhadapan dengan dinamika ekonomi global, kebutuhan layanan dasar warga, serta keterbatasan ruang belanja produktif di tingkat kabupaten dan kota. Bagi Indonesia, penataan ulang relasi fiskal pusat dan daerah kini menjadi kebutuhan mendesak.

Sebagian besar pemerintah daerah masih mengandalkan lebih dari 65 persen anggarannya dari transfer ke daerah. Ketika penerimaan nasional menghadapi tekanan siklikal, belanja infrastruktur lokal dan layanan publik menjadi pos yang paling cepat terkena penyesuaian.

## Menggeser fokus dari belanja rutin ke daya ungkit

Reformasi fiskal daerah tidak cukup dijawab dengan menaikkan tarif pajak daerah secara mekanis. Kenaikan pungutan tanpa perbaikan kepastian berusaha justru berisiko mengerem pertumbuhan ekonomi lokal yang baru pulih.

- Integrasi data wajib pajak lintas instansi dapat menutup kebocoran penerimaan tanpa menambah beban pelaku usaha mikro.
- Belanja modal daerah perlu diarahkan pada proyek konektivitas dan logistik pangan yang langsung menurunkan biaya hidup warga.
- Insentif kinerja fiskal dari pemerintah pusat sebaiknya diukur dari kualitas layanan dasar, bukan semata serapan anggaran akhir tahun.

Pada akhirnya, kemandirian fiskal daerah bukan soal seberapa cepat pungutan dinaikkan, melainkan seberapa transparan dan terukur setiap rupiah anggaran kembali menjadi produktivitas masyarakat.`,
    category: "Opini",
    format: "OPINION",
    status: "PUBLISHED",
    tags: ["Kolom Pakar", "Fiskal Daerah", "Kebijakan Publik"],
    location: "Jakarta",
    readMinutes: 4,
    views: 3420,
    publishedAt: "2026-12-08T08:15:00+07:00",
  },
  {
    id: "art-kolom-02",
    expertId: "exp-ratna-puspitasari",
    slug: "integrasi-angkutan-massal-menggeser-kebiasaan-komuter-tanpa-meminggirkan-pekerja",
    title: "Integrasi Angkutan Massal: Menggeser Kebiasaan Komuter Tanpa Meminggirkan Pekerja",
    summary:
      "Tarif tunggal lintas moda baru akan efektif memindahkan pengguna kendaraan pribadi jika rute pengumpan menjangkau permukiman padat sejak pagi hari.",
    content: `Keberhasilan sistem transportasi perkotaan tidak diukur dari megahnya stasiun transit, melainkan dari seberapa mudah warga keluar dari pintu rumah menuju halte pertama dengan biaya yang masuk akal.

Uji coba integrasi tarif tunggal lintas moda di kawasan aglomerasi merupakan langkah maju yang patut diapresiasi. Namun data perjalanan harian menunjukkan hambatan terbesar komuter masih berada pada jarak pertama dan terakhir (first and last mile).

## Menyelaraskan angkutan pengumpan dan pekerja informal

Di banyak kota penyangga, angkutan lingkungan dan pengemudi ojek menjadi tulang punggung mobilitas sekaligus sumber penghidupan ratusan ribu keluarga. Penataan rute pengumpan perlu melibatkan mereka dalam skema kemitraan terstruktur, bukan menyingkirkannya begitu saja.

> "Transportasi publik yang adil bukan sekadar cepat di koridor utama, melainkan mampu menyambungkan kantong permukiman pekerja tanpa memaksa mereka membayar berulang kali."

Jika jadwal angkutan pengumpan dibuat pasti, jalur pedestrian diperbaiki, dan skema kemitraan operator lokal berjalan transparan, peralihan komuter dari kendaraan pribadi ke angkutan massal akan terjadi secara alami dan berkelanjutan.`,
    category: "Opini",
    format: "OPINION",
    status: "PUBLISHED",
    tags: ["Kolom Pakar", "Transportasi Publik", "Perkotaan"],
    location: "Bandung",
    readMinutes: 4,
    views: 2890,
    publishedAt: "2026-12-07T16:40:00+07:00",
  },
  {
    id: "art-kolom-03",
    expertId: "exp-bambang-sutrisno",
    slug: "geopolitik-energi-bersih-indonesia-di-tengah-dinamika-rantai-pasok-global",
    title: "Geopolitik Energi Bersih Indonesia di Tengah Dinamika Rantai Pasok Global",
    summary:
      "Posisi strategis Indonesia dalam mineral transisi energi menuntut diplomasi industri yang cerdas agar nilai tambah tidak berhenti di tahap pengolahan awal.",
    content: `Transisi energi global bukan semata persoalan teknologi pembangkit dan penurunan emisi, melainkan pertarungan ulang peta kekuatan geopolitik serta penguasaan rantai pasok industri masa depan.

Indonesia berada di persimpangan strategis antara jalur perdagangan Indo-Pasifik dan cadangan mineral penting bagi ekosistem baterai serta penyimpanan energi. Keunggulan geografis dan sumber daya tersebut hanya akan menjadi daya tawar jangka panjang apabila diterjemahkan menjadi kapabilitas industri nasional.

## Melampaui hilirisasi tahap pertama

Tantangan kita beberapa tahun ke depan adalah memastikan investasi pengolahan tidak terkunci pada satu blok pasar atau satu sumber teknologi. Diversifikasi mitra riset, kepastian standar lingkungan, serta penguatan jaringan transmisi listrik bersih di dalam negeri menjadi syarat utama.

- Standar jejak karbon industri pengolahan kini menentukan akses ekspor ke pasar Eropa dan Amerika Utara.
- Kemitraan riset baterai dan manufaktur komponen surya perlu diperluas ke perguruan tinggi serta industri menengah domestik.
- Ketahanan energi nasional harus dibangun serentak dengan stabilitas pasokan listrik bersih untuk kawasan industri baru.

Dengan membaca peta geopolitik energi secara jernih, Indonesia dapat melangkah dari sekadar pemasok bahan baku menjadi pusat manufaktur energi bersih kawasan.`,
    category: "Opini",
    format: "OPINION",
    status: "PUBLISHED",
    tags: ["Kolom Pakar", "Geopolitik", "Energi Bersih"],
    location: "Jakarta",
    readMinutes: 4,
    views: 3150,
    publishedAt: "2026-12-07T09:10:00+07:00",
  },
  {
    id: "art-kolom-04",
    expertId: "exp-dimas-prakoso",
    slug: "kedaulatan-data-dan-efisiensi-energi-pekerjaan-rumah-pusat-komputasi-nasional",
    title: "Kedaulatan Data dan Efisiensi Energi: Pekerjaan Rumah Pusat Komputasi Nasional",
    summary:
      "Lonjakan kapasitas pusat data kecerdasan buatan membuka peluang ekonomi digital, tetapi menuntut standar efisiensi air, listrik, dan tata kelola data lokal yang jelas.",
    content: `Pertumbuhan kapasitas pusat data kecerdasan buatan di koridor Batam dan Jawa Barat menandai fase baru ekonomi digital Indonesia. Namun di balik angka gigawatt yang terus menanjak, ada dua pekerjaan rumah besar yang harus dijawab serentak: efisiensi sumber daya dan kedaulatan tata kelola data.

Rak server komputasi AI mengonsumsi daya dan kebutuhan pendinginan berkali lipat dibandingkan pusat data konvensional. Tanpa pedoman efisiensi energi dan pemanfaatan listrik rendah karbon, ekspansi infrastruktur digital berisiko membebani pasokan listrik serta air di wilayah sekitar kawasan industri.

## Standar teknis yang memberi kepastian

Regulator dan operator sebenarnya memiliki kepentingan yang sama: kepastian jangka panjang. Klasifikasi data strategis sektor publik, kesehatan, dan keuangan perlu diperjelas agar pelaku industri tahu persis beban kerja mana yang wajib diproses di dalam negeri.

Di saat bersamaan, insentif fiskal bagi pembangunan pusat data sebaiknya dikaitkan langsung dengan pencapaian rasio efisiensi energi (PUE), penggunaan pendinginan hemat air, serta keterlibatan talenta rekayasa domestik.`,
    category: "Opini",
    format: "OPINION",
    status: "PUBLISHED",
    tags: ["Kolom Pakar", "Infrastruktur Digital", "AI"],
    location: "Batam",
    readMinutes: 3,
    views: 2410,
    publishedAt: "2026-12-06T14:20:00+07:00",
  },
  {
    id: "art-kolom-05",
    expertId: "exp-sari-indrawati",
    slug: "memperkuat-layanan-kesehatan-primer-sebelum-bonus-demografi-berbalik-arah",
    title: "Memperkuat Layanan Kesehatan Primer Sebelum Bonus Demografi Berbalik Arah",
    summary:
      "Investasi pada puskesmas, deteksi dini penyakit tidak menular, dan distribusi tenaga medis daerah jauh lebih efektif menekan biaya kesehatan jangka panjang.",
    content: `Setiap kali membicarakan pembiayaan kesehatan nasional, perhatian publik umumnya tertuju pada antrean rumah sakit rujukan. Padahal akar persoalan pembengkakan biaya justru berada di hulu: lemahnya deteksi dini dan kesinambungan layanan kesehatan primer.

Dalam satu dekade ke depan, proporsi penduduk usia lanjut Indonesia akan meningkat pesat. Tanpa penguatan pencegahan hipertensi, diabetes, dan penyakit kardiovaskular sejak usia produktif, beban sistem jaminan kesehatan akan tumbuh jauh lebih cepat daripada kapasitas fiskalnya.

## Menempatkan puskesmas sebagai garda depan

Layanan primer yang kuat bukan berarti menumpuk beban administratif di bahu tenaga kesehatan daerah. Digitalisasi rekam medis yang saling terhubung, ketersediaan alat diagnostik dasar yang merata, serta skema insentif bagi dokter di wilayah terpencil adalah fondasi yang tidak bisa ditunda.

Menjaga warga tetap sehat jauh lebih murah dan manusiawi daripada mengobati komplikasi berat di ruang gawat darurat. Di sanalah ukuran keberhasilan kebijakan kesehatan kita sesungguhnya diuji.`,
    category: "Opini",
    format: "OPINION",
    status: "PUBLISHED",
    tags: ["Kolom Pakar", "Kesehatan Publik", "Kebijakan Publik"],
    location: "Yogyakarta",
    readMinutes: 4,
    views: 2180,
    publishedAt: "2026-12-06T07:50:00+07:00",
  },
];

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
  const nowIso = new Date().toISOString();

  // 1. Base tables
  const createStatements = [
    `CREATE TABLE IF NOT EXISTS "EditorAccount" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "name" TEXT NOT NULL,
      "username" TEXT NOT NULL DEFAULT '',
      "email" TEXT NOT NULL,
      "passwordHash" TEXT NOT NULL DEFAULT '',
      "phone" TEXT,
      "avatarUrl" TEXT,
      "bio" TEXT,
      "role" TEXT NOT NULL DEFAULT 'REPORTER',
      "desk" TEXT NOT NULL DEFAULT 'Nasional',
      "jobTitle" TEXT NOT NULL DEFAULT 'Reporter',
      "active" BOOLEAN NOT NULL DEFAULT true,
      "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
      "permissionsJson" TEXT,
      "allowedCategoriesJson" TEXT,
      "showInMasthead" BOOLEAN NOT NULL DEFAULT true,
      "mastheadOrder" INTEGER NOT NULL DEFAULT 100,
      "ukwLevel" TEXT,
      "ukwNumber" TEXT,
      "totpSecretEncrypted" TEXT,
      "totpEnabled" BOOLEAN NOT NULL DEFAULT false,
      "lastLoginAt" DATETIME,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "EditorSession" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "tokenHash" TEXT NOT NULL,
      "accountId" TEXT NOT NULL,
      "userAgent" TEXT,
      "ipAddress" TEXT,
      "expiresAt" DATETIME NOT NULL,
      "lastUsedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "EditorSession_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "EditorAccount" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS "ApiToken" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "name" TEXT NOT NULL,
      "prefix" TEXT NOT NULL,
      "tokenHash" TEXT NOT NULL,
      "accountId" TEXT NOT NULL,
      "preset" TEXT,
      "scopesJson" TEXT NOT NULL DEFAULT '[]',
      "isAgent" BOOLEAN NOT NULL DEFAULT true,
      "agentName" TEXT,
      "expiresAt" DATETIME,
      "lastUsedAt" DATETIME,
      "revokedAt" DATETIME,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "ApiToken_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "EditorAccount" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS "LoginRateLimit" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "identifier" TEXT NOT NULL,
      "attempts" INTEGER NOT NULL DEFAULT 1,
      "expiresAt" DATETIME NOT NULL,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "Category" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "slug" TEXT NOT NULL,
      "name" TEXT NOT NULL,
      "description" TEXT NOT NULL DEFAULT '',
      "accentColor" TEXT NOT NULL DEFAULT '#bf091c',
      "coverImage" TEXT,
      "layoutMode" TEXT NOT NULL DEFAULT 'BROADSHEET',
      "parentId" TEXT,
      "leadEditorId" TEXT,
      "showInNav" BOOLEAN NOT NULL DEFAULT true,
      "sortOrder" INTEGER NOT NULL DEFAULT 0,
      "active" BOOLEAN NOT NULL DEFAULT true,
      "seoTitle" TEXT,
      "seoDescription" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "Tag" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "slug" TEXT NOT NULL,
      "name" TEXT NOT NULL,
      "description" TEXT NOT NULL DEFAULT '',
      "bannerImage" TEXT,
      "isTrending" BOOLEAN NOT NULL DEFAULT false,
      "sortOrder" INTEGER NOT NULL DEFAULT 0,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "Article" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "slug" TEXT NOT NULL,
      "title" TEXT NOT NULL,
      "summary" TEXT NOT NULL,
      "content" TEXT NOT NULL,
      "blocksJson" TEXT NOT NULL DEFAULT '[]',
      "category" TEXT NOT NULL,
      "categoryId" TEXT,
      "format" TEXT NOT NULL DEFAULT 'STANDARD',
      "status" TEXT NOT NULL DEFAULT 'DRAFT',
      "isLead" BOOLEAN NOT NULL DEFAULT false,
      "isBreaking" BOOLEAN NOT NULL DEFAULT false,
      "coverImage" TEXT,
      "coverCaption" TEXT,
      "coverCredit" TEXT,
      "coverFocalX" INTEGER NOT NULL DEFAULT 50,
      "coverFocalY" INTEGER NOT NULL DEFAULT 50,
      "tagsJson" TEXT NOT NULL DEFAULT '[]',
      "location" TEXT NOT NULL DEFAULT 'Jakarta',
      "readMinutes" INTEGER NOT NULL DEFAULT 3,
      "views" INTEGER NOT NULL DEFAULT 0,
      "authorId" TEXT NOT NULL,
      "expertId" TEXT,
      "reviewedById" TEXT,
      "publishedAt" DATETIME,
      "scheduledAt" DATETIME,
      "unpublishAt" DATETIME,
      "deletedAt" DATETIME,
      "isLiveBlog" BOOLEAN NOT NULL DEFAULT false,
      "liveBlogStatus" TEXT NOT NULL DEFAULT 'LIVE',
      "keyTakeawaysJson" TEXT NOT NULL DEFAULT '[]',
      "audioUrl" TEXT,
      "audioDurationSec" INTEGER,
      "aiDisclosure" TEXT,
      "seoTitle" TEXT,
      "seoDescription" TEXT,
      "ogImage" TEXT,
      "canonicalUrl" TEXT,
      "noIndex" BOOLEAN NOT NULL DEFAULT false,
      "headlineVariantB" TEXT,
      "isSponsored" BOOLEAN NOT NULL DEFAULT false,
      "sponsorName" TEXT,
      "sponsorUrl" TEXT,
      "accessLevel" TEXT NOT NULL DEFAULT 'FREE',
      "lockedById" TEXT,
      "lockedAt" DATETIME,
      "allowComments" BOOLEAN NOT NULL DEFAULT true,
      "retractionReason" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "ArticleTag" (
      "articleId" TEXT NOT NULL,
      "tagId" TEXT NOT NULL,
      PRIMARY KEY ("articleId", "tagId")
    )`,
    `CREATE TABLE IF NOT EXISTS "ArticleCoAuthor" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "articleId" TEXT NOT NULL,
      "accountId" TEXT NOT NULL,
      "role" TEXT NOT NULL DEFAULT 'CO_AUTHOR',
      "sortOrder" INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS "ArticleRevision" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "articleId" TEXT NOT NULL,
      "editorId" TEXT,
      "versionNumber" INTEGER NOT NULL,
      "title" TEXT NOT NULL,
      "summary" TEXT NOT NULL,
      "blocksJson" TEXT NOT NULL,
      "category" TEXT NOT NULL,
      "status" TEXT NOT NULL,
      "changeNote" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "ArticleCorrection" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "articleId" TEXT NOT NULL,
      "type" TEXT NOT NULL DEFAULT 'CORRECTION',
      "summary" TEXT NOT NULL,
      "linkedArticleId" TEXT,
      "createdById" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "LiveBlogEntry" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "articleId" TEXT NOT NULL,
      "authorId" TEXT NOT NULL,
      "title" TEXT NOT NULL DEFAULT '',
      "content" TEXT NOT NULL,
      "blocksJson" TEXT NOT NULL DEFAULT '[]',
      "status" TEXT NOT NULL DEFAULT 'PUBLISHED',
      "isPinned" BOOLEAN NOT NULL DEFAULT false,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "EditorialNote" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "articleId" TEXT NOT NULL,
      "authorId" TEXT NOT NULL,
      "message" TEXT NOT NULL,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "SpecialSeries" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "slug" TEXT NOT NULL,
      "title" TEXT NOT NULL,
      "summary" TEXT NOT NULL DEFAULT '',
      "coverImage" TEXT,
      "accentColor" TEXT NOT NULL DEFAULT '#bf091c',
      "showOnHome" BOOLEAN NOT NULL DEFAULT false,
      "active" BOOLEAN NOT NULL DEFAULT true,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "SpecialSeriesArticle" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "seriesId" TEXT NOT NULL,
      "articleId" TEXT NOT NULL,
      "sortOrder" INTEGER NOT NULL DEFAULT 0,
      "chapterLabel" TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS "LocationPreset" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "name" TEXT NOT NULL,
      "province" TEXT NOT NULL DEFAULT '',
      "sortOrder" INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS "ArticleTemplate" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "name" TEXT NOT NULL,
      "description" TEXT NOT NULL DEFAULT '',
      "format" TEXT NOT NULL DEFAULT 'STANDARD',
      "blocksJson" TEXT NOT NULL DEFAULT '[]',
      "isDefault" BOOLEAN NOT NULL DEFAULT false,
      "createdById" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "MediaAsset" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "r2Key" TEXT NOT NULL,
      "url" TEXT NOT NULL,
      "originalName" TEXT NOT NULL,
      "mimeType" TEXT NOT NULL,
      "kind" TEXT NOT NULL DEFAULT 'image',
      "width" INTEGER,
      "height" INTEGER,
      "sizeBytes" INTEGER NOT NULL DEFAULT 0,
      "focalX" INTEGER NOT NULL DEFAULT 50,
      "focalY" INTEGER NOT NULL DEFAULT 50,
      "altText" TEXT NOT NULL DEFAULT '',
      "caption" TEXT NOT NULL DEFAULT '',
      "credit" TEXT NOT NULL DEFAULT 'BRH Indonesia',
      "licenseType" TEXT NOT NULL DEFAULT 'ORIGINAL',
      "licenseExpiresAt" DATETIME,
      "folder" TEXT NOT NULL DEFAULT 'Umum',
      "uploadedById" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "SiteSetting" (
      "key" TEXT NOT NULL PRIMARY KEY,
      "group" TEXT NOT NULL DEFAULT 'general',
      "valueJson" TEXT NOT NULL DEFAULT '{}',
      "isSecret" BOOLEAN NOT NULL DEFAULT false,
      "updatedById" TEXT,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "HomepageLayout" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "name" TEXT NOT NULL DEFAULT 'Beranda Utama',
      "status" TEXT NOT NULL DEFAULT 'DRAFT',
      "preset" TEXT NOT NULL DEFAULT 'BROADSHEET',
      "sectionsJson" TEXT NOT NULL DEFAULT '[]',
      "breakingConfigJson" TEXT NOT NULL DEFAULT '{}',
      "announcementConfigJson" TEXT NOT NULL DEFAULT '{}',
      "publishedById" TEXT,
      "publishedAt" DATETIME,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "NavigationItem" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "menuLocation" TEXT NOT NULL DEFAULT 'HEADER',
      "label" TEXT NOT NULL,
      "href" TEXT NOT NULL,
      "targetType" TEXT NOT NULL DEFAULT 'CATEGORY',
      "targetSlug" TEXT,
      "parentId" TEXT,
      "sortOrder" INTEGER NOT NULL DEFAULT 0,
      "openInNewTab" BOOLEAN NOT NULL DEFAULT false,
      "active" BOOLEAN NOT NULL DEFAULT true,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "StaticPage" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "slug" TEXT NOT NULL,
      "title" TEXT NOT NULL,
      "summary" TEXT NOT NULL DEFAULT '',
      "contentHtml" TEXT NOT NULL DEFAULT '',
      "blocksJson" TEXT NOT NULL DEFAULT '[]',
      "seoTitle" TEXT,
      "seoDescription" TEXT,
      "showInFooter" BOOLEAN NOT NULL DEFAULT true,
      "published" BOOLEAN NOT NULL DEFAULT true,
      "isSystem" BOOLEAN NOT NULL DEFAULT false,
      "updatedById" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "UrlRedirect" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "fromPath" TEXT NOT NULL,
      "toPath" TEXT NOT NULL,
      "statusCode" INTEGER NOT NULL DEFAULT 301,
      "hitCount" INTEGER NOT NULL DEFAULT 0,
      "isAutoGenerated" BOOLEAN NOT NULL DEFAULT false,
      "note" TEXT NOT NULL DEFAULT '',
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "ReaderAccount" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "email" TEXT NOT NULL,
      "name" TEXT NOT NULL,
      "passwordHash" TEXT NOT NULL,
      "avatarUrl" TEXT,
      "isSupporter" BOOLEAN NOT NULL DEFAULT false,
      "supporterUntil" DATETIME,
      "preferencesJson" TEXT NOT NULL DEFAULT '{}',
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "ReaderSession" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "tokenHash" TEXT NOT NULL,
      "readerId" TEXT NOT NULL,
      "expiresAt" DATETIME NOT NULL,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "ReaderBookmark" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "readerId" TEXT NOT NULL,
      "articleId" TEXT NOT NULL,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "ReaderFollow" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "readerId" TEXT NOT NULL,
      "targetType" TEXT NOT NULL,
      "targetKey" TEXT NOT NULL,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "ArticleComment" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "articleId" TEXT NOT NULL,
      "readerId" TEXT,
      "authorName" TEXT NOT NULL,
      "authorEmail" TEXT NOT NULL DEFAULT '',
      "body" TEXT NOT NULL,
      "status" TEXT NOT NULL DEFAULT 'PENDING',
      "parentId" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "ArticleReaction" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "articleId" TEXT NOT NULL,
      "reactionType" TEXT NOT NULL,
      "count" INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS "Poll" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "question" TEXT NOT NULL,
      "optionsJson" TEXT NOT NULL DEFAULT '[]',
      "active" BOOLEAN NOT NULL DEFAULT true,
      "closesAt" DATETIME,
      "createdById" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "PollVote" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "pollId" TEXT NOT NULL,
      "optionId" TEXT NOT NULL,
      "voterHash" TEXT NOT NULL,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "PublicSubmission" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "type" TEXT NOT NULL DEFAULT 'GENERAL',
      "name" TEXT NOT NULL,
      "email" TEXT NOT NULL,
      "phone" TEXT,
      "organization" TEXT,
      "subject" TEXT NOT NULL,
      "message" TEXT NOT NULL,
      "articleUrl" TEXT,
      "attachmentUrl" TEXT,
      "status" TEXT NOT NULL DEFAULT 'NEW',
      "assignedToId" TEXT,
      "resolutionNote" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "NewsletterSubscriber" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "email" TEXT NOT NULL,
      "name" TEXT NOT NULL DEFAULT '',
      "channelsJson" TEXT NOT NULL DEFAULT '["daily"]',
      "active" BOOLEAN NOT NULL DEFAULT true,
      "unsubscribeToken" TEXT NOT NULL,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "NewsletterCampaign" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "subject" TEXT NOT NULL,
      "previewText" TEXT NOT NULL DEFAULT '',
      "introHtml" TEXT NOT NULL DEFAULT '',
      "articleIdsJson" TEXT NOT NULL DEFAULT '[]',
      "channel" TEXT NOT NULL DEFAULT 'daily',
      "status" TEXT NOT NULL DEFAULT 'DRAFT',
      "scheduledAt" DATETIME,
      "sentAt" DATETIME,
      "recipientCount" INTEGER NOT NULL DEFAULT 0,
      "createdById" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "PushSubscription" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "endpoint" TEXT NOT NULL,
      "p256dh" TEXT NOT NULL,
      "auth" TEXT NOT NULL,
      "topicsJson" TEXT NOT NULL DEFAULT '["breaking"]',
      "active" BOOLEAN NOT NULL DEFAULT true,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "PushBroadcast" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "title" TEXT NOT NULL,
      "body" TEXT NOT NULL,
      "url" TEXT NOT NULL DEFAULT '/',
      "topic" TEXT NOT NULL DEFAULT 'breaking',
      "sentCount" INTEGER NOT NULL DEFAULT 0,
      "sentById" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "AdSlot" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "code" TEXT NOT NULL,
      "name" TEXT NOT NULL,
      "placement" TEXT NOT NULL,
      "afterParagraph" INTEGER NOT NULL DEFAULT 3,
      "enabledDesktop" BOOLEAN NOT NULL DEFAULT true,
      "enabledMobile" BOOLEAN NOT NULL DEFAULT true,
      "active" BOOLEAN NOT NULL DEFAULT true,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "AdCampaign" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "slotId" TEXT NOT NULL,
      "name" TEXT NOT NULL,
      "advertiser" TEXT NOT NULL DEFAULT '',
      "kind" TEXT NOT NULL DEFAULT 'DIRECT_BANNER',
      "desktopImageUrl" TEXT,
      "mobileImageUrl" TEXT,
      "targetUrl" TEXT,
      "altText" TEXT NOT NULL DEFAULT '',
      "programmaticUnitId" TEXT,
      "targetCategoriesJson" TEXT NOT NULL DEFAULT '[]',
      "startAt" DATETIME,
      "endAt" DATETIME,
      "active" BOOLEAN NOT NULL DEFAULT true,
      "impressions" INTEGER NOT NULL DEFAULT 0,
      "clicks" INTEGER NOT NULL DEFAULT 0,
      "createdById" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "ArticleAnalyticsDaily" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "articleId" TEXT NOT NULL,
      "dateKey" TEXT NOT NULL,
      "views" INTEGER NOT NULL DEFAULT 0,
      "completions" INTEGER NOT NULL DEFAULT 0,
      "totalReadSeconds" INTEGER NOT NULL DEFAULT 0,
      "sourceSearch" INTEGER NOT NULL DEFAULT 0,
      "sourceDiscover" INTEGER NOT NULL DEFAULT 0,
      "sourceSocial" INTEGER NOT NULL DEFAULT 0,
      "sourceDirect" INTEGER NOT NULL DEFAULT 0,
      "sourceNewsletter" INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS "HeadlineExperiment" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "articleId" TEXT NOT NULL,
      "variantA" TEXT NOT NULL,
      "variantB" TEXT NOT NULL,
      "impressionsA" INTEGER NOT NULL DEFAULT 0,
      "clicksA" INTEGER NOT NULL DEFAULT 0,
      "impressionsB" INTEGER NOT NULL DEFAULT 0,
      "clicksB" INTEGER NOT NULL DEFAULT 0,
      "status" TEXT NOT NULL DEFAULT 'RUNNING',
      "winner" TEXT,
      "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "endedAt" DATETIME
    )`,
    `CREATE TABLE IF NOT EXISTS "EditorialAssignment" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "title" TEXT NOT NULL,
      "brief" TEXT NOT NULL DEFAULT '',
      "category" TEXT NOT NULL DEFAULT 'Nasional',
      "status" TEXT NOT NULL DEFAULT 'PITCH',
      "priority" TEXT NOT NULL DEFAULT 'NORMAL',
      "dueDate" DATETIME,
      "assigneeId" TEXT,
      "createdById" TEXT,
      "linkedArticleId" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "AuditLog" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "actorId" TEXT,
      "actorName" TEXT NOT NULL,
      "action" TEXT NOT NULL,
      "entityType" TEXT NOT NULL,
      "entityId" TEXT,
      "summary" TEXT NOT NULL,
      "detailJson" TEXT NOT NULL DEFAULT '{}',
      "ipAddress" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "ExpertColumnist" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "slug" TEXT NOT NULL,
      "name" TEXT NOT NULL,
      "title" TEXT NOT NULL DEFAULT '',
      "organization" TEXT NOT NULL DEFAULT '',
      "expertise" TEXT NOT NULL DEFAULT '',
      "avatarUrl" TEXT,
      "bio" TEXT NOT NULL DEFAULT '',
      "clearanceMode" TEXT NOT NULL DEFAULT 'RESTRICTED',
      "active" BOOLEAN NOT NULL DEFAULT true,
      "sortOrder" INTEGER NOT NULL DEFAULT 100,
      "createdById" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS "ExpertEditorClearance" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "expertId" TEXT NOT NULL,
      "editorId" TEXT NOT NULL,
      "grantedBy" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  ];

  for (const sql of createStatements) {
    await client.execute(sql);
  }

  // 2. Ensure new columns on pre-existing tables idempotently
  await ensureColumns(client, "EditorAccount", [
    ["username", "TEXT NOT NULL DEFAULT ''"],
    ["passwordHash", "TEXT NOT NULL DEFAULT ''"],
    ["phone", "TEXT"],
    ["avatarUrl", "TEXT"],
    ["bio", "TEXT"],
    ["mustChangePassword", "BOOLEAN NOT NULL DEFAULT false"],
    ["permissionsJson", "TEXT"],
    ["allowedCategoriesJson", "TEXT"],
    ["showInMasthead", "BOOLEAN NOT NULL DEFAULT true"],
    ["mastheadOrder", "INTEGER NOT NULL DEFAULT 100"],
    ["ukwLevel", "TEXT"],
    ["ukwNumber", "TEXT"],
    ["totpSecretEncrypted", "TEXT"],
    ["totpEnabled", "BOOLEAN NOT NULL DEFAULT false"],
    ["lastLoginAt", "DATETIME"],
  ]);

  await ensureColumns(client, "Article", [
    ["blocksJson", "TEXT NOT NULL DEFAULT '[]'"],
    ["categoryId", "TEXT"],
    ["coverFocalX", "INTEGER NOT NULL DEFAULT 50"],
    ["coverFocalY", "INTEGER NOT NULL DEFAULT 50"],
    ["scheduledAt", "DATETIME"],
    ["unpublishAt", "DATETIME"],
    ["deletedAt", "DATETIME"],
    ["isLiveBlog", "BOOLEAN NOT NULL DEFAULT false"],
    ["liveBlogStatus", "TEXT NOT NULL DEFAULT 'LIVE'"],
    ["keyTakeawaysJson", "TEXT NOT NULL DEFAULT '[]'"],
    ["audioUrl", "TEXT"],
    ["audioDurationSec", "INTEGER"],
    ["aiDisclosure", "TEXT"],
    ["seoTitle", "TEXT"],
    ["seoDescription", "TEXT"],
    ["ogImage", "TEXT"],
    ["canonicalUrl", "TEXT"],
    ["noIndex", "BOOLEAN NOT NULL DEFAULT false"],
    ["headlineVariantB", "TEXT"],
    ["isSponsored", "BOOLEAN NOT NULL DEFAULT false"],
    ["sponsorName", "TEXT"],
    ["sponsorUrl", "TEXT"],
    ["accessLevel", "TEXT NOT NULL DEFAULT 'FREE'"],
    ["lockedById", "TEXT"],
    ["lockedAt", "DATETIME"],
    ["allowComments", "BOOLEAN NOT NULL DEFAULT true"],
    ["retractionReason", "TEXT"],
    ["expertId", "TEXT"],
  ]);

  // 3. Indexes
  const indexes = [
    `CREATE UNIQUE INDEX IF NOT EXISTS "EditorAccount_email_key" ON "EditorAccount"("email")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "EditorAccount_username_key" ON "EditorAccount"("username")`,
    `CREATE INDEX IF NOT EXISTS "EditorAccount_role_active_idx" ON "EditorAccount"("role", "active")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "EditorSession_tokenHash_key" ON "EditorSession"("tokenHash")`,
    `CREATE INDEX IF NOT EXISTS "EditorSession_accountId_expiresAt_idx" ON "EditorSession"("accountId", "expiresAt")`,
    `CREATE INDEX IF NOT EXISTS "EditorSession_expiresAt_idx" ON "EditorSession"("expiresAt")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "ApiToken_tokenHash_key" ON "ApiToken"("tokenHash")`,
    `CREATE INDEX IF NOT EXISTS "ApiToken_accountId_revokedAt_idx" ON "ApiToken"("accountId", "revokedAt")`,
    `CREATE INDEX IF NOT EXISTS "ApiToken_expiresAt_idx" ON "ApiToken"("expiresAt")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "LoginRateLimit_identifier_key" ON "LoginRateLimit"("identifier")`,
    `CREATE INDEX IF NOT EXISTS "LoginRateLimit_expiresAt_idx" ON "LoginRateLimit"("expiresAt")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "Category_slug_key" ON "Category"("slug")`,
    `CREATE INDEX IF NOT EXISTS "Category_active_showInNav_sortOrder_idx" ON "Category"("active", "showInNav", "sortOrder")`,
    `CREATE INDEX IF NOT EXISTS "Category_parentId_idx" ON "Category"("parentId")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "Tag_slug_key" ON "Tag"("slug")`,
    `CREATE INDEX IF NOT EXISTS "Tag_isTrending_sortOrder_idx" ON "Tag"("isTrending", "sortOrder")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "Article_slug_key" ON "Article"("slug")`,
    `CREATE INDEX IF NOT EXISTS "Article_status_publishedAt_idx" ON "Article"("status", "publishedAt")`,
    `CREATE INDEX IF NOT EXISTS "Article_status_deletedAt_publishedAt_idx" ON "Article"("status", "deletedAt", "publishedAt")`,
    `CREATE INDEX IF NOT EXISTS "Article_status_deletedAt_views_idx" ON "Article"("status", "deletedAt", "views")`,
    `CREATE INDEX IF NOT EXISTS "Article_status_scheduledAt_idx" ON "Article"("status", "scheduledAt")`,
    `CREATE INDEX IF NOT EXISTS "Article_status_unpublishAt_idx" ON "Article"("status", "unpublishAt")`,
    `CREATE INDEX IF NOT EXISTS "Article_category_status_idx" ON "Article"("category", "status")`,
    `CREATE INDEX IF NOT EXISTS "Article_categoryId_status_idx" ON "Article"("categoryId", "status")`,
    `CREATE INDEX IF NOT EXISTS "Article_status_deletedAt_category_publishedAt_idx" ON "Article"("status", "deletedAt", "category", "publishedAt")`,
    `CREATE INDEX IF NOT EXISTS "Article_status_deletedAt_categoryId_publishedAt_idx" ON "Article"("status", "deletedAt", "categoryId", "publishedAt")`,
    `CREATE INDEX IF NOT EXISTS "Article_authorId_updatedAt_idx" ON "Article"("authorId", "updatedAt")`,
    `CREATE INDEX IF NOT EXISTS "Article_deletedAt_idx" ON "Article"("deletedAt")`,
    `CREATE INDEX IF NOT EXISTS "Article_isLiveBlog_status_idx" ON "Article"("isLiveBlog", "status")`,
    `CREATE INDEX IF NOT EXISTS "ArticleTag_tagId_idx" ON "ArticleTag"("tagId")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "ArticleCoAuthor_articleId_accountId_role_key" ON "ArticleCoAuthor"("articleId", "accountId", "role")`,
    `CREATE INDEX IF NOT EXISTS "ArticleRevision_articleId_versionNumber_idx" ON "ArticleRevision"("articleId", "versionNumber")`,
    `CREATE INDEX IF NOT EXISTS "ArticleCorrection_articleId_createdAt_idx" ON "ArticleCorrection"("articleId", "createdAt")`,
    `CREATE INDEX IF NOT EXISTS "LiveBlogEntry_articleId_status_createdAt_idx" ON "LiveBlogEntry"("articleId", "status", "createdAt")`,
    `CREATE INDEX IF NOT EXISTS "EditorialNote_articleId_createdAt_idx" ON "EditorialNote"("articleId", "createdAt")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "SpecialSeries_slug_key" ON "SpecialSeries"("slug")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "SpecialSeriesArticle_seriesId_articleId_key" ON "SpecialSeriesArticle"("seriesId", "articleId")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "LocationPreset_name_key" ON "LocationPreset"("name")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "MediaAsset_r2Key_key" ON "MediaAsset"("r2Key")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "MediaAsset_url_key" ON "MediaAsset"("url")`,
    `CREATE INDEX IF NOT EXISTS "MediaAsset_kind_createdAt_idx" ON "MediaAsset"("kind", "createdAt")`,
    `CREATE INDEX IF NOT EXISTS "SiteSetting_group_idx" ON "SiteSetting"("group")`,
    `CREATE INDEX IF NOT EXISTS "HomepageLayout_status_updatedAt_idx" ON "HomepageLayout"("status", "updatedAt")`,
    `CREATE INDEX IF NOT EXISTS "NavigationItem_menuLocation_active_sortOrder_idx" ON "NavigationItem"("menuLocation", "active", "sortOrder")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "StaticPage_slug_key" ON "StaticPage"("slug")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "UrlRedirect_fromPath_key" ON "UrlRedirect"("fromPath")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "ReaderAccount_email_key" ON "ReaderAccount"("email")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "ReaderSession_tokenHash_key" ON "ReaderSession"("tokenHash")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "ReaderBookmark_readerId_articleId_key" ON "ReaderBookmark"("readerId", "articleId")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "ReaderFollow_readerId_targetType_targetKey_key" ON "ReaderFollow"("readerId", "targetType", "targetKey")`,
    `CREATE INDEX IF NOT EXISTS "ArticleComment_articleId_status_createdAt_idx" ON "ArticleComment"("articleId", "status", "createdAt")`,
    `CREATE INDEX IF NOT EXISTS "ArticleComment_status_createdAt_idx" ON "ArticleComment"("status", "createdAt")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "ArticleReaction_articleId_reactionType_key" ON "ArticleReaction"("articleId", "reactionType")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "PollVote_pollId_voterHash_key" ON "PollVote"("pollId", "voterHash")`,
    `CREATE INDEX IF NOT EXISTS "PublicSubmission_type_status_createdAt_idx" ON "PublicSubmission"("type", "status", "createdAt")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "NewsletterSubscriber_email_key" ON "NewsletterSubscriber"("email")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "NewsletterSubscriber_unsubscribeToken_key" ON "NewsletterSubscriber"("unsubscribeToken")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "PushSubscription_endpoint_key" ON "PushSubscription"("endpoint")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "AdSlot_code_key" ON "AdSlot"("code")`,
    `CREATE INDEX IF NOT EXISTS "AdCampaign_slotId_active_idx" ON "AdCampaign"("slotId", "active")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "ArticleAnalyticsDaily_articleId_dateKey_key" ON "ArticleAnalyticsDaily"("articleId", "dateKey")`,
    `CREATE INDEX IF NOT EXISTS "ArticleAnalyticsDaily_dateKey_articleId_idx" ON "ArticleAnalyticsDaily"("dateKey", "articleId")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "HeadlineExperiment_articleId_key" ON "HeadlineExperiment"("articleId")`,
    `CREATE INDEX IF NOT EXISTS "EditorialAssignment_status_dueDate_idx" ON "EditorialAssignment"("status", "dueDate")`,
    `CREATE INDEX IF NOT EXISTS "AuditLog_createdAt_idx" ON "AuditLog"("createdAt")`,
    `CREATE INDEX IF NOT EXISTS "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "ExpertColumnist_slug_key" ON "ExpertColumnist"("slug")`,
    `CREATE INDEX IF NOT EXISTS "ExpertColumnist_active_sortOrder_idx" ON "ExpertColumnist"("active", "sortOrder")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "ExpertEditorClearance_expertId_editorId_key" ON "ExpertEditorClearance"("expertId", "editorId")`,
    `CREATE INDEX IF NOT EXISTS "ExpertEditorClearance_editorId_idx" ON "ExpertEditorClearance"("editorId")`,
    `CREATE INDEX IF NOT EXISTS "Article_expertId_status_publishedAt_idx" ON "Article"("expertId", "status", "publishedAt")`,
  ];
  for (const sql of indexes) {
    await client.execute(sql);
  }

  // 4. Optional SQLite FTS5 virtual table for instant full-text search
  try {
    await client.execute(`
      CREATE VIRTUAL TABLE IF NOT EXISTS "ArticleFts" USING fts5(
        articleId UNINDEXED,
        title,
        summary,
        content,
        category,
        tags,
        location,
        authorName
      )
    `);
    console.log("✓ SQLite FTS5 search index ready.");
  } catch (err) {
    console.warn("! FTS5 unavailable, falling back to SQL LIKE search:", err.message);
  }

  console.log("✓ Turso complete schema & indexes synchronized.");

  // 5. Seed Master Admin
  const masterUsername = process.env.MASTER_ADMIN_USERNAME || "masteradmin";
  const masterEmail = process.env.MASTER_ADMIN_EMAIL || "master@brh.id";
  const masterPassword = process.env.MASTER_ADMIN_PASSWORD || "BrhMaster#2026!";

  const existingMaster = await client.execute({
    sql: `SELECT "id", "username", "email" FROM "EditorAccount" WHERE "role" = 'SUPER_ADMIN' OR "username" = ? OR "email" = ? LIMIT 1`,
    args: [masterUsername, masterEmail],
  });

  let masterId;
  if (existingMaster.rows.length === 0) {
    masterId = "ed-master-admin";
    const passwordHash = await hashPassword(masterPassword);
    await client.execute({
      sql: `
        INSERT INTO "EditorAccount" (
          "id", "name", "username", "email", "passwordHash", "phone", "bio",
          "role", "desk", "jobTitle", "active", "mustChangePassword",
          "showInMasthead", "mastheadOrder", "ukwLevel", "createdAt", "updatedAt"
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'SUPER_ADMIN', ?, ?, 1, 0, 1, 1, 'Utama', ?, ?)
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
    console.log(`✓ Created Master Admin account: username=${masterUsername}`);
  } else {
    masterId = String(existingMaster.rows[0].id);
  }

  // 6. Seed Default Categories (Rubrik Dinamis)
  const categoryNameToId = new Map();
  for (const cat of DEFAULT_CATEGORIES) {
    const existing = await client.execute({
      sql: `SELECT "id" FROM "Category" WHERE "slug" = ? OR "name" = ? LIMIT 1`,
      args: [cat.slug, cat.name],
    });
    if (existing.rows.length === 0) {
      await client.execute({
        sql: `
          INSERT INTO "Category" (
            "id", "slug", "name", "description", "accentColor", "layoutMode",
            "leadEditorId", "showInNav", "sortOrder", "active", "createdAt", "updatedAt"
          ) VALUES (?, ?, ?, ?, ?, 'BROADSHEET', ?, 1, ?, 1, ?, ?)
        `,
        args: [cat.id, cat.slug, cat.name, cat.description, cat.accentColor, masterId, cat.sortOrder, nowIso, nowIso],
      });
      categoryNameToId.set(cat.name, cat.id);
    } else {
      categoryNameToId.set(cat.name, String(existing.rows[0].id));
    }
  }
  console.log(`✓ Default rubrics synced (${DEFAULT_CATEGORIES.length}).`);

  // 7. Seed Default Locations
  for (const loc of DEFAULT_LOCATIONS) {
    await client.execute({
      sql: `INSERT OR IGNORE INTO "LocationPreset" ("id", "name", "province", "sortOrder") VALUES (?, ?, ?, ?)`,
      args: [`loc-${slugify(loc.name)}`, loc.name, loc.province, loc.sortOrder],
    });
  }

  // 8. Seed Default Static Pages (Dewan Pers & Profil)
  for (const pg of DEFAULT_STATIC_PAGES) {
    await client.execute({
      sql: `
        INSERT OR IGNORE INTO "StaticPage" (
          "id", "slug", "title", "summary", "contentHtml", "seoTitle", "seoDescription", "showInFooter",
          "published", "isSystem", "updatedById", "createdAt", "updatedAt"
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
      `,
      args: [
        pg.id,
        pg.slug,
        pg.title,
        pg.summary,
        pg.contentHtml,
        pg.seoTitle ?? null,
        pg.seoDescription ?? null,
        pg.showInFooter,
        pg.isSystem,
        masterId,
        nowIso,
        nowIso,
      ],
    });
  }
  console.log(`✓ Default Dewan Pers static pages synced (${DEFAULT_STATIC_PAGES.length}).`);

  // 9. Seed Default Site Settings
  for (const setting of DEFAULT_SITE_SETTINGS) {
    await client.execute({
      sql: `
        INSERT OR IGNORE INTO "SiteSetting" ("key", "group", "valueJson", "isSecret", "updatedById", "updatedAt")
        VALUES (?, ?, ?, ?, ?, ?)
      `,
      args: [setting.key, setting.group, setting.valueJson, setting.isSecret ?? 0, masterId, nowIso],
    });
  }
  console.log("✓ Default SiteSetting entries synced.");

  // 10. Seed Default Navigation Menus if empty
  const navCountRes = await client.execute(`SELECT COUNT(*) AS c FROM "NavigationItem"`);
  if (Number(navCountRes.rows[0].c) === 0) {
    let order = 1;
    for (const cat of DEFAULT_CATEGORIES) {
      await client.execute({
        sql: `
          INSERT INTO "NavigationItem" (
            "id", "menuLocation", "label", "href", "targetType", "targetSlug",
            "sortOrder", "openInNewTab", "active", "createdAt", "updatedAt"
          ) VALUES (?, 'HEADER', ?, ?, 'CATEGORY', ?, ?, 0, 1, ?, ?)
        `,
        args: [`nav-h-${cat.slug}`, cat.name, `/rubrik/${cat.slug}`, cat.slug, order++, nowIso, nowIso],
      });
    }
    await client.execute({
      sql: `
        INSERT INTO "NavigationItem" (
          "id", "menuLocation", "label", "href", "targetType", "targetSlug",
          "sortOrder", "openInNewTab", "active", "createdAt", "updatedAt"
        ) VALUES ('nav-h-tentang', 'HEADER', 'About Us', '/tentang', 'PAGE', 'tentang', ?, 0, 1, ?, ?)
      `,
      args: [order++, nowIso, nowIso],
    });
    const footerInfo = [
      { id: "nav-f-tentang", label: "About Us", href: "/tentang", targetType: "PAGE", targetSlug: "tentang" },
      { id: "nav-f-redaksi", label: "Susunan Redaksi", href: "/redaksi-kami", targetType: "ROUTE", targetSlug: "redaksi-kami" },
      { id: "nav-f-pedoman", label: "Pedoman Media Siber", href: "/pedoman-media-siber", targetType: "PAGE", targetSlug: "pedoman-media-siber" },
      { id: "nav-f-etik", label: "Kode Etik & AI", href: "/kode-etik", targetType: "PAGE", targetSlug: "kode-etik" },
    ];
    order = 1;
    for (const item of footerInfo) {
      await client.execute({
        sql: `
          INSERT INTO "NavigationItem" (
            "id", "menuLocation", "label", "href", "targetType", "targetSlug",
            "sortOrder", "openInNewTab", "active", "createdAt", "updatedAt"
          ) VALUES (?, 'FOOTER_INFO', ?, ?, ?, ?, ?, 0, 1, ?, ?)
        `,
        args: [item.id, item.label, item.href, item.targetType, item.targetSlug, order++, nowIso, nowIso],
      });
    }
    const footerLayanan = [
      { id: "nav-fl-indeks", label: "Indeks Berita", href: "/indeks", targetType: "ROUTE", targetSlug: "indeks" },
      { id: "nav-fl-hakjawab", label: "Hak Jawab & Koreksi", href: "/hak-jawab", targetType: "ROUTE", targetSlug: "hak-jawab" },
      { id: "nav-fl-laporan", label: "Kirim Laporan Warga", href: "/kirim-laporan", targetType: "ROUTE", targetSlug: "kirim-laporan" },
      { id: "nav-fl-buletin", label: "Buletin Harian", href: "/buletin", targetType: "ROUTE", targetSlug: "buletin" },
      { id: "nav-fl-iklan", label: "Info Iklan", href: "/info-iklan", targetType: "PAGE", targetSlug: "info-iklan" },
      { id: "nav-fl-privasi", label: "Kebijakan Privasi", href: "/kebijakan-privasi", targetType: "PAGE", targetSlug: "kebijakan-privasi" },
    ];
    order = 1;
    for (const item of footerLayanan) {
      await client.execute({
        sql: `
          INSERT INTO "NavigationItem" (
            "id", "menuLocation", "label", "href", "targetType", "targetSlug",
            "sortOrder", "openInNewTab", "active", "createdAt", "updatedAt"
          ) VALUES (?, 'FOOTER_LAYANAN', ?, ?, ?, ?, ?, 0, 1, ?, ?)
        `,
        args: [item.id, item.label, item.href, item.targetType, item.targetSlug, order++, nowIso, nowIso],
      });
    }
    console.log("✓ Default navigation menus seeded.");
  }

  // 11. Seed Default Published Homepage Layout if empty (or ensure EXPERT_COLUMN exists in default layout)
  const layoutRows = await client.execute(`SELECT "id", "sectionsJson" FROM "HomepageLayout" WHERE "status" = 'PUBLISHED'`);
  if (layoutRows.rows.length === 0) {
    await client.execute({
      sql: `
        INSERT INTO "HomepageLayout" (
          "id", "name", "status", "preset", "sectionsJson", "breakingConfigJson",
          "announcementConfigJson", "publishedById", "publishedAt", "createdAt", "updatedAt"
        ) VALUES ('home-layout-default', 'Edisi Harian Standar', 'PUBLISHED', 'BROADSHEET', ?, ?, ?, ?, ?, ?, ?)
      `,
      args: [
        JSON.stringify(DEFAULT_HOMEPAGE_SECTIONS),
        JSON.stringify({ enabled: true, mode: "AUTO", customText: "", customHref: "", expiresAt: null }),
        JSON.stringify({ enabled: false, text: "", href: "", tone: "neutral", expiresAt: null }),
        masterId,
        nowIso,
        nowIso,
        nowIso,
      ],
    });
    console.log("✓ Default HomepageLayout seeded.");
  } else {
    const expertSec = DEFAULT_HOMEPAGE_SECTIONS.find((s) => s.type === "EXPERT_COLUMN");
    for (const row of layoutRows.rows) {
      let parsed = [];
      try {
        const raw = JSON.parse(String(row.sectionsJson || "[]"));
        if (Array.isArray(raw)) parsed = raw;
      } catch {}
      if (expertSec && !parsed.some((s) => s && s.type === "EXPERT_COLUMN")) {
        const specialIdx = parsed.findIndex((s) => s && s.type === "SPECIAL_SERIES_BANNER");
        const heroIdx = parsed.findIndex((s) => s && s.type === "BROADSHEET_HERO");
        const insertAt = specialIdx >= 0 ? specialIdx + 1 : heroIdx >= 0 ? heroIdx + 1 : 0;
        const next = [...parsed];
        next.splice(insertAt, 0, expertSec);
        await client.execute({
          sql: `UPDATE "HomepageLayout" SET "sectionsJson" = ?, "updatedAt" = ? WHERE "id" = ?`,
          args: [JSON.stringify(next), nowIso, String(row.id)],
        });
        console.log(`✓ Added dedicated Kolom Pakar section to HomepageLayout (${row.id}).`);
      }
    }
  }

  // 12. Seed Default Ad Slots
  for (const slot of DEFAULT_AD_SLOTS) {
    await client.execute({
      sql: `
        INSERT OR IGNORE INTO "AdSlot" (
          "id", "code", "name", "placement", "afterParagraph",
          "enabledDesktop", "enabledMobile", "active", "updatedAt"
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      args: [slot.id, slot.code, slot.name, slot.placement, slot.afterParagraph, slot.enabledDesktop, slot.enabledMobile, slot.active, nowIso],
    });
  }

  // 13. Seed initial articles if Article table is empty
  const artCountRes = await client.execute(`SELECT COUNT(*) AS c FROM "Article"`);
  if (Number(artCountRes.rows[0].c) === 0) {
    for (const art of SEED_ARTICLES) {
      const blocks = markdownToBlocks(art.content, art.id);
      const catId = categoryNameToId.get(art.category) ?? null;
      await client.execute({
        sql: `
          INSERT INTO "Article" (
            "id", "slug", "title", "summary", "content", "blocksJson",
            "category", "categoryId", "format", "status", "isLead", "isBreaking",
            "coverImage", "coverCaption", "coverCredit", "tagsJson",
            "location", "readMinutes", "views", "authorId", "reviewedById",
            "publishedAt", "createdAt", "updatedAt"
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        args: [
          art.id,
          art.slug,
          art.title,
          art.summary,
          art.content,
          JSON.stringify(blocks),
          art.category,
          catId,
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
    console.log(`✓ Seeded ${SEED_ARTICLES.length} articles into Turso.`);
  }

  // 13b. Seed placeholder ExpertColumnists & Kolom Pakar articles if ExpertColumnist table is empty
  const expertCountRes = await client.execute(`SELECT COUNT(*) AS c FROM "ExpertColumnist"`);
  if (Number(expertCountRes.rows[0].c) === 0) {
    for (const exp of SEED_EXPERTS) {
      await client.execute({
        sql: `
          INSERT OR IGNORE INTO "ExpertColumnist" (
            "id", "slug", "name", "title", "organization", "avatarUrl", "bio",
            "active", "clearanceMode", "createdById", "createdAt", "updatedAt"
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
        `,
        args: [
          exp.id,
          exp.slug,
          exp.name,
          exp.title,
          exp.organization,
          exp.avatarUrl,
          exp.bio,
          exp.clearanceMode,
          masterId,
          nowIso,
          nowIso,
        ],
      });
    }

    for (const col of SEED_EXPERT_ARTICLES) {
      const blocks = markdownToBlocks(col.content, col.id);
      const catId = categoryNameToId.get(col.category) ?? null;
      await client.execute({
        sql: `
          INSERT OR IGNORE INTO "Article" (
            "id", "slug", "title", "summary", "content", "blocksJson",
            "category", "categoryId", "format", "status", "isLead", "isBreaking",
            "coverImage", "coverCaption", "coverCredit", "tagsJson",
            "location", "readMinutes", "views", "authorId", "reviewedById", "expertId",
            "publishedAt", "createdAt", "updatedAt"
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, '', '', '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        args: [
          col.id,
          col.slug,
          col.title,
          col.summary,
          col.content,
          JSON.stringify(blocks),
          col.category,
          catId,
          col.format,
          col.status,
          JSON.stringify(col.tags),
          col.location,
          col.readMinutes,
          col.views,
          masterId,
          masterId,
          col.expertId,
          col.publishedAt,
          col.publishedAt,
          col.publishedAt,
        ],
      });
    }
    console.log(`✓ Seeded ${SEED_EXPERTS.length} placeholder experts & ${SEED_EXPERT_ARTICLES.length} Kolom Pakar articles.`);
  }

  // 14. Backfill CategoryId, Tags, MediaAsset, and ArticleFts for all existing articles
  const allArticles = await client.execute(`
    SELECT a."id", a."title", a."summary", a."content", a."category", a."categoryId",
           a."tagsJson", a."location", a."coverImage", a."coverCaption", a."coverCredit",
           a."status", COALESCE(e."name", u."name") AS authorName
    FROM "Article" a
    LEFT JOIN "EditorAccount" u ON u."id" = a."authorId"
    LEFT JOIN "ExpertColumnist" e ON e."id" = a."expertId"
  `);

  for (const row of allArticles.rows) {
    const id = String(row.id);
    const catName = String(row.category || "Nasional");
    if (!row.categoryId && categoryNameToId.has(catName)) {
      await client.execute({
        sql: `UPDATE "Article" SET "categoryId" = ? WHERE "id" = ?`,
        args: [categoryNameToId.get(catName), id],
      });
    }

    // Backfill relational Tag & ArticleTag
    let tags = [];
    try {
      const parsed = JSON.parse(String(row.tagsJson || "[]"));
      if (Array.isArray(parsed)) tags = parsed.filter((t) => typeof t === "string" && t.trim());
    } catch {}
    for (const tagName of tags) {
      const tSlug = slugify(tagName);
      if (!tSlug) continue;
      const tId = `tag-${tSlug}`;
      await client.execute({
        sql: `INSERT OR IGNORE INTO "Tag" ("id", "slug", "name", "createdAt", "updatedAt") VALUES (?, ?, ?, ?, ?)`,
        args: [tId, tSlug, tagName.trim(), nowIso, nowIso],
      });
      const existingTag = await client.execute({ sql: `SELECT "id" FROM "Tag" WHERE "slug" = ? LIMIT 1`, args: [tSlug] });
      const resolvedTagId = existingTag.rows[0] ? String(existingTag.rows[0].id) : tId;
      await client.execute({
        sql: `INSERT OR IGNORE INTO "ArticleTag" ("articleId", "tagId") VALUES (?, ?)`,
        args: [id, resolvedTagId],
      });
    }

    // Backfill MediaAsset for coverImage
    const cover = row.coverImage ? String(row.coverImage) : "";
    if (cover) {
      const r2Key = cover.replace(/^\/api\/media\//, "");
      const filename = cover.split("/").pop() || "foto-berita.jpg";
      await client.execute({
        sql: `
          INSERT OR IGNORE INTO "MediaAsset" (
            "id", "r2Key", "url", "originalName", "mimeType", "kind",
            "altText", "caption", "credit", "folder", "uploadedById", "createdAt", "updatedAt"
          ) VALUES (?, ?, ?, ?, 'image/jpeg', 'cover', ?, ?, ?, ?, ?, ?, ?)
        `,
        args: [
          `med-${slugify(filename)}-${id.slice(-4)}`,
          r2Key,
          cover,
          filename,
          String(row.coverCaption || row.title || ""),
          String(row.coverCaption || ""),
          String(row.coverCredit || "BRH Indonesia"),
          catName,
          masterId,
          nowIso,
          nowIso,
        ],
      });
    }
  }

  // Rebuild FTS5 index cleanly
  try {
    await client.execute(`DELETE FROM "ArticleFts"`);
    for (const row of allArticles.rows) {
      if (String(row.status) !== "PUBLISHED") continue;
      let tagsText = "";
      try {
        const parsed = JSON.parse(String(row.tagsJson || "[]"));
        if (Array.isArray(parsed)) tagsText = parsed.join(" ");
      } catch {}
      await client.execute({
        sql: `INSERT INTO "ArticleFts" ("articleId", "title", "summary", "content", "category", "tags", "location", "authorName") VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          String(row.id),
          String(row.title || ""),
          String(row.summary || ""),
          String(row.content || ""),
          String(row.category || ""),
          tagsText,
          String(row.location || ""),
          String(row.authorName || ""),
        ],
      });
    }
    console.log("✓ Backfilled categories, tags, media assets & FTS5 search index.");
  } catch (err) {
    console.warn("! Skipping FTS5 backfill:", err.message);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
