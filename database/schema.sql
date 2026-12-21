-- =====================================================================
--  MABAR - Skema database (MySQL 8 / MariaDB 10.x bawaan Laragon)
--  Jalankan: npm run db:setup   (atau import file ini via HeidiSQL / phpMyAdmin / SQLTools)
--  PERINGATAN: file ini menghapus & membuat ulang semua tabel.
-- =====================================================================
CREATE DATABASE IF NOT EXISTS mabar CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE mabar;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS informasi_cod;
DROP TABLE IF EXISTS pembayaran_ewallet_qris;
DROP TABLE IF EXISTS pembayaran_transfer_bank;
DROP TABLE IF EXISTS pembayaran;
DROP TABLE IF EXISTS platform_fee_history;
DROP TABLE IF EXISTS report_evidence;
DROP TABLE IF EXISTS reports;
DROP TABLE IF EXISTS messages;
DROP TABLE IF EXISTS conversations;
DROP TABLE IF EXISTS barters;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS password_reset_codes;
DROP TABLE IF EXISTS users;
SET FOREIGN_KEY_CHECKS = 1;

-- ---------------------------------------------------------------------
-- USERS  (menggantikan data/users.json + data ktmSubmissions admin)
-- role   : 'user' | 'admin'
-- status : 'pending' (menunggu verifikasi KTM) | 'verified' | 'rejected'
-- ---------------------------------------------------------------------
CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(120) NOT NULL,
  npm VARCHAR(30) NOT NULL UNIQUE,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(10) NOT NULL DEFAULT 'user',
  status VARCHAR(12) NOT NULL DEFAULT 'pending',
  ktm_path VARCHAR(255) NULL,
  reject_reason VARCHAR(255) NOT NULL DEFAULT '',
  suspended_until DATETIME NULL,
  created_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- PRODUCTS  (menggantikan data/products.json)
