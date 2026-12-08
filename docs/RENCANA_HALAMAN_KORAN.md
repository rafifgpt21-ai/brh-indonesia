# Rencana Halaman Koran BRH Indonesia

**Usulan alamat** — `/koran`

**Status** — Rencana implementasi

## Bentuk halaman

Halaman dibuka langsung pada kepala koran BRH Indonesia. Judul utama besar dan padat berdampingan dengan foto berita. Di bawahnya, berita pendamping tersusun dalam kolom rapat dengan garis cetak dan keterangan foto. Judul, foto, dan isi lengkap setiap berita langsung menjadi bagian dari halaman. Untuk membaca dari berita pertama sampai berita yang lebih lama, pembaca cukup menggulir. Alamat baca tetap `/koran` sepanjang guliran.

Arah visual mengikuti halaman depan koran cetak pada contoh. Tata rupa `/koran` berdiri sendiri dengan identitas BRH Indonesia. Satu-satunya kontrol antarmuka yang terlihat adalah menu mengambang di bawah. Kepala koran, tanggal, judul, paragraf, foto, dan garis kolom merupakan bagian dari tata letak editorial.

## Tata rupa surat kabar

| Unsur | Perlakuan |
| --- | --- |
| Kepala koran | Masthead **BRH Indonesia** dalam serif tebal, hampir selebar kanvas. Satu warna merah tinta (`#a51c19`) untuk masthead. Tanggal WIB tercetak kecil di baris atas. Garis ganda tipis dan tebal mengakhiri kepala koran. |
| Berita utama | Judul hitam sangat besar dengan huruf condensed tebal, rapat, rata kiri, dan boleh pecah ke beberapa baris. Gunakan `Barlow Condensed` sebagai calon font. Baris pengantar lebih kecil hanya tampil bila memberi konteks tambahan. Foto utama berketerangan dan berkredit duduk di kanan pada layar lebar. |
| Berita pendamping | Judul lebih kecil, teks serif, dan keterangan foto rapat. Selang-seling antara susunan asimetris dan pita berita pendek. Gunakan garis vertikal atau horizontal tipis sesuai batas kolom. |
| Kertas dan tinta | Latar putih gading terang (`#f8f3e8`), tinta hampir hitam (`#171412`), sudut foto siku, dan talang kolom sempit. Bentuk koran datang dari tipografi, susunan kolom, dan garis. |
| Isi lengkap | Penulis, prosa, media, dan catatan redaksi mengikuti judul masing-masing. Gunakan serif sekitar `17–19px`. Pada layar lebar, blok prosa pendek dapat terbagi menjadi dua kolom. Gunakan baris sekitar `60–72ch` untuk naskah panjang agar pembaca dapat meneruskan guliran ke bawah. |
| Tanggal berikutnya | Kepala koran muncul sekali. Saat guliran berpindah tanggal, sisipkan baris tanggal WIB dengan garis cetak agar batas hari mudah dikenali. |

### Adaptasi layar

Ukuran judul dan talang bersifat cair. Susunan berpindah berdasarkan lebar konten. Gunakan satu urutan DOM dengan berita utama lebih dulu. Biarkan judul membungkus secara alami dan tampil penuh. Pasangkan artikel pendek yang panjangnya seimbang pada layar lebar. Beri naskah panjang atau media lebar ruang satu baris penuh agar urutan baca tetap jelas.

| Lebar awal untuk diuji | Susunan |
| --- | --- |
| Di bawah `640px` | Satu kolom penuh. Masthead tetap besar. Judul, foto, keterangan, dan ringkasan turun berurutan. |
| `640–1023px` | Dua kolom. Berita utama melintasi kedua kolom. Berita pendamping berjajar di bawah. |
| `1024–1439px` | Empat kolom dasar. Judul utama memakai tiga kolom dan foto memakai satu saat cukup lebar. Berita pendamping memakai pasangan kolom atau satu kolom sesuai panjangnya. |
| `1440px+` | Enam kolom dasar. Judul utama memakai empat kolom dan foto memakai dua. Pita berikutnya menggabungkan liputan berfoto dengan kolom berita yang lebih sempit. |

