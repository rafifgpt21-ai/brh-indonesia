# Roadmap BRH Indonesia

Tujuan rilis adalah memberi tim BRH Indonesia kendali atas pekerjaan redaksi dan operasional portal dari Ruang Redaksi, dengan mutu bacaan yang terukur. Urutan dimulai dari rubrikasi dan kendali situs. Setiap fase menambah hasil yang dapat diuji oleh pembaca, wartawan, editor, atau pengelola media di komputer dan HP.

Visi, riset, dan rincian fitur ada di [Masterplan BRH Indonesia](MASTERPLAN_BRHID_NEWS_PLATFORM.md). Daftar tugas, dependensi, dan bukti pengerjaan ada di [Tracker Implementasi](TRACKER_BRHID_NEWS_PLATFORM.md). Roadmap ini memakai urutan rilis dan kriteria kelulusan. Tanggal rilis dan penanggung jawab dapat diisi setelah kapasitas tim dan lingkungan uji diketahui.

## Titik awal

- Editor naskah, akun dan sesi tim, izin dasar, catatan redaksi, serta jalur publikasi artikel sudah menjadi fondasi. Pertahankan alur yang dipakai wartawan dan editor selama migrasi. [Ruang Redaksi](../src/app/redaksi/page.tsx) · [Skema Prisma](../prisma/schema.prisma)
- Artikel masih menyimpan rubrik sebagai teks dan topik sebagai JSON. Izin rubrik juga memakai daftar kategori lama. Migrasi perlu mencocokkan artikel dan akses pengguna, termasuk data yang dibuat sebelum fitur baru. [Skema Prisma](../prisma/schema.prisma) · [Izin Redaksi](../src/lib/permissions.ts)
- Beranda mengambil daftar berita terbit dan memfilter di browser. Pindahkan pencarian dan indeks ke kueri server berhalaman. Ukur ukuran respons dan kinerja portal sebelum dan sesudah perubahan. [Data Portal](../src/lib/public-data.ts) · [Beranda](../src/components/PortalView.tsx)

## Urutan rilis

