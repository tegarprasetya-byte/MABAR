# Migrasi MABAR MySQL ke PostgreSQL

Database tujuan: mabar-db, schema mabar, region Singapore. Skema telah diterapkan di Supabase; jangan jalankan ulang schema.sql pada project aktif. Database asal tidak diubah.

## Migrasi data dari komputer yang menjalankan MySQL

1. Backup database dan folder uploads. Jangan unggah backup berisi KTM, bukti bayar, password hash atau kredensial ke repository publik.
2. Ambil branch fix/auth-validation. Di checkout lokal, jalankan npm ci lalu npm install --no-save --package-lock=false pg.
3. Isi variabel lingkungan lokal melalui terminal atau secret manager (jangan commit dan jangan kirim dalam chat):
   - MABAR_SOURCE_HOST, MABAR_SOURCE_PORT (3306 jika tidak diisi), MABAR_SOURCE_USER, MABAR_SOURCE_PASSWORD, MABAR_SOURCE_DB.
   - MABAR_SOURCE_TIMEZONE: zona waktu yang benar untuk tanggal MySQL (contoh +07:00 hanya bila data lama memang WIB).
   - MABAR_TARGET_DATABASE_URL: connection string session pooler atau direct connection milik mabar-db, dari dashboard Supabase.
   - MABAR_TARGET_CA_FILE: sertifikat CA Supabase jika diperlukan untuk verifikasi TLS.
4. Jalankan node scripts/migrate-mysql-postgres.js untuk simulasi. Script membaca snapshot MySQL read-only, memeriksa jumlah record, lalu rollback baris tujuan. Sequence PostgreSQL bukan transaksional dan dapat berubah walaupun dry run; script mengatur ulang sequence saat migrasi aktual.
5. Jika hasil simulasi benar, jalankan node scripts/migrate-mysql-postgres.js --commit. Script menolak target yang sudah berisi data. Kolom prodi tidak disalin; OTP lama tidak disalin; primary key dipertahankan.
6. Pindahkan file uploads yang diperlukan ke penyimpanan privat dan hubungkan referensinya. Script hanya memindahkan metadata, bukan file. Tinjau akun demo dan barter accepted lama sebelum mengaktifkan aplikasi.

## Status aplikasi
Cloudflare Pages menampilkan preview. Endpoint /health menguji konektivitas REST menggunakan fungsi invoker mabar_health tanpa membaca data bisnis. Endpoint bisnis masih dinonaktifkan sampai port backend dari mysql2/Express ke runtime Cloudflare dan PostgreSQL serta penyimpanan file selesai diuji.