```text
Desktop                                  Ponsel
Selasa, 8 Desember 2026                  Selasa, 8 Desember 2026
          BRH INDONESIA                  BRH INDONESIA
═══════════════════════════════          ════════════════════════
JUDUL UTAMA           │ Foto utama       JUDUL UTAMA
Isi berita utama      │ Keterangan       Keterangan & isi berita
───────────────────────────────          ────────────────────────
Judul pendamping │ Judul pendamping      Judul pendamping
Isi berita       │ Isi berita            Isi berita
                  [ Menu ]                           [ Menu ]
```

Gunakan satu guliran dokumen. Sisakan ruang aman agar menu tidak menutupi baris terakhir dan dapat dijangkau pada ponsel dengan inset sistem. Pertahankan media dalam lebar kolom. Tabel yang lebar dapat digulir di wadah tabelnya. Bila foto kosong, beri judul dan teks ruang yang tersedia. Gunakan potret penulis Kolom Pakar jika sesuai dengan artikelnya.

## Menu mengambang

Saat tertutup, satu pemicu **Menu** berada di tengah bawah. Saat dibuka, panel kecil mengembang ke atas dari pemicu yang sama. Warnanya mengikuti tinta, kertas, dan garis koran. Tempatkan semua aksi navigasi, pemulihan, dan utilitas di dalam panel ini.

| Aksi | Kapan berguna |
| --- | --- |
| **Daftar berita** | Gulirkan dokumen ke judul yang sudah termuat. |
| **Ke atas** | Gulirkan dokumen kembali ke kepala koran. |
| **Ukuran teks** | Sesuaikan ukuran prosa dengan mempertahankan berita yang sedang dibaca. |
| **Salin tautan berita** | Salin tautan yang membuka posisi berita tersebut di Koran. |
| **Media berita** | Saat berita memuat audio, video, atau dokumen. Buka media dan kontrolnya di panel menu. |
| **Coba lagi** | Ulangi pemuatan kelompok berita jika jaringan gagal. |

Status pemuatan, arsip habis, dan kegagalan tampil di menu dengan pengumuman singkat bagi pembaca layar. Jika jaringan gagal, pemicu menu dapat menampilkan status koneksi agar pemulihan mudah ditemukan. Menu dapat diakses dari tab pertama, memiliki fokus yang terlihat, dan bisa ditutup dengan `Esc`. Berita yang dimuat otomatis mempertahankan fokus pembaca. Daftar berita yang panjang bergulir di dalam panel menu.

## Alur baca dan data

1. Render kepala koran dan kelompok pertama dari server. Mulai dengan empat berita lengkap. Pilih `isLead` terbaru dari berita pada hari terbaru di kelompok pertama. Gunakan berita terbaru jika belum ada penanda. Setiap berita tampil sekali.
2. Saat pembaca mendekati akhir konten, ambil kelompok berita lengkap berikutnya dan tambahkan di bawah dalam dokumen yang sama. Sisipkan batas tanggal WIB ketika hari berubah, termasuk jika batas jatuh di tengah kelompok. Lanjutkan sampai arsip habis.
3. Tampilkan judul sebagai heading cetak. Pembaca bergerak dari satu judul ke isi lengkapnya, lalu ke berita berikutnya dengan menggulir. Tautan ke berita lain di koleksi dapat menggulir ke jangkar berita tersebut jika sudah termuat. Rujukan luar dapat disalin lewat menu.
4. Jika koneksi terputus, pertahankan berita yang sudah tampil. **Coba lagi** mengulang permintaan yang gagal dan menyambung hasil pada posisi semula. Pemulihan terjadi di dokumen yang sama.