| Fase | Hasil untuk pembaca dan redaksi | Kriteria rilis | Tracker |
| --- | --- | --- | --- |
| 1. Rubrikasi dan kendali situs | Pengelola mengatur rubrik, topik, menu, halaman, identitas, dan pengalihan tautan. Pembaca mendapat halaman rubrik, topik, penulis, indeks, dan pencarian. Portal menerbitkan metadata, sitemap, dan RSS otomatis. | Wartawan menerbitkan berita di rubrik baru sesuai izin. Perubahan terlihat di portal dan umpan publik. Arsip, izin rubrik, dan tautan lama lulus uji migrasi. Pencarian berhalaman dan hanya mengembalikan konten publik. | [Fase 1](TRACKER_BRHID_NEWS_PLATFORM.md#fase-1) |
| 2. Beranda, media, dan meja naskah | Editor mengatur edisi beranda, memilih ulang media, menjadwalkan naskah, memulihkan revisi, dan menerbitkan ralat atau hak jawab tertaut. | Alur draf, pratinjau, terbit, dan pulih beranda lulus di komputer dan HP. Jadwal WIB berjalan ketika proses diulang. Sunting bersamaan dan penghapusan aset terpakai punya penanganan jelas. Ralat dapat ditemukan dari artikel asal. | [Fase 2](TRACKER_BRHID_NEWS_PLATFORM.md#fase-2) |
| 3. Pengalaman baca dan format liputan | Pembaca mendapat liputan langsung, liputan khusus, balok cerita interaktif, intisari, dan pilihan cara membaca atau mendengarkan. | Wartawan bisa mengirim pembaruan live dari HP dan editor bisa memeriksanya sebelum tayang. Liputan khusus dan balok baru bisa diakses dengan keyboard dan tersedia dalam bentuk yang tetap terbaca saat media gagal. | [Fase 3](TRACKER_BRHID_NEWS_PLATFORM.md#fase-3) |
| 4. Distribusi dan komunitas | Pembaca menyimpan atau mengikuti berita, membaca offline, menerima buletin dan notifikasi, serta mengirim koreksi, hak jawab, atau laporan. | Tamu dapat menyimpan serta membuka berita terunduh. Sesi pembaca dan redaksi terisolasi. Persetujuan, pencabutan langganan, pengiriman uji, dan penanganan kiriman sensitif telah dicoba. Komentar dapat dimoderasi sebelum diaktifkan. | [Fase 4](TRACKER_BRHID_NEWS_PLATFORM.md#fase-4) |
| 5. Bisnis, analitik, dan penugasan | Tim bisnis menjalankan kampanye, editor memahami kinerja berita, dan wartawan dapat mengubah usulan liputan menjadi draf. | Iklan terjadwal dan pelabelan sponsor teruji serta pergeseran tata letak diukur. Metrik dapat dijelaskan dan diekspor. Usulan, penugasan, dan draf saling tertaut. Keanggotaan mengikuti kesiapan operasional dan penyedia pembayaran. | [Fase 5](TRACKER_BRHID_NEWS_PLATFORM.md#fase-5) |
| 6. Ketahanan dan tata kelola lanjutan | Wartawan dapat bekerja offline. Pengelola dapat memulihkan data, meninjau riwayat tindakan, mengamankan akun, serta mengaktifkan integrasi AI dan sindikasi bila dibutuhkan. | Sinkronisasi bertahan saat koneksi putus dan menangani konflik. Ekspor dan pemulihan diuji di lingkungan terpisah. 2FA dan pemulihan akun teruji. Setiap keluaran AI melewati persetujuan manusia sebelum dipakai untuk publikasi. | [Fase 6](TRACKER_BRHID_NEWS_PLATFORM.md#fase-6) |

## Urutan kerja Fase 1

| Bagian | Urutan dan hasil |
| --- | --- |
| Baseline dan aturan perubahan | `P1-01` lalu `P1-02`. Rekam alur yang berjalan, data contoh, peran, dan perilaku tautan. Uji kemampuan Turso pada `P1-12` dapat berjalan setelah baseline tersedia. |
| Rubrikasi dari naskah sampai portal | `P1-03` dan `P1-04` menyiapkan relasi dan kompatibilitas. `P1-05` dan `P1-06` membuka kendali rubrik dan topik di Ruang Redaksi. `P1-11` menyiapkan halaman publik dengan navigasi yang bisa dibagikan. |
| Kendali situs | `P1-07` dan `P1-08` menyediakan identitas, halaman, dan Box Redaksi. `P1-09` dan `P1-10` menghubungkan menu dan pengalihan dengan tujuan yang valid. |
| Penemuan berita dan persiapan rilis | `P1-13` sampai `P1-16` membuktikan pencarian, keluaran SEO, penanganan cache, dan alur ujung ke ujung pada data uji. |

Alur demonstrasi pertama dimulai saat pengelola membuat rubrik dari HP. Wartawan dengan izin yang sesuai mengisi rubrik tersebut pada naskah. Editor menerbitkan naskah. Pembaca bisa membukanya dari halaman rubrik, lalu pengelola mengganti alamat rubrik dan menguji tautan lama. Fase 1 juga menyediakan halaman informasi dan kontak hak jawab. Fase 2 menambahkan publikasi ralat dan hak jawab yang tertaut. Fase 4 menambahkan formulir dan kotak masuk.

## Dependensi dan risiko

| Titik keputusan | Bukti yang diperlukan |
| --- | --- |
| Data lama dan batas izin rubrik | Uji salinan data yang disamarkan, termasuk nama lama tanpa pasangan, topik ganda, dan akun dengan akses terbatas. Cocokkan jumlah serta sampel artikel dan izin sebelum/sesudah. Siapkan cadangan dan uji pemulihan sebelum penerapan pada data produksi. |
| Pencarian Turso | Buktikan FTS5 pada lingkungan uji setara target dan ukur hasil terhadap data contoh berbahasa Indonesia. Bila fitur atau kinerjanya belum memadai, catat keputusan dan uji alternatif kueri server berbatas dari segi relevansi, waktu respons, serta keamanan konten. |
| Cache Next.js | Uji publikasi, arsip, perubahan URL dan pengaturan, serta batas sesi. Gunakan `updateTag` dari Server Actions dan `revalidateTag` dari Route Handlers, lalu pilih profil berdasarkan kebutuhan kesegaran. Jika konfigurasi Cache Components memerlukan perubahan lebih luas, catat hasil uji dan strategi cache publik yang aman sebelum rilis. Rujuk panduan yang terpasang di `node_modules/next/dist/docs/`. |
| Alur jadwal, ekspor, dan integrasi | Gunakan lingkungan uji terpisah. Di Fase 2 buktikan pekerjaan terjadwal aman saat diulang dan bisa dipantau. Pengaktifan pengiriman massal, pembayaran, dan AI mengikuti hasil uji dan kesiapan pengelola masing-masing integrasi. |
| Privasi dan izin | Periksa izin di server untuk setiap aksi baru. Catat perubahan sensitif sejak Fase 1 dan perluas cakupan audit di Fase 6. Batasi akses data sumber, aduan, akun, kredensial, dan draf sehingga keluaran publik hanya memuat data yang disetujui untuk tampil. |

## Kriteria pengalaman pengguna untuk setiap rilis

- **Pengguna awam.** Uji tugas utama tiap peran dengan pengguna nonteknis di komputer dan HP. Catat apakah mereka menemukan aksi, menyelesaikan tugas tanpa bantuan teknis, memahami hasil, dan dapat memperbaiki kesalahan. Uji dengan bahasa Indonesia yang lazim di redaksi, contoh awal yang bisa langsung dipakai, dan pengaturan lanjutan yang muncul saat dibutuhkan.
- **HP mulai 360 px.** Verifikasi satu formulir atau editor responsif, ruang kerja `100dvh` di Ruang Redaksi, target sentuh 44 px untuk aksi baru, tombol naik/turun sebagai pilihan pengurutan, serta alur yang tetap bisa diselesaikan ketika keyboard tampil. Periksa luapan horizontal, scrollbar 4 px di HP dan 6 px di komputer, serta kegagalan simpan saat jaringan melemah.
- **Komputer dan aksesibilitas.** Gunakan ruang kerja penuh, permukaan matte, garis 1 px, geometri stabil, dan satu aksi utama BRH Crimson `#bf091c` per konteks. Verifikasi fokus keyboard, nama kontrol, dan kontras. [Standar UI BRH Indonesia](UI_GUIDELINES.md)
- **Perubahan berdampak publik.** Sediakan pratinjau untuk perubahan tata letak atau konten yang akan diterbitkan. Jelaskan dampak bila rubrik sudah dipakai atau URL akan berubah. Periksa pemulihan perubahan yang berisiko dan kegagalan yang dapat dicoba ulang.
- **Verifikasi teknis.** Jalankan lint, validasi Prisma bila relevan, build, dan pengujian alur terkait di lingkungan uji. Simpan hasil di tracker bersama perangkat dan skenario uji, serta keputusan rilis atau pemulihan.

## Ukuran keberhasilan

| Tujuan | Cara mengukur |
| --- | --- |
| Kendali tanpa developer | Daftar tugas yang sudah dirilis per peran. Target 100% tugas yang dinyatakan tersedia dapat diselesaikan lewat antarmuka dalam uji praktik tanpa bantuan teknis. |
| Mudah dipakai di HP | Catat tingkat keberhasilan dan waktu penyelesaian alur utama. Gunakan target masterplan kurang dari 3 menit untuk berita pertama dengan foto oleh pengguna baru melalui HP. |
| Portal cepat dan stabil | Rekam baseline beranda dan detail berita di `P1-01`. Bandingkan dalam kondisi pengujian yang serupa. Target masterplan LCP ≤ 2 detik, INP ≤ 200 milidetik, CLS ≤ 0,05. Catat data laboratorium dan lapangan secara terpisah saat tersedia. |
| Kepercayaan dan penemuan berita | Uji Box Redaksi, kanal koreksi dan hak jawab, serta tautan ralat menurut fase. Validasi bahwa canonical, metadata, sitemap, dan RSS konsisten dengan berita terbit. Pantau indeksasi dan temuan peninjauan kebijakan sebagai hasil terpisah. |
| Retensi dan kualitas baca | Setelah pengukuran tersedia, bandingkan pangsa pembaca kembali dan tingkat selesai baca pada periode yang setara. Catat baseline dan definisi metrik sebelum mengevaluasi dampak. |
