-- =====================================================================
--  MABAR - Data awal (seed)
--  Diturunkan dari data JSON versi lama + data demo bawaan controller lama.
--  SEMUA akun demo memakai password "123" kecuali akun Tegar (password lamanya dipertahankan).
--  Password disimpan sebagai hash scrypt. HAPUS/GANTI akun demo sebelum dipakai sungguhan.
-- =====================================================================
USE mabar;
SET NAMES utf8mb4;

INSERT INTO users (id, nama, prodi, npm, email, password_hash, role, status, ktm_path, reject_reason, suspended_until, created_at) VALUES
(1, 'Admin Demo', '', '2215061099', 'admin', 'scrypt$1699a085b1bd152e43062b8f9e3ce958$d9521dbcabcbc7d3815db10c14be32b49dac133b16f3748a1849b18ed9add2a6148f60f0884dd5c7fd4da32928a87a3ad9819e8060cc2b354cb1dd64bd893e8f', 'admin', 'verified', NULL, '', NULL, '2026-11-29 15:21:00'),
(2, 'Mahasiswa Terdaftar', '', '2215061001', 'mahasiswa@unila.ac.id', 'scrypt$cdc289e6e08077742cf5f851c6102fa2$c48c714b19c0ce309f22398098b35ae5cff71e6ccfaa1e9cb2597be99c256de7b521fe5741f9316c3bbe5318297473d5e622b95cd0e2e0a9a024f775318e92c4', 'user', 'pending', '/uploads/ktm-1796021234975-219533543.png', '', NULL, '2026-11-29 15:22:00'),
(3, 'Tegar Prasetya Ramadhan Murti', '', '2517052028', 'tegarprasetya063@gmail.com', 'scrypt$5e5703896a90b4486a006cfdcafa0aa0$3622ea17387d6f71dbbc4defdb93299c8aa5d7184416912567645f78c18682a27ac7036d580100d76e43ea2c4c911f1883303383ec41bca57a76931969f08c28', 'user', 'verified', '/uploads/ktm-1796021411252-328863051.png', '', NULL, '2026-11-29 15:23:00'),
(4, 'Ahmad Agus Wikwok', 'Sistem Informasi', '2516283473', 'aguswikwok1122@gmail.com', 'scrypt$7866cc4eaf4de7b19210b406398ef4a8$ed1ac2b64dde2620ce74315a424bff4d5a3c23b3dadbecb6c640850f7b8a808adc72ab3128025a337f7d608ae94f1fc81b2dae84219286b056cd0ecc113d39e1', 'user', 'verified', NULL, '', NULL, '2026-11-29 15:24:00'),
(5, 'Agus S.', 'Kimia', '2515000005', 'agus.s@unila.ac.id', 'scrypt$fbbb767144c188b8829d1fefbbbd62bd$e68ad664f918277aedc5705fd92a0febc220799c6814d4255831d89abaadbec0de1b1a78c269a37b915293243613f3e5ccdf84667d5799794299b3b6be9df6b0', 'user', 'verified', NULL, '', NULL, '2026-11-29 15:25:00'),
(6, 'Nadia K.', 'Hukum', '2515000006', 'nadia.k@unila.ac.id', 'scrypt$80d7133c9a6e6fb4fd439a777eb44fab$67bc377cafc9d5fded04d733ab89dcf5078805833fcc9d068a90fdde017376a864b5cfe19f0e193bed3288809da0d17a99ffffd93b06894265cb2a06a77bd919', 'user', 'verified', NULL, '', NULL, '2026-11-29 15:26:00'),
(7, 'Rafi A.', 'Fisika', '2515000007', 'rafi.a@unila.ac.id', 'scrypt$fd68abfda46912152dd5fc27747435f4$d96322e9fd70e635adde46d7111ad88db043f597ac610ac59a687ffc8c8e47abe143dbc7c2f148c299b0cb846af75f1dc59685d8b66b2e14ddbc418255a8a82b', 'user', 'verified', NULL, '', NULL, '2026-11-29 15:27:00'),
(8, 'Fajar S.', 'Matematika', '2515000008', 'fajar.s@unila.ac.id', 'scrypt$bf2eecbac880971bb4d75e2dae258313$519bbf357474bb67ac4b149686bebb7170ee5462f30fe6bf1111d5c0c725e561e28be179d3659507920ae873099b34b22248fe6e0ab0bebe08466f6b5a28d6a6', 'user', 'verified', NULL, '', NULL, '2026-11-29 15:28:00'),
(9, 'Sinta M.', 'Biologi', '2515000009', 'sinta.m@unila.ac.id', 'scrypt$acfe33352cf5aa9b7794fe6e8b4b2064$e31aa88fd5799ec26b15a83dc4f2225592807fd15dde3bbffeb3ae14f0bcf0576f41c780b316be73b8eec1cf92f16cc52c560925bf8235817127833f6416c99a', 'user', 'verified', NULL, '', NULL, '2026-11-29 15:29:00'),
(10, 'Dina P.', 'Sosiologi', '2515000010', 'dina.p@unila.ac.id', 'scrypt$2ab83bd808fc990be4fc9871d7136f2b$4c8ba7d992d93a15dfbf45e7b30df8ce7f53d39cf9d9df2f7a5a5892ecad6ea91b5a4aa879273e74d80f7329e606c4e2daa1f82d7974dea37831c6ddcfd86025', 'user', 'verified', NULL, '', NULL, '2026-11-29 15:30:00'),
(11, 'Bunga P.', 'Sistem Informasi', '2515000011', 'bunga.p@unila.ac.id', 'scrypt$b38e1416f4a1066b27e67988eda5ba10$2f0c98c63c131d5c9a12092ad81cb84a2d2c7a57ecfb8eff600333a0e04e062baf98db6fc26e1a31ca48b41140bf55b1f61e2bc470eec90be406f7cad4dc1090', 'user', 'verified', NULL, '', NULL, '2026-11-29 15:31:00'),
(12, 'Nadia D.', 'Ilmu Komputer', '2515000012', 'nadia.d@unila.ac.id', 'scrypt$cf50e425fad6fab73879d335b5682887$6b9006140ba191611787b035e12bf7b3a62b9f73d06204ce15deb7fc20a8a708107355c5f631f0e71888a8f9d4e6e2945e0165ef010e66f2dbbd7e8d2f6e917b', 'user', 'verified', NULL, '', NULL, '2026-11-29 15:32:00'),
(13, 'Unaa', 'Teknik Sipil', '2515000013', 'unaa@unila.ac.id', 'scrypt$93636f204ae19db5bd22a33e78c59824$442bac8d29db85ab9a6ef73646a297aae5ef7b0b18dca80fe1f9a10f539eea2d37449e8574ebdd284d269c281f5863a8d0b7479115a3db7ab4381d8644352952', 'user', 'verified', NULL, '', NULL, '2026-11-29 15:33:00'),
(14, 'Bunga Wulan', 'Sistem Informasi', '2515000014', 'bunga.wulan@unila.ac.id', 'scrypt$454cd6d6df346b581b256eb2858f93cd$fbdc4771968bc731c7103f3de00e60292b6a739c3cb35ed16febe8dfb2e68833ef122cad01e630798a60cafedc3fd4e724da32c890960560b2299a422965fbd8', 'user', 'verified', NULL, '', NULL, '2026-11-29 15:34:00'),
(15, 'Permata', 'Akuntansi', '2515000015', 'permata@unila.ac.id', 'scrypt$05ff265e4c7e2dac1f205f4de7dab0df$e73e23aec8328d82d67ee1b49a731d072bff7db7ed567b0a6486bfda9719a826ee3ef185c34484eaca93b7855cd65d1568b733f89bd30c8d8a7acb0474fdea03', 'user', 'verified', NULL, '', NULL, '2026-11-29 15:35:00'),
(16, 'Flow', 'Ilmu Komputer', '2515000016', 'flow@unila.ac.id', 'scrypt$12b5ff78dedbc40b0989ba62b63f641f$6ee894a2ad77f8407519d3a4397b5cf6a430e5cf7271b8d3b191e416dd3529519b83b0f10aaefd623164ce1dd19aa9b94d97275abd7aed0df83d605854886564', 'user', 'verified', NULL, '', NULL, '2026-11-29 15:36:00'),
(17, 'Bunga Wulan Sari', 'Sistem Informasi', '2517052021', 'bunga.wulan.sari@student.unila.ac.id', 'scrypt$33e9f3c4ab2eee223aeee8279146a525$7e7e0590b6c484626d2d073d792b681eb4d8b976f901ef790f67de2fa079ec1a931337b66c01b4d63bdc13744dd1c0bd455f721b91a5851bfa44f15052fc640c', 'user', 'pending', '/uploads/ktm-1796021246235-873005454.png', '', NULL, '2026-11-29 15:37:00'),
(18, 'Bunga Permata Sari', 'Sistem Informasi', '2517052022', 'bunga.permata.sari@student.unila.ac.id', 'scrypt$c15acbf21d59659c32aab4e201edceac$893245f4bf7bf43e05ee8b7db95bb92115d9c97738a023c8800a4a3697db674b7f433f8d8ee85d8267c1fdeb87f0fc7a0ca3830211a6ef020c647fdfe8e32350', 'user', 'pending', '/uploads/ktm-1796021335891-875753764.png', '', NULL, '2026-11-29 15:38:00'),
(19, 'Rista Aprilia', 'Ilmu Komputer', '2517052023', 'rista.aprilia@student.unila.ac.id', 'scrypt$5cc1979e1024f1f03c08624eee154510$951b8d8be50aeca3f5f61db8a6f2c1b81457f42c1e0a9927cc20e4143cc43ccef3d6a713742f83889a1c04aefb9f3439a26e0e4f1e187210ff0ed42a88539fe4', 'user', 'pending', NULL, '', NULL, '2026-11-29 15:39:00'),
(20, 'Tegar Prasetya', 'Teknik Informatika', '2517052024', 'tegar.prasetya@student.unila.ac.id', 'scrypt$e8b5cf750bef697f5780423c318163b4$fdc94a223a4dc050bb54bf83315bd3ffd0d75cddd2c7a475c67b0dec3d7839105667ff6271803379aebbb443d7a6d593a841353f4984ae263e9fda300e114098', 'user', 'pending', NULL, '', NULL, '2026-11-29 15:40:00');