| Bagian | Rencana teknis |
| --- | --- |
| Rute dan tampilan | Buat `src/app/koran/page.tsx` dengan stylesheet khusus rute, kepala koran, serta menu bawah sendiri. Tautkan **Koran** dari navigasi portal desktop dan ponsel. Periksa benturan slug `/koran` dengan halaman CMS sebelum rilis. |
| Data berita | Gunakan proyeksi publik yang memuat judul, isi atau blok lengkap, media, penulis, dan catatan redaksi. Terapkan syarat `PUBLISHED`, tayang aktif, belum dihapus, `FREE`, dan layak tampil di koleksi publik. Urutkan dengan waktu terbit efektif (`publishedAt` atau `createdAt` untuk data lama) dan `id` sebagai pemecah seri. |
| Pemuatan bertahap | Gunakan Route Handler khusus Koran dengan kursor tervalidasi dan satu permintaan aktif per kursor. `IntersectionObserver` memicu pemuatan sebelum pembaca mencapai akhir kelompok. Deduplikasi `id` saat menggabungkan respons. Gunakan batas waktu awal sesi agar berita yang baru terbit hadir pada kunjungan berikutnya. Publikasi bertanggal mundur tetap bisa mengubah data lanjutan. |
| Perender berita | Pakai model blok dan sanitasi `ArticleContent` dengan tampilan koran. Tampilkan foto galeri berurutan, atribusi, ralat, hak jawab, label advertorial, dan entri liputan langsung yang sudah terbit. Aksi interaktif blok tersedia di menu saat relevan. |
| Cache dan performa | Kaitkan kelompok berita ke `CACHE_TAGS.ARTICLES` dan invalidasi `/koran` pada perubahan publikasi. Periksa status dan akses sebelum mengirim setiap kelompok. Prioritaskan foto utama, reservasi rasio foto, dan muat media lain sesuai jarak dari viewport atau saat digunakan. Ukur ukuran respons agar jumlah berita per kelompok dapat disesuaikan. |
| Jangkar dan akses tanpa JavaScript | Gunakan `id` stabil untuk tiap berita dan jangkar internal untuk navigasi menu. Tautan berbagi seperti `/koran?berita=<slug>#berita-<slug>` langsung merender kelompok yang memuat berita itu ketika dibuka. Server selalu merender kelompok pertama lengkap. Pemuatan otomatis kelompok berikutnya berjalan setelah JavaScript aktif. |
| SEO | Beri `/koran` metadata koleksi dan masukkan ke sitemap sesuai pengaturan indeksasi portal. Beri `noindex` pada variasi tautan posisi berita di Koran. Pertahankan URL kanonis masing-masing berita untuk indeks artikel. |

Umpan publik saat ini mengirim ringkasan dengan pagination bernomor. Kontrak Koran mengirim berita lengkap per kelompok dan kursor untuk menyambung guliran. Acuan data dan perender yang sudah ada tersedia di [data publik](../src/lib/public-data.ts), [umpan publik](../src/app/api/public/feed/route.ts), [perender artikel](../src/components/ArticleContent.tsx), dan [cache portal](../src/lib/cache-tags.ts).

## Urutan implementasi

1. Bangun kepala koran, susunan artikel utuh, dan menu bawah dengan data contoh. Uji bentuk halaman pada ponsel, tablet, desktop, dan layar lebar.
2. Sambungkan kelompok dari server, pemuatan berdasarkan kursor, pemulihan, dan tautan posisi. Periksa urutan saat redaksi menerbitkan berita di tengah sesi.
3. Sambungkan blok media, catatan redaksi, serta liputan. Uji navigasi menu, fokus keyboard, dan pembaca layar.
4. Verifikasi publikasi, pencabutan, sitemap, performa jaringan lambat, dan navigasi masuk dari portal.

## Kriteria selesai

- Pada lebar `320`, `390`, `768`, `1024`, `1440`, dan `2560px` serta zoom `200%`, susunan tetap terbaca tanpa gulir horizontal dokumen. Uji juga saat ponsel diputar di tengah artikel.
- Pada layar lebar, susunan menampilkan masthead dominan, berita utama dengan foto bersebelahan, dan kolom cetak yang rapat. Di ponsel, urutan baca tetap jelas dalam satu kolom.
- Menu bawah menjadi satu-satunya kontrol antarmuka yang terlihat. Navigasi, utilitas, dan pemulihan dapat dijangkau dari menu dengan sentuhan, keyboard, dan pembaca layar.
- Uji membaca tiga kelompok artikel lengkap berturut-turut hanya dengan menggulir. Setiap kelompok muncul di dokumen yang sama dan URL saat membaca tetap sama sampai arsip habis.
- Penerbitan baru, stempel waktu yang sama, dan percobaan ulang tidak menggandakan berita atau memindahkan posisi pembaca. Tautan posisi membawa pembaca langsung ke berita yang dimaksud di Koran.
- Kelompok pertama terbaca lengkap sebelum JavaScript aktif. Media berat dimuat sesuai kebutuhan. Pencabutan atau pembatasan akses mencegah pengiriman berita lengkap pada permintaan berikutnya.