-- status : 'Aktif' | 'Terjual' | 'Dilaporkan' | 'Ditarik'
-- ---------------------------------------------------------------------
CREATE TABLE products (
  id VARCHAR(40) PRIMARY KEY,
  user_id INT NOT NULL,
  nama VARCHAR(150) NOT NULL,
  kategori VARCHAR(60) NOT NULL,
  harga INT NOT NULL DEFAULT 0,
  kondisi VARCHAR(10) NOT NULL,
  deskripsi TEXT NULL,
  foto MEDIUMTEXT NOT NULL,
  status VARCHAR(15) NOT NULL DEFAULT 'Aktif',
  created_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX idx_products_status ON products(status);

-- ---------------------------------------------------------------------
-- TRANSAKSI = tabel orders  (class Transaksi)
-- nama_produk / foto_produk / harga adalah snapshot saat pesanan dibuat.
-- total_harga = harga x jumlah + biaya admin. batas_waktu = batas reservasi awal /
-- batas pembayaran setelah jadwal disetujui (pesanan yang belum dibayar dapat kedaluwarsa).
-- Data pembayaran -> tabel pembayaran (+ 2 subtipe), jadwal COD -> informasi_cod.
-- status : 'Menunggu Jadwal COD' | 'Menunggu Persetujuan COD' | 'Menunggu Pembaruan Jadwal'
--          | 'Menunggu Pembayaran' | 'COD Disetujui' | 'Selesai' | 'Dibatalkan'
-- 'Sudah Dibayar' dipertahankan untuk pesanan lama.
-- ---------------------------------------------------------------------
CREATE TABLE orders (
  id VARCHAR(40) PRIMARY KEY,
  product_id VARCHAR(40) NULL,
  buyer_id INT NOT NULL,
  seller_id INT NOT NULL,
  nama_produk VARCHAR(150) NOT NULL,
  foto_produk MEDIUMTEXT NOT NULL,
  harga INT NOT NULL,
  deskripsi TEXT NULL,
  jumlah INT NOT NULL DEFAULT 1,
  total_harga INT NOT NULL DEFAULT 0,
  serah_terima VARCHAR(100) NOT NULL DEFAULT 'Area Kampus',
  batas_waktu DATETIME NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'Menunggu Jadwal COD',
  created_at DATETIME NOT NULL,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL,
  FOREIGN KEY (buyer_id) REFERENCES users(id),
  FOREIGN KEY (seller_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX idx_orders_buyer ON orders(buyer_id);
CREATE INDEX idx_orders_seller ON orders(seller_id);

-- ---------------------------------------------------------------------
-- BARTERS  (menggantikan data/barters.json)
-- proposer = pengaju tawaran, owner = pemilik barang yang diincar
-- status : 'pending' | 'accepted' | 'rejected'
-- ---------------------------------------------------------------------
CREATE TABLE barters (
  id VARCHAR(40) PRIMARY KEY,
  proposer_id INT NOT NULL,
  owner_id INT NOT NULL,
  target_product_id VARCHAR(40) NOT NULL,
  offered_product_id VARCHAR(40) NOT NULL,
  tambahan_uang INT NOT NULL DEFAULT 0,
  pesan TEXT NULL,
  status VARCHAR(10) NOT NULL DEFAULT 'pending',
  proposer_confirmed TINYINT(1) NOT NULL DEFAULT 0,
  owner_confirmed TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL,
  FOREIGN KEY (proposer_id) REFERENCES users(id),
  FOREIGN KEY (owner_id) REFERENCES users(id),
  FOREIGN KEY (target_product_id) REFERENCES products(id) ON DELETE CASCADE,
  FOREIGN KEY (offered_product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX idx_barters_proposer ON barters(proposer_id);
CREATE INDEX idx_barters_owner ON barters(owner_id);

-- ---------------------------------------------------------------------
-- PEMBAYARAN  (class Pembayaran) - 1 transaksi = 1 pembayaran
-- jumlah = total_harga. platform_fee = potongan fee yang berlaku saat pesanan dibuat
-- (fee_percent = persentasenya). metode : 'QRIS' | 'Transfer Bank'
-- status : 'Menunggu' | 'Sudah Dibayar' | 'Terkonfirmasi'
-- Subtipe (pewarisan): PembayaranTransferBank & PembayaranEWalletQRIS
-- ---------------------------------------------------------------------
CREATE TABLE pembayaran (
  id VARCHAR(40) PRIMARY KEY,
  transaksi_id VARCHAR(40) NOT NULL UNIQUE,
  metode VARCHAR(20) NOT NULL DEFAULT 'QRIS',
  jumlah INT NOT NULL DEFAULT 0,
  fee_percent DECIMAL(5,2) NOT NULL DEFAULT 0,
  platform_fee INT NOT NULL DEFAULT 0,
  bukti_bayar VARCHAR(255) NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Menunggu',
  FOREIGN KEY (transaksi_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE pembayaran_transfer_bank (
  pembayaran_id VARCHAR(40) PRIMARY KEY,
  nama_bank VARCHAR(60) NOT NULL,
  nomor_rekening VARCHAR(40) NOT NULL,
  FOREIGN KEY (pembayaran_id) REFERENCES pembayaran(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE pembayaran_ewallet_qris (
  pembayaran_id VARCHAR(40) PRIMARY KEY,
  nama_ewallet VARCHAR(60) NOT NULL,
  kode_qris VARCHAR(120) NOT NULL,
  FOREIGN KEY (pembayaran_id) REFERENCES pembayaran(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- INFORMASI COD  (class InformasiCOD) - jadwal COD untuk jual-beli (transaksi_id)
-- ATAU barter (barter_id); salah satunya wajib terisi.
-- status_cod : 'Menunggu Persetujuan' | 'Disetujui'
-- ---------------------------------------------------------------------
CREATE TABLE informasi_cod (
  id VARCHAR(40) PRIMARY KEY,
  barter_id VARCHAR(40) NULL UNIQUE,
  transaksi_id VARCHAR(40) NULL UNIQUE,
  lokasi VARCHAR(150) NOT NULL DEFAULT 'Gedung MIPAT',
  waktu_pertemuan VARCHAR(80) NOT NULL DEFAULT '',
  catatan TEXT NULL,
  penjual_setuju TINYINT(1) NOT NULL DEFAULT 0,
  status_cod VARCHAR(30) NOT NULL DEFAULT 'Menunggu Persetujuan',
  change_reason VARCHAR(500) NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  CHECK ((barter_id IS NOT NULL) <> (transaksi_id IS NOT NULL)),
  FOREIGN KEY (barter_id) REFERENCES barters(id) ON DELETE CASCADE,
  FOREIGN KEY (transaksi_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- CHAT  (menggantikan data/chats.json)  user_a selalu < user_b
-- ---------------------------------------------------------------------
CREATE TABLE conversations (
  id VARCHAR(40) PRIMARY KEY,
  user_a INT NOT NULL,
  user_b INT NOT NULL,
  last_message TEXT NULL,
  last_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL,
  UNIQUE (user_a, user_b),
  FOREIGN KEY (user_a) REFERENCES users(id),
  FOREIGN KEY (user_b) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  conversation_id VARCHAR(40) NOT NULL,
  sender_id INT NOT NULL,
  product_id VARCHAR(40) NULL,
  text TEXT NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL,
  FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  FOREIGN KEY (sender_id) REFERENCES users(id),
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX idx_messages_conv ON messages(conversation_id);

-- ---------------------------------------------------------------------
-- LAPORAN  (menggantikan data/reports.json + admin.reports)
-- decision : '' (belum ditinjau) | 'valid' | 'invalid'
-- ---------------------------------------------------------------------
CREATE TABLE reports (
  id VARCHAR(40) PRIMARY KEY,
  reporter_id INT NOT NULL,
  reported_user_id INT NULL,
  product_id VARCHAR(40) NULL,
  order_id VARCHAR(40) NULL,
  jenis VARCHAR(100) NOT NULL,
  deskripsi TEXT NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'Menunggu Tinjauan Admin',
  decision VARCHAR(10) NOT NULL DEFAULT '',
  sanction VARCHAR(40) NOT NULL DEFAULT 'Peringatan',
  admin_note TEXT NULL,
  created_at DATETIME NOT NULL,
  FOREIGN KEY (reporter_id) REFERENCES users(id),
  FOREIGN KEY (reported_user_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX idx_reports_decision ON reports(decision);

CREATE TABLE report_evidence (
  id INT AUTO_INCREMENT PRIMARY KEY,
  report_id VARCHAR(40) NOT NULL,
  path MEDIUMTEXT NOT NULL,
  FOREIGN KEY (report_id) REFERENCES reports(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- PLATFORM FEE  (menggantikan admin.platformFee) - baris dengan active=1 = fee berlaku
-- ---------------------------------------------------------------------
CREATE TABLE platform_fee_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  effective_date VARCHAR(20) NOT NULL,
  percentage DECIMAL(5,2) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- NOTIFIKASI  (class Notifikasi)
-- jenis : 'barter' | 'pesanan' | 'pembayaran' | 'cod' | 'laporan' | 'verifikasi' | 'produk'
-- ---------------------------------------------------------------------
CREATE TABLE notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  jenis VARCHAR(30) NOT NULL,
  isi_pesan VARCHAR(300) NOT NULL,
  link VARCHAR(200) NULL,
  waktu DATETIME NOT NULL,
  status_baca TINYINT(1) NOT NULL DEFAULT 0,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE INDEX idx_notifications_user ON notifications(user_id, status_baca);

-- OTP email: one active reset code per user.
CREATE TABLE password_reset_codes (
  user_id INT PRIMARY KEY,
  code_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