INSERT INTO products (id, user_id, nama, kategori, harga, kondisi, deskripsi, foto, status, created_at) VALUES
('prod-1', 5, 'Jas Lab', 'Fashion', 75000, 'Bekas', 'Jas lab putih, kondisi baik, ukuran L.
Bisa COD di area kampus.', 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22300%22%20height%3D%22220%22%20viewBox%3D%220%200%20300%20220%22%3E%0A%20%20%20%20%3Crect%20width%3D%22300%22%20height%3D%22220%22%20fill%3D%22%23E9EEF2%22%2F%3E%0A%20%20%20%20%3Ctext%20x%3D%2250%25%22%20y%3D%2254%25%22%20font-size%3D%2282%22%20text-anchor%3D%22middle%22%20dominant-baseline%3D%22middle%22%3E%F0%9F%A5%BC%3C%2Ftext%3E%0A%20%20%3C%2Fsvg%3E', 'Aktif', '2026-11-30 08:00:00'),
('prod-2', 6, 'Rok Putih', 'Fashion', 75000, 'Bekas', 'Rok putih bahan drill tebal, jarang dipakai, ukuran M.', 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22300%22%20height%3D%22220%22%20viewBox%3D%220%200%20300%20220%22%3E%0A%20%20%20%20%3Crect%20width%3D%22300%22%20height%3D%22220%22%20fill%3D%22%23EFE6DD%22%2F%3E%0A%20%20%20%20%3Ctext%20x%3D%2250%25%22%20y%3D%2254%25%22%20font-size%3D%2282%22%20text-anchor%3D%22middle%22%20dominant-baseline%3D%22middle%22%3E%F0%9F%91%97%3C%2Ftext%3E%0A%20%20%3C%2Fsvg%3E', 'Aktif', '2026-11-30 07:59:00'),
('prod-3', 4, 'Headset Bluethooth', 'Elektronik', 120000, 'Bekas', 'TWS Bluetooth suara jernih, baterai awet 4 jam, lengkap dengan case.', 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22300%22%20height%3D%22220%22%20viewBox%3D%220%200%20300%20220%22%3E%0A%20%20%20%20%3Crect%20width%3D%22300%22%20height%3D%22220%22%20fill%3D%22%23D8D8D8%22%2F%3E%0A%20%20%20%20%3Ctext%20x%3D%2250%25%22%20y%3D%2254%25%22%20font-size%3D%2282%22%20text-anchor%3D%22middle%22%20dominant-baseline%3D%22middle%22%3E%F0%9F%8E%A7%3C%2Ftext%3E%0A%20%20%3C%2Fsvg%3E', 'Terjual', '2026-11-30 07:58:00'),
('prod-4', 4, 'Charger Laptop', 'Elektronik', 70000, 'Bekas', 'Adaptor charger laptop 65W original, kabel mulus normal.', 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22300%22%20height%3D%22220%22%20viewBox%3D%220%200%20300%20220%22%3E%0A%20%20%20%20%3Crect%20width%3D%22300%22%20height%3D%22220%22%20fill%3D%22%233B5238%22%2F%3E%0A%20%20%20%20%3Ctext%20x%3D%2250%25%22%20y%3D%2254%25%22%20font-size%3D%2282%22%20text-anchor%3D%22middle%22%20dominant-baseline%3D%22middle%22%3E%F0%9F%94%8C%3C%2Ftext%3E%0A%20%20%3C%2Fsvg%3E', 'Aktif', '2026-11-30 07:57:00'),
('prod-5', 4, 'Sepatu Bekas', 'Fashion', 130000, 'Bekas', 'Sneakers putih ukuran 41, sol masih tebal dan nyaman dipakai kuliah.', 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22300%22%20height%3D%22220%22%20viewBox%3D%220%200%20300%20220%22%3E%0A%20%20%20%20%3Crect%20width%3D%22300%22%20height%3D%22220%22%20fill%3D%22%23DFDDD8%22%2F%3E%0A%20%20%20%20%3Ctext%20x%3D%2250%25%22%20y%3D%2254%25%22%20font-size%3D%2282%22%20text-anchor%3D%22middle%22%20dominant-baseline%3D%22middle%22%3E%F0%9F%91%9F%3C%2Ftext%3E%0A%20%20%3C%2Fsvg%3E', 'Aktif', '2026-11-30 07:56:00'),
('prod-6', 7, 'Kipas Angin Mini', 'Elektronik', 40000, 'Bekas', 'Kipas meja portable rechargeable, angin kencang cocok untuk meja kos.', 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22300%22%20height%3D%22220%22%20viewBox%3D%220%200%20300%20220%22%3E%0A%20%20%20%20%3Crect%20width%3D%22300%22%20height%3D%22220%22%20fill%3D%22%23DCEBF7%22%2F%3E%0A%20%20%20%20%3Ctext%20x%3D%2250%25%22%20y%3D%2254%25%22%20font-size%3D%2282%22%20text-anchor%3D%22middle%22%20dominant-baseline%3D%22middle%22%3E%F0%9F%8C%80%3C%2Ftext%3E%0A%20%20%3C%2Fsvg%3E', 'Dilaporkan', '2026-11-30 07:55:00'),
('prod-7', 8, 'Rice Cooker', 'Perlengkapan Kos', 120000, 'Bekas', 'Magic com mini 1.2L normal siap pakai, panci anti lengket masih bagus.', 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22300%22%20height%3D%22220%22%20viewBox%3D%220%200%20300%20220%22%3E%0A%20%20%20%20%3Crect%20width%3D%22300%22%20height%3D%22220%22%20fill%3D%22%23E4ECF1%22%2F%3E%0A%20%20%20%20%3Ctext%20x%3D%2250%25%22%20y%3D%2254%25%22%20font-size%3D%2282%22%20text-anchor%3D%22middle%22%20dominant-baseline%3D%22middle%22%3E%F0%9F%8D%9A%3C%2Ftext%3E%0A%20%20%3C%2Fsvg%3E', 'Aktif', '2026-11-30 07:54:00'),
('prod-8', 7, 'Lampu Belajar LED', 'Elektronik', 30000, 'Baru', 'Lampu meja belajar LED leher fleksibel, hemat daya, kondisi baru.', 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22300%22%20height%3D%22220%22%20viewBox%3D%220%200%20300%20220%22%3E%0A%20%20%20%20%3Crect%20width%3D%22300%22%20height%3D%22220%22%20fill%3D%22%23D6E8EC%22%2F%3E%0A%20%20%20%20%3Ctext%20x%3D%2250%25%22%20y%3D%2254%25%22%20font-size%3D%2282%22%20text-anchor%3D%22middle%22%20dominant-baseline%3D%22middle%22%3E%F0%9F%92%A1%3C%2Ftext%3E%0A%20%20%3C%2Fsvg%3E', 'Aktif', '2026-11-30 07:53:00'),
('prod-9', 9, 'Meja Lipat', 'Perlengkapan Kos', 25000, 'Bekas', 'Meja lipat laptop warna tosca, kaki kokoh ada slot gelas & tablet.', 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22300%22%20height%3D%22220%22%20viewBox%3D%220%200%20300%20220%22%3E%0A%20%20%20%20%3Crect%20width%3D%22300%22%20height%3D%22220%22%20fill%3D%22%23D5ECE9%22%2F%3E%0A%20%20%20%20%3Ctext%20x%3D%2250%25%22%20y%3D%2254%25%22%20font-size%3D%2282%22%20text-anchor%3D%22middle%22%20dominant-baseline%3D%22middle%22%3E%F0%9F%AA%91%3C%2Ftext%3E%0A%20%20%3C%2Fsvg%3E', 'Aktif', '2026-11-30 07:52:00'),
('prod-10', 10, 'Tas Cokelat', 'Fashion', 120000, 'Bekas', 'Tas selempang kulit sintetis warna cokelat vintage, muat laptop 14 inch.', 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22300%22%20height%3D%22220%22%20viewBox%3D%220%200%20300%20220%22%3E%0A%20%20%20%20%3Crect%20width%3D%22300%22%20height%3D%22220%22%20fill%3D%22%23E5D5C8%22%2F%3E%0A%20%20%20%20%3Ctext%20x%3D%2250%25%22%20y%3D%2254%25%22%20font-size%3D%2282%22%20text-anchor%3D%22middle%22%20dominant-baseline%3D%22middle%22%3E%F0%9F%91%9C%3C%2Ftext%3E%0A%20%20%3C%2Fsvg%3E', 'Aktif', '2026-11-30 07:51:00'),
('prod-1796024143153', 4, 'len', 'Elektronik', 120000, 'Bekas', 'loo', '/uploads/produk-1796024142978-480524720.png', 'Aktif', '2026-11-30 08:30:00'),
('prod-kalkulus', 11, 'Kalkulus Ed.9', 'Buku', 60000, 'Bekas', 'Buku Kalkulus edisi 9, kondisi seperti baru.', 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22300%22%20height%3D%22220%22%20viewBox%3D%220%200%20300%20220%22%3E%0A%20%20%20%20%3Crect%20width%3D%22300%22%20height%3D%22220%22%20fill%3D%22%23D1FAE5%22%2F%3E%0A%20%20%20%20%3Ctext%20x%3D%2250%25%22%20y%3D%2254%25%22%20font-size%3D%2282%22%20text-anchor%3D%22middle%22%20dominant-baseline%3D%22middle%22%3E%F0%9F%93%97%3C%2Ftext%3E%0A%20%20%3C%2Fsvg%3E', 'Terjual', '2026-11-30 07:30:00'),
('prod-furing', 12, 'Furing Emboss', 'Fashion', 400000, 'Bekas', 'Furing emboss kondisi baik.', 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22300%22%20height%3D%22220%22%20viewBox%3D%220%200%20300%20220%22%3E%0A%20%20%20%20%3Crect%20width%3D%22300%22%20height%3D%22220%22%20fill%3D%22%23E2D1C3%22%2F%3E%0A%20%20%20%20%3Ctext%20x%3D%2250%25%22%20y%3D%2254%25%22%20font-size%3D%2282%22%20text-anchor%3D%22middle%22%20dominant-baseline%3D%22middle%22%3E%F0%9F%92%BC%3C%2Ftext%3E%0A%20%20%3C%2Fsvg%3E', 'Aktif', '2026-11-30 07:29:00');

-- Tabel sementara berformat lama; datanya dipecah ke orders + pembayaran + informasi_cod di bawah
CREATE TEMPORARY TABLE seed_orders_legacy (
  id VARCHAR(40), product_id VARCHAR(40), buyer_id INT, seller_id INT, nama_produk VARCHAR(150),
  foto_produk MEDIUMTEXT, harga INT, deskripsi TEXT, jumlah INT, serah_terima VARCHAR(100),
  metode_pembayaran VARCHAR(20), bank_dipilih VARCHAR(80), bukti_bayar VARCHAR(255),
  lokasi_cod VARCHAR(150), tanggal_jam_cod VARCHAR(80), catatan_penjual TEXT,
  jadwal_terkirim TINYINT(1), penjual_setuju TINYINT(1), fee_percent DECIMAL(5,2), fee_amount INT,
  status VARCHAR(30), created_at DATETIME
);
INSERT INTO seed_orders_legacy (id, product_id, buyer_id, seller_id, nama_produk, foto_produk, harga, deskripsi, jumlah, serah_terima, metode_pembayaran, bank_dipilih, bukti_bayar, lokasi_cod, tanggal_jam_cod, catatan_penjual, jadwal_terkirim, penjual_setuju, fee_percent, fee_amount, status, created_at) VALUES
('ord-seed-1', 'prod-1', 4, 5, 'Jas Lab', 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22300%22%20height%3D%22220%22%20viewBox%3D%220%200%20300%20220%22%3E%0A%20%20%20%20%3Crect%20width%3D%22300%22%20height%3D%22220%22%20fill%3D%22%23E9EEF2%22%2F%3E%0A%20%20%20%20%3Ctext%20x%3D%2250%25%22%20y%3D%2254%25%22%20font-size%3D%2282%22%20text-anchor%3D%22middle%22%20dominant-baseline%3D%22middle%22%3E%F0%9F%A5%BC%3C%2Ftext%3E%0A%20%20%3C%2Fsvg%3E', 75000, 'Jas lab putih, kondisi baik, ukuran L.
Bisa COD di area kampus.', 1, 'Area Kampus', 'QRIS', 'BCA - 8234 9876 9865', NULL, 'Gedung MIPAT', 'Kamis, 19 November 2026  10 : 20 WIB', '', 1, 1, 5, 3750, 'COD Disetujui', '2026-11-15 09:00:00'),
('ord-seed-2', 'prod-kalkulus', 4, 11, 'Kalkulus Ed.9', 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22300%22%20height%3D%22220%22%20viewBox%3D%220%200%20300%20220%22%3E%0A%20%20%20%20%3Crect%20width%3D%22300%22%20height%3D%22220%22%20fill%3D%22%23D1FAE5%22%2F%3E%0A%20%20%20%20%3Ctext%20x%3D%2250%25%22%20y%3D%2254%25%22%20font-size%3D%2282%22%20text-anchor%3D%22middle%22%20dominant-baseline%3D%22middle%22%3E%F0%9F%93%97%3C%2Ftext%3E%0A%20%20%3C%2Fsvg%3E', 60000, 'Buku Kalkulus edisi 9, kondisi seperti baru.', 1, 'Area Kampus', 'QRIS', 'BCA - 8234 9876 9865', NULL, 'Gedung MIPAT', 'Kamis, 18 November 2026  10 : 00 WIB', '', 1, 1, 5, 3000, 'Selesai', '2026-11-13 09:00:00'),
('ord-1796024174671', 'prod-1796024143153', 3, 4, 'len', '/uploads/produk-1796024142978-480524720.png', 120000, 'loo', 1, 'Area Kampus', 'QRIS', 'BCA - 8234 9876 9865', NULL, 'Gedung MIPAT', 'Kamis, 19 November 2026  10 : 20 WIB', '', 1, 1, 5, 6000, 'COD Disetujui', '2026-11-17 09:00:00');

INSERT INTO orders (id, product_id, buyer_id, seller_id, nama_produk, foto_produk, harga, deskripsi, jumlah, total_harga, serah_terima, batas_waktu, status, created_at)
SELECT id, product_id, buyer_id, seller_id, nama_produk, foto_produk, harga, deskripsi, jumlah, harga * jumlah,
       serah_terima, DATE_ADD(created_at, INTERVAL 1 DAY), status, created_at
FROM seed_orders_legacy;

INSERT INTO pembayaran (id, transaksi_id, metode, jumlah, fee_percent, platform_fee, bukti_bayar, status)
SELECT CONCAT('pay-', id), id,
       CASE WHEN metode_pembayaran = 'QRIS' THEN 'QRIS' ELSE 'Transfer Bank' END,
       harga * jumlah, fee_percent, fee_amount, bukti_bayar,
       CASE WHEN status = 'Menunggu Pembayaran' THEN 'Menunggu' WHEN status = 'Selesai' THEN 'Terkonfirmasi' ELSE 'Sudah Dibayar' END
FROM seed_orders_legacy;

INSERT INTO pembayaran_ewallet_qris (pembayaran_id, nama_ewallet, kode_qris)
SELECT CONCAT('pay-', id), 'QRIS', CONCAT('QRIS-MABAR-', id) FROM seed_orders_legacy WHERE metode_pembayaran = 'QRIS';

INSERT INTO pembayaran_transfer_bank (pembayaran_id, nama_bank, nomor_rekening)
SELECT CONCAT('pay-', id), 'BCA', TRIM(SUBSTRING_INDEX(bank_dipilih, ' - ', -1)) FROM seed_orders_legacy WHERE metode_pembayaran <> 'QRIS';

INSERT INTO informasi_cod (id, barter_id, transaksi_id, lokasi, waktu_pertemuan, catatan, penjual_setuju, status_cod)
SELECT CONCAT('cod-', id), NULL, id, lokasi_cod, tanggal_jam_cod, catatan_penjual, penjual_setuju,
       CASE WHEN penjual_setuju = 1 THEN 'Disetujui' ELSE 'Menunggu Persetujuan' END
FROM seed_orders_legacy WHERE jadwal_terkirim = 1;

DROP TEMPORARY TABLE seed_orders_legacy;

INSERT INTO barters (id, proposer_id, owner_id, target_product_id, offered_product_id, tambahan_uang, pesan, status, created_at) VALUES
('barter-seed-1', 11, 4, 'prod-4', 'prod-kalkulus', 60000, 'Halo, saya tambah uang supaya seimbang ya..', 'pending', '2026-11-30 08:05:00'),
('barter-seed-2', 12, 4, 'prod-5', 'prod-furing', 0, 'Mau barter tanpa tambahan uang?', 'accepted', '2026-11-30 08:04:00'),
('barter-seed-3', 4, 7, 'prod-8', 'prod-5', 0, 'Halo kak, mau barter sepatu dengan lampu belajar?', 'pending', '2026-11-30 08:03:00');

INSERT INTO conversations (id, user_a, user_b, last_message, last_at, created_at) VALUES
('chat-1', 4, 13, 'Baik saya tunggu konfirmasinya...', '2026-11-30 08:10:00', '2026-11-30 08:10:00'),
('chat-2', 4, 14, 'Okee, Saya tunggu.', '2026-11-30 08:09:00', '2026-11-30 08:09:00'),
('chat-3', 4, 15, 'Baiklah, ditunggu...', '2026-11-30 08:08:00', '2026-11-30 08:08:00'),
('chat-4', 4, 16, 'Baiklah, Terimaksih...', '2026-11-30 08:07:00', '2026-11-30 08:07:00');

INSERT INTO messages (conversation_id, sender_id, text, is_read, created_at) VALUES
('chat-1', 13, 'Halo kak, barangnya masih ada?', 0, '2026-11-30 08:10:00'),
('chat-1', 4, 'Masih kak, siap COD di kampus.', 1, '2026-11-30 08:11:00'),
('chat-1', 13, 'Baik saya tunggu konfirmasinya...', 0, '2026-11-30 08:12:00'),
('chat-2', 14, 'Bisa barter sama buku Kalkulus Ed.9?', 1, '2026-11-30 08:13:00'),
('chat-2', 4, 'Boleh kak, ketemu besok jam 10 ya.', 1, '2026-11-30 08:14:00'),
('chat-2', 14, 'Okee, Saya tunggu.', 1, '2026-11-30 08:15:00'),
('chat-3', 15, 'Kak, jadi COD hari Kamis?', 1, '2026-11-30 08:16:00'),
('chat-3', 4, 'Jadi kak, ketemu di MIPAT ya.', 1, '2026-11-30 08:17:00'),
('chat-3', 15, 'Baiklah, ditunggu...', 1, '2026-11-30 08:18:00'),
('chat-4', 4, 'Sudah saya kirim jadwal COD-nya ya.', 1, '2026-11-30 08:19:00'),
('chat-4', 16, 'Baiklah, Terimaksih...', 1, '2026-11-30 08:20:00');

INSERT INTO reports (id, reporter_id, reported_user_id, product_id, jenis, deskripsi, status, decision, sanction, admin_note, created_at) VALUES
('rep-seed-1', 11, 7, 'prod-6', 'Penipuan / Barang Tidak Sesuai', 'Kipas Angin Mini yang dijual disebut kondisi mulus, tetapi terdapat bagian yang pecah dan beberapa tombol tidak berfungsi', 'Menunggu Tinjauan Admin', '', 'Peringatan', '', '2026-11-30 08:15:00');

INSERT INTO report_evidence (report_id, path) VALUES
('rep-seed-1', 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22300%22%20height%3D%22220%22%20viewBox%3D%220%200%20300%20220%22%3E%0A%20%20%20%20%3Crect%20width%3D%22300%22%20height%3D%22220%22%20fill%3D%22%23DBEAFE%22%2F%3E%0A%20%20%20%20%3Ctext%20x%3D%2250%25%22%20y%3D%2254%25%22%20font-size%3D%2282%22%20text-anchor%3D%22middle%22%20dominant-baseline%3D%22middle%22%3E%F0%9F%8C%80%3C%2Ftext%3E%0A%20%20%3C%2Fsvg%3E');

INSERT INTO platform_fee_history (effective_date, percentage, active) VALUES
('01-02-2026', 2, 0),
('01-05-2026', 3, 0),
('01-08-2026', 4, 0),
('19-11-2026', 5, 1);

INSERT INTO informasi_cod (id, barter_id, transaksi_id, lokasi, waktu_pertemuan, catatan, penjual_setuju, status_cod) VALUES
('cod-barter-seed-2', 'barter-seed-2', NULL, 'Gedung MIPAT', 'Jumat, 4 Desember 2026  10 : 00 WIB', 'Barter sepatu dengan furing emboss', 1, 'Disetujui');

INSERT INTO notifications (user_id, jenis, isi_pesan, link, waktu, status_baca) VALUES
(4, 'barter', 'Bunga P. mengajukan barter untuk Charger Laptop milikmu.', '/daftar-barter.html', '2026-11-30 08:05:00', 0),
(4, 'barter', 'Tawaran barter dari Nadia D. untuk Sepatu Bekas sudah kamu terima.', '/daftar-barter.html', '2026-11-30 08:04:00', 1),
(4, 'pesanan', 'Pesanan Jas Lab telah disetujui jadwal CODnya.', '/profil.html', '2026-11-15 09:30:00', 1),
(5, 'pesanan', 'Ahmad Agus Wikwok memesan Jas Lab milikmu.', '/profil.html', '2026-11-15 09:00:00', 0);
