-- Kumpulan query siap pakai untuk dijalankan dari VSCode (SQLTools: blok -> Ctrl+E Ctrl+E)
USE mabar;

-- Ringkasan jumlah data
SELECT 'users' AS tabel, COUNT(*) AS jumlah FROM users
UNION ALL SELECT 'products', COUNT(*) FROM products
UNION ALL SELECT 'orders', COUNT(*) FROM orders
UNION ALL SELECT 'barters', COUNT(*) FROM barters
UNION ALL SELECT 'messages', COUNT(*) FROM messages
UNION ALL SELECT 'reports', COUNT(*) FROM reports;

-- Akun menunggu verifikasi KTM
SELECT id, nama, npm, email, ktm_path, created_at FROM users WHERE status = 'pending';

-- Verifikasi akun manual (alternatif dari halaman admin)
-- UPDATE users SET status = 'verified' WHERE email = 'email@contoh.com';

-- Produk beserta penjualnya
SELECT p.id, p.nama, p.harga, p.status, u.nama AS penjual
FROM products p JOIN users u ON u.id = p.user_id
ORDER BY p.created_at DESC;

-- Pesanan beserta pembeli & penjual
SELECT o.id, o.nama_produk, o.harga, o.status, b.nama AS pembeli, s.nama AS penjual
FROM orders o JOIN users b ON b.id = o.buyer_id JOIN users s ON s.id = o.seller_id
ORDER BY o.created_at DESC;

-- Laporan yang belum ditinjau
SELECT r.id, r.jenis, rp.nama AS pelapor, r.created_at
FROM reports r JOIN users rp ON rp.id = r.reporter_id
WHERE r.decision = '';

-- Fee platform yang sedang berlaku
SELECT * FROM platform_fee_history WHERE active = 1;
