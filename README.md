# MABAR (Marketplace & Barter Mahasiswa) — versi MySQL / Laragon

Backend Node.js + Express, data di **MySQL Laragon** (database `mabar`), frontend HTML/JS statis.
Seluruh penyimpanan JSON lama (`data/*.json`) sudah diganti tabel SQL.

## 1. Menjalankan (Windows + Laragon + VSCode)

1. Buka **Laragon → Start All** (pastikan MySQL/MariaDB hijau, port 3306).
2. Buka folder proyek ini di VSCode, lalu terminal (`Ctrl+``):
   ```bash
   npm install
   npm run db:setup     # KHUSUS database baru: membuat tabel dan admin, menghapus tabel lama jika ada
   npm start            # lalu buka http://localhost:3000
   ```
3. Kalau MySQL Laragon kamu memakai password / port lain, ubah `.env` (salinan dari `.env.example`).

> `npm run db:setup` **menghapus & membuat ulang semua tabel**. Jalankan hanya saat awal / ingin reset data.
> `npm run db:schema` = hanya struktur tabel tanpa data contoh.

## 2. Bekerja dengan SQL di VSCode

- Pasang ekstensi yang direkomendasikan (VSCode akan menawarkan otomatis): **SQLTools** + **SQLTools MySQL/MariaDB**.
- Koneksi sudah disiapkan di `.vscode/settings.json` (`MABAR (Laragon)`: 127.0.0.1:3306, user `root`, tanpa password).
  Buka ikon SQLTools di sidebar → klik koneksi → *Connect*.
- Buka `database/queries.sql`, blok satu query, tekan `Ctrl+E` lalu `Ctrl+E` untuk menjalankan.
- Struktur tabel ada di `database/schema.sql`, data awal di `database/seed.sql`.
- Alternatif GUI bawaan Laragon: HeidiSQL / phpMyAdmin (Menu Laragon → Database).

## 3. Akun contoh (dari seed)

| Peran | Login (email / NPM) | Password |
|---|---|---|
| Admin | `admin` | `123` |
| Pengguna utama | `aguswikwok1122@gmail.com` | `123` |
| Pengguna (data lama) | `tegarprasetya063@gmail.com` | `123456789` |
| Penjual lain | `agus.s@unila.ac.id`, `nadia.k@unila.ac.id`, `rafi.a@unila.ac.id`, dll | `123` |
| Menunggu verifikasi | `mahasiswa@unila.ac.id` dan 4 pengajuan KTM | `123` |

Semua akun contoh adalah data demo: hapus / ganti passwordnya sebelum dipakai sungguhan.

## 4. Peta class diagram -> tabel -> endpoint

Struktur kode mengikuti class diagram. Perbedaan yang disengaja ada di tabel paling bawah.

| Class diagram | Tabel MySQL | Endpoint utama |
|---|---|---|
| User / Mahasiswa / Admin | `users` (kolom `role`: `user` = Mahasiswa, `admin` = Admin) | `/api/auth/*`, `/api/profile`, `/api/admin/ktm` |
| Produk | `products` | `/api/products` |
| Transaksi | `orders` (+ `total_harga`, `batas_waktu`) | `/api/orders`, `PATCH /:id/cancel`, `/:id/complete` |
| Pembayaran | `pembayaran` | `PUT /api/orders/:id/payment` (hanya setelah persetujuan COD) |
| PembayaranTransferBank | `pembayaran_transfer_bank` (nama_bank, nomor_rekening) | (lewat pembayaran) |
| PembayaranEWalletQRIS | `pembayaran_ewallet_qris` (nama_ewallet, kode_qris) | (lewat pembayaran) |
| InformasiCOD | `informasi_cod` (`transaksi_id` ATAU `barter_id`) | `PUT /api/orders/:id/schedule`, `PUT /api/barters/:id/cod` |
| Barter | `barters` | `/api/barters` |
| Chat | `conversations` + `messages` (+ `product_id`) | `/api/chats` |
| Laporan | `reports` (+ `order_id`) + `report_evidence` | `/api/reports`, `/api/admin/reports` |
| Notifikasi | `notifications` | `/api/notifications` |
| (tambahan) PlatformFee | `platform_fee_history` | `/api/admin/platform-fee` |

Catatan:
- Pesanan yang belum dibayar sampai `batas_waktu` (24 jam) otomatis berstatus `Dibatalkan`.
- Notifikasi dikirim otomatis saat: pesanan baru, bukti bayar, konfirmasi bayar, jadwal COD, barter masuk/dibalas, laporan, keputusan admin, verifikasi KTM, produk ditarik/disetujui.
- Mahasiswa dan Admin tidak punya tabel sendiri, cukup kolom `role` di `users`.

## 5. Yang diperbaiki dari versi sebelumnya

**Fungsional**
- API sebelumnya **tanpa login**: siapa pun bisa menghapus produk/mengubah data orang lain. Sekarang ada sesi (token), semua endpoint wajib login, `/api/admin/*` hanya admin, dan setiap data dicek kepemilikannya.
- Setelah login, halaman sebelumnya hanya `alert`. Sekarang diarahkan ke beranda (admin ke dashboard admin) dan nama di pojok kanan atas ikut akun yang login. Klik nama = keluar.
- "Penjual" produk sebelumnya hardcode "Ahmad Agus"; sekarang diambil dari akun pembuat produk.
- Verifikasi KTM admin dulu memakai data dummy terpisah — user yang mendaftar **tidak pernah bisa jadi terverifikasi**. Sekarang admin memproses akun asli di tabel `users`; alasan penolakan tampil saat login; user yang ditolak bisa daftar ulang.
- Tombol Chat (detail produk, daftar barter, jadwal COD) dan Laporkan (detail produk, jadwal COD) dulu hanya `alert/prompt` palsu. Sekarang membuka chat sungguhan dan form laporan (terhubung ke produk).
- Chat sekarang antar-user sungguhan (dulu satu daftar global).
- Pesanan dengan ID tidak dikenal dulu mengembalikan data pesanan **palsu**; sekarang 404. Produk tak dikenal tidak lagi diam-diam jadi produk pertama.
- Link ke `admin-tinjau-laporan.html` rusak (file bernama `.htm`) — diperbaiki. Halaman tinjau laporan hanya bisa menampilkan laporan pertama — sekarang bisa memilih lewat dashboard.
- Tombol "Proses Pesanan" di profil dulu selalu membuka pesanan demo; sekarang membuka pesanan yang dipilih.
- Pesanan menyimpan snapshot **fee platform** yang berlaku saat dibuat (`fee_percent`, `fee_amount`).
- Sanksi admin kini berefek: *Tarik Produk* menarik produk, *Tangguhkan Akun Sementara* memblokir akun 7 hari. Produk yang dilaporkan masuk antrean moderasi (status `Dilaporkan`) sampai admin memutuskan.

**Keamanan**
- Password disimpan sebagai hash (scrypt), bukan teks biasa.
- Ekstensi file upload diambil dari tipe file (dulu dari nama file, jadi `.html` bisa menyamar sebagai gambar → XSS).
- Teks dari pengguna di-escape sebelum masuk `innerHTML` (nama produk, chat, deskripsi, dst.).
- Reset password mahasiswa kini membutuhkan OTP email sekali pakai. Akun admin tetap tidak bisa direset lewat halaman ini.
- Validasi tambahan: NPM unik, format email, password min. 6 karakter, harga tidak boleh negatif/bukan angka, KTM wajib diunggah saat daftar.

## 6. Batasan yang perlu kamu tahu

- **Belum diuji di MySQL Laragon sungguhan.** Saya menguji seluruh logika backend (143 skenario: login, KTM, produk, order, barter, chat, laporan, admin, upload) memakai SQLite dengan skema & data yang sama. Hal yang bisa saja berbeda di MySQL ada pada `schema.sql`/`seed.sql` dan versi `mysql2`; kalau `npm run db:setup` menampilkan error, kirim pesan errornya ke saya.
- Frontend diperiksa secara statis (sintaks JS, link, endpoint), belum diklik di browser.
- Reset password memakai OTP email (lihat konfigurasi di bawah). Pengiriman nyata harus diuji sebelum produksi.
- Foto KTM tersimpan di `/uploads` yang bisa dibuka siapa pun yang tahu URL-nya. Untuk produksi, pindahkan ke penyimpanan yang butuh login.
- Alur barter yang diterima menuju halaman Pesanan akan membeli produk dengan harga penuh; tambahan uang barter belum dihitung di pesanan. Jadwal COD barter sudah ada di backend (`PUT /api/barters/:id/cod`) tetapi belum punya halaman sendiri.
- Pembeli dapat membatalkan pesanan sebelum pembayaran; validasi bukti simulasi dilakukan oleh sistem, bukan penjual.
- Pembeli mengonfirmasi barang diterima setelah jadwal disetujui dan pembayaran terkonfirmasi; transaksi selesai dan produk ditandai Terjual.
- `AUTH_SECRET` di `.env` sebaiknya diganti teks acak.

## Migrasi akun dan OTP (tanpa reset database)

- Gunakan Node.js 18+ (disarankan versi LTS yang masih didukung).
- Backup database dan folder uploads. Impor backup ke database baru untuk pengujian; arahkan DB_NAME ke salinan tersebut, bukan database lama.
- Jalankan database/migrations/001-align-user.sql pada salinan tersebut. Jangan menjalankan db:setup, db:demo, db:schema atau schema.sql pada data lama.
- Setelah memverifikasi salinan data, hapus kolom prodi hanya pada salinan database: ALTER TABLE users DROP COLUMN prodi; Aplikasi tidak lagi menggunakan kolom tersebut. Simpan database asli utuh.
- Konfigurasikan BREVO_API_KEY dan RESET_SENDER_EMAIL (alamat pengirim terverifikasi di Brevo) di environment server. Jangan commit kredensial. Jika belum tersedia, reset akan mengembalikan status 503.
- Uji login, permintaan OTP, OTP salah, kedaluwarsa, penggunaan ulang, reset berhasil, serta login ulang menggunakan password baru. OTP berlaku 10 menit, maksimal 5 tebakan per kode, jeda kirim 60 detik per akun.
- Semua sesi yang dibuat sebelum perubahan credentialVersion harus login ulang. Password lama tetap berlaku selama tidak direset.

## Catatan transaksi sebelum deploy

- Pembayaran masih menggunakan mode simulasi (`MABAR_PAYMENT_MODE=simulation`); belum ada payment gateway atau pencairan otomatis. Jangan transfer dana nyata.
- **Alur pesanan jual beli:** buat pesanan → pembeli mengajukan lokasi/waktu COD (WIB) → penjual meninjau atau meminta perubahan → pembeli memperbarui jadwal bila ditolak → penjual menyetujui → pembeli bayar ke sistem → COD → pembeli mengonfirmasi barang diterima → selesai. Pembayaran terkunci sebelum persetujuan; jadwal terkunci setelah persetujuan. Batas pembayaran adalah 24 jam sejak persetujuan atau waktu COD, mana yang lebih dahulu. Reservasi yang belum diajukan bertahan 24 jam; saat jadwal sedang ditinjau, timer pembayaran belum berjalan. Pesanan lama yang telah terkonfirmasi dibayar tidak ditagih ulang.
- Barter memiliki COD tersendiri; kedua pihak mengonfirmasi penyerahan barang/tambahan uang.
- Terapkan migration 002 pada salinan database setelah 001. Tinjau barter accepted lama sebelum mengaktifkan aplikasi karena reservasi historis belum dapat disimpulkan otomatis.
- Dokumen KTM/bukti bayar/laporan dilindungi pada endpoint aplikasi. Jika file asli pernah di-commit ke repository publik, perlindungan endpoint tidak menghapus akses historis GitHub. Audit file dan riwayat sebelum deploy.

- Jalankan `npm test` (Node.js 22.13+) untuk regresi validasi dan alur pesanan kedua backend dengan SQLite lokal. Pengujian ini tidak menggantikan uji MySQL dan browser.
- NPM dan email terverifikasi tidak bisa diubah langsung melalui profil; perubahan identitas memerlukan verifikasi admin. Nama tetap dapat diperbarui.
