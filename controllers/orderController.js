const db = require('../config/db');
const h = require('../utils/asyncHandler');
const HttpError = require('../utils/httpError');
const { newId, removeUploadedFile, removeReqFiles } = require('../utils/helpers');
const { kirimNotifikasi } = require('../utils/notify');
const { checkoutAmounts, storedAmounts } = require('../utils/checkoutAmounts');

const isSimulation = () => process.env.MABAR_PAYMENT_MODE === 'simulation';
const bankName = () => isSimulation() ? 'Bank Simulasi MABAR' : process.env.MABAR_BANK_NAME || '';
const bankAccount = () => isSimulation() ? 'DEMO-ONLY' : process.env.MABAR_BANK_ACCOUNT || '';
const qrisImage = () => !isSimulation() && /^https:\/\//.test(process.env.MABAR_QRIS_IMAGE_URL || '') ? process.env.MABAR_QRIS_IMAGE_URL : '';
const DEFAULT_BANK = '';
const BATAS_BAYAR_JAM = 24;

// Transaksi (orders) + Pembayaran (+ subtipe TransferBank / EWalletQRIS) + InformasiCOD
const ORDER_SQL = `
  SELECT o.*, s.nama AS penjual_nama,
         p.id AS pembayaran_id, p.metode, p.bukti_bayar, p.jumlah AS jumlah_pembayaran, p.fee_percent, p.platform_fee,
         p.status AS pembayaran_status,
         tb.nama_bank, tb.nomor_rekening, ew.nama_ewallet, ew.kode_qris,
         c.id AS cod_id, c.lokasi AS cod_lokasi, c.waktu_pertemuan, c.catatan AS cod_catatan,
         c.penjual_setuju, c.status_cod, c.change_reason, c.revision AS cod_revision
  FROM orders o
  JOIN users s ON s.id = o.seller_id
  LEFT JOIN pembayaran p ON p.transaksi_id = o.id
  LEFT JOIN pembayaran_transfer_bank tb ON tb.pembayaran_id = p.id
  LEFT JOIN pembayaran_ewallet_qris ew ON ew.pembayaran_id = p.id
  LEFT JOIN informasi_cod c ON c.transaksi_id = o.id`;

const toApi = (o) => ({
  id: o.id,
  productId: o.product_id,
  namaProduk: o.nama_produk,
  fotoProduk: o.foto_produk,
  harga: o.harga,
  deskripsi: o.deskripsi || '',
  penjual: o.penjual_nama,
  penjualId: o.seller_id,
  pembeliId: o.buyer_id,
  jumlah: o.jumlah,
  totalHarga: o.total_harga,
  subtotalHarga: storedAmounts(o).subtotal,
  biayaAdmin: storedAmounts(o).adminFee,
  penjualTerima: storedAmounts(o).sellerReceives,
  biayaPenjualLama: storedAmounts(o).legacySellerFee,
  serahTerima: o.serah_terima,
  batasWaktu: o.batas_waktu,
  metodePembayaran: o.metode || 'QRIS',
  bankDipilih: o.nama_bank ? `${o.nama_bank} - ${o.nomor_rekening}` : DEFAULT_BANK,
  paymentMode: isSimulation() ? 'simulation' : 'real',
  paymentOptions: { simulation: isSimulation(), bankName: bankName(), bankAccount: bankAccount(), qrisImage: qrisImage() },
  kodeQris: o.kode_qris || '',
  buktiBayar: o.bukti_bayar || null,
  pembayaranStatus: o.pembayaran_status || 'Menunggu',
  lokasiCod: o.cod_lokasi || 'Gedung MIPAT',
  tanggalJamCod: o.waktu_pertemuan || '',
  catatanPenjual: o.cod_catatan || '',
  jadwalTerkirim: Boolean(o.cod_id),
  penjualSetuju: Boolean(o.penjual_setuju),
  statusCod: o.status_cod || '',
  alasanPerubahan: o.change_reason || '',
  revisiCod: Number(o.cod_revision || 0),
  platformFeePercent: o.fee_percent || 0,
  platformFeeAmount: o.platform_fee || 0,
  status: o.status
});

// Pesanan hanya boleh dilihat/diubah oleh pembeli, penjual, atau admin
async function loadOrder(id, user) {
  // Transaksi.batas_waktu: pesanan yang belum dibayar sampai batas waktu otomatis dibatalkan
  await db.query(
    "UPDATE orders SET status = 'Dibatalkan' WHERE id = ? AND status = 'Menunggu Pembayaran' AND batas_waktu IS NOT NULL AND batas_waktu < ?",
    [id, new Date()]
  );
  const [rows] = await db.query(`${ORDER_SQL} WHERE o.id = ?`, [id]);
  const order = rows[0];
  if (!order || (order.buyer_id !== user.id && order.seller_id !== user.id && user.role !== 'admin')) {
    return null;
  }
  return order;
}

// POST /api/orders (Langkah 1: Buat Pesanan)  -> Transaksi.buatPesanan()
const createOrder = h(async (req, res) => {
  const me = req.user.id;
  const { productId, serahTerima } = req.body;

  const conn = await db.pool.getConnection();
  let id, product;
  try {
    await conn.beginTransaction();
  const [prods] = await conn.query('SELECT * FROM products WHERE id = ? FOR UPDATE', [productId]);
  product = prods[0];
  if (!product) throw new HttpError(404, 'Produk tidak ditemukan.');
  if (product.user_id === me) throw new HttpError(400, 'Kamu tidak bisa membeli produk milikmu sendiri.');
  if (product.status !== 'Aktif') throw new HttpError(409, 'Produk ini sudah tidak tersedia.');

  // Cegah pesanan ganda (misalnya tombol terklik dua kali)
  await conn.query("UPDATE orders SET status = 'Dibatalkan' WHERE product_id = ? AND status = 'Menunggu Pembayaran' AND batas_waktu < NOW()", [product.id]);
  const [open] = await conn.query("SELECT id, buyer_id FROM orders WHERE product_id = ? AND status NOT IN ('Selesai','Dibatalkan') LIMIT 1", [product.id]);
  if (open[0]) {
    if (open[0].buyer_id !== me) throw new HttpError(409, 'Produk sedang dipesan pengguna lain.');
    await conn.commit();
    return res.json({
      success: true,
      message: 'Pesanan sebelumnya masih menunggu pembayaran.',
      data: toApi(await loadOrder(open[0].id, req.user))
    });
  }

  const amounts = checkoutAmounts(product.harga);
  const total = amounts.total;
  const feeAmount = amounts.adminFee;
  const feePercent = 0; // Flat fee, not a percentage.

  id = newId('ord');
  const now = new Date();
  const batas = new Date(now.getTime() + BATAS_BAYAR_JAM * 60 * 60 * 1000);
  const payId = newId('pay');

    await conn.query(
      `INSERT INTO orders
         (id, product_id, buyer_id, seller_id, nama_produk, foto_produk, harga, deskripsi, jumlah, total_harga,
          serah_terima, batas_waktu, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, 'Menunggu Pembayaran', ?)`,
      [
        id, product.id, me, product.user_id, product.nama, product.foto, product.harga, product.deskripsi || '', total,
        serahTerima && serahTerima.trim() ? serahTerima.trim().slice(0, 100) : 'Area Kampus',
        batas, now
      ]
    );
    // Pembayaran awal: QRIS (bisa diganti pembeli di langkah 2); snapshot fee platform saat ini
    await conn.query(
      `INSERT INTO pembayaran (id, transaksi_id, metode, jumlah, fee_percent, platform_fee, bukti_bayar, status)
       VALUES (?, ?, 'QRIS', ?, ?, ?, NULL, 'Menunggu')`,
      [payId, id, total, feePercent, feeAmount]
    );
    await conn.query(
      "INSERT INTO pembayaran_ewallet_qris (pembayaran_id, nama_ewallet, kode_qris) VALUES (?, 'QRIS', ?)",
      [payId, '']
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  await kirimNotifikasi(product.user_id, 'pesanan', `${req.user.nama} memesan "${product.nama}" milikmu.`, '/profil.html');

  res.status(201).json({
    success: true,
    message: 'Pesanan berhasil dibuat.',
    data: toApi(await loadOrder(id, req.user))
  });
});

// GET /api/orders/:id
const getOrderById = h(async (req, res) => {
  const order = await loadOrder(req.params.id, req.user);
  if (!order) throw new HttpError(404, 'Pesanan tidak ditemukan.');
  res.json({ success: true, data: toApi(order) });
});

// PUT /api/orders/:id/payment (Langkah 2: Simpan Pembayaran & Bukti Bayar) - hanya pembeli
// -> Pembayaran.pilihMetode() + unggahBukti()
const submitPayment = h(async (req, res) => {
  const order = await loadOrder(req.params.id, req.user);
  if (!order || order.buyer_id !== req.user.id) {
    removeReqFiles(req);
    throw new HttpError(404, 'Pesanan tidak ditemukan.');
  }
  if (!['Menunggu Pembayaran', 'Sudah Dibayar'].includes(order.status) || !order.pembayaran_id) {
    removeReqFiles(req);
    throw new HttpError(409, 'Pesanan ini sudah melewati tahap pembayaran.');
  }

  const { metode } = req.body;
  if (!isSimulation()) {
    removeReqFiles(req);
    throw new HttpError(503, 'Pembayaran nyata belum tersedia. Jangan transfer dana.');
  }
  if (!['QRIS','Transfer Bank'].includes(metode) || !req.file || !req.file.filename || order.pembayaran_status === 'Terkonfirmasi') {
    removeReqFiles(req);
    throw new HttpError(400, 'Metode atau bukti simulasi tidak valid, atau pembayaran telah terkonfirmasi.');
  }
  if (Number(order.jumlah_pembayaran) !== Number(order.total_harga) || !Number.isSafeInteger(Number(order.total_harga)) || Number(order.total_harga) < 0) {
    removeReqFiles(req); throw new HttpError(409, 'Nominal pembayaran tidak sesuai dengan pesanan. Hubungi admin.');
  }
  const bukti = '/uploads/' + req.file.filename;

  const conn = await db.pool.getConnection();
  try {
    await conn.beginTransaction();
    const [locked] = await conn.query('SELECT status FROM orders WHERE id = ? FOR UPDATE', [order.id]);
    const [payment] = await conn.query('SELECT status FROM pembayaran WHERE id = ? FOR UPDATE', [order.pembayaran_id]);
    if (!locked[0] || !['Menunggu Pembayaran','Sudah Dibayar'].includes(locked[0].status) || payment[0]?.status === 'Terkonfirmasi') throw new HttpError(409, 'Status pembayaran telah berubah. Muat ulang halaman.');
    await conn.query(
      "UPDATE pembayaran SET metode = ?, bukti_bayar = ?, status = 'Terkonfirmasi' WHERE id = ?",
      [metode, bukti || null, order.pembayaran_id]
    );

    if (metode === 'Transfer Bank') {
      const rek = bankAccount();
      await conn.query('DELETE FROM pembayaran_ewallet_qris WHERE pembayaran_id = ?', [order.pembayaran_id]);
      await conn.query(
        `INSERT INTO pembayaran_transfer_bank (pembayaran_id, nama_bank, nomor_rekening) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE nama_bank = VALUES(nama_bank), nomor_rekening = VALUES(nomor_rekening)`,
        [order.pembayaran_id, bankName().trim().slice(0, 60), rek.slice(0, 40)]
      );
    } else {
      await conn.query('DELETE FROM pembayaran_transfer_bank WHERE pembayaran_id = ?', [order.pembayaran_id]);
      await conn.query(
        `INSERT INTO pembayaran_ewallet_qris (pembayaran_id, nama_ewallet, kode_qris) VALUES (?, 'QRIS', ?)
         ON DUPLICATE KEY UPDATE nama_ewallet = VALUES(nama_ewallet), kode_qris = VALUES(kode_qris)`,
        [order.pembayaran_id, '']
      );
    }

    await conn.query("UPDATE orders SET status = 'Sudah Dibayar' WHERE id = ?", [order.id]);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    removeReqFiles(req);
    throw err;
  } finally {
    conn.release();
  }
  if (req.file && order.bukti_bayar) removeUploadedFile(order.bukti_bayar);

  await kirimNotifikasi(order.seller_id, 'pembayaran', `Pembayaran simulasi untuk "${order.nama_produk}" berhasil divalidasi sistem. Tunggu usulan jadwal COD.`, '/jadwal-cod.html?orderId=' + order.id);
  await kirimNotifikasi(order.buyer_id, 'pembayaran', `Pembayaran simulasi untuk "${order.nama_produk}" berhasil divalidasi sistem. Silakan atur COD.`, '/jadwal-cod.html?orderId=' + order.id);
  res.json({ success: true, paymentStatus: 'Terkonfirmasi', message: 'Pembayaran simulasi berhasil divalidasi sistem. Silakan atur jadwal COD.' });
});

// PATCH /api/orders/:id/cancel - pembeli membatalkan pesanan -> Transaksi.batalkanPesanan()
const cancelOrder = h(async (req, res) => {
  const order = await loadOrder(req.params.id, req.user);
  if (!order || order.buyer_id !== req.user.id) throw new HttpError(404, 'Pesanan tidak ditemukan.');
  if (order.status !== 'Menunggu Pembayaran') {
    throw new HttpError(409, `Pesanan berstatus "${order.status}" dan tidak bisa dibatalkan.`);
  }

  const [cancelled] = await db.query("UPDATE orders SET status = 'Dibatalkan' WHERE id = ? AND status = 'Menunggu Pembayaran'", [order.id]);
  if (!cancelled.affectedRows) throw new HttpError(409, 'Status pesanan sudah berubah.');
  await kirimNotifikasi(order.seller_id, 'pesanan', `${req.user.nama} membatalkan pesanan "${order.nama_produk}".`, '/profil.html');

  res.json({ success: true, message: 'Pesanan dibatalkan.' });
});

// PUT /api/orders/:id/schedule (Langkah 3: Kirim / Update Jadwal COD) - pembeli atau penjual
// -> InformasiCOD.isiLokasiWaktu() + setujuiCOD()
const saveCodSchedule = h(async (req, res) => {
  const order = await loadOrder(req.params.id, req.user);
  if (!order || (order.buyer_id !== req.user.id && order.seller_id !== req.user.id)) {
    throw new HttpError(404, 'Pesanan tidak ditemukan.');
  }
  if (order.status === 'Selesai') {
    throw new HttpError(409, 'Pesanan sudah selesai.');
  }
  if (order.status === 'Dibatalkan') {
    throw new HttpError(409, 'Pesanan ini sudah dibatalkan.');
  }

  const { lokasi, tanggalJam, catatan, penjualSetuju, revisiCod } = req.body;
  if (!Number.isInteger(revisiCod) || revisiCod < 0 || revisiCod !== Number(order.cod_revision || 0)) throw new HttpError(409, 'Jadwal telah berubah. Muat ulang halaman sebelum melanjutkan.');
  const agreed = penjualSetuju === true || penjualSetuju === 'true';
  if (order.pembayaran_status !== 'Terkonfirmasi') throw new HttpError(409, 'Pembayaran harus divalidasi oleh sistem sebelum mengatur COD.');
  if (agreed && (req.user.id !== order.seller_id || !order.cod_id || lokasi.trim() !== order.cod_lokasi || tanggalJam.trim() !== order.waktu_pertemuan)) throw new HttpError(403, 'Penjual hanya boleh menyetujui jadwal yang telah diajukan.');
  if (!agreed && req.user.id !== order.buyer_id) throw new HttpError(403, 'Jadwal diajukan oleh pembeli.');
  if (order.status === 'COD Disetujui') throw new HttpError(409, 'Jadwal sudah disetujui.');
  if (agreed && (order.status !== 'Menunggu Persetujuan COD' || order.status_cod !== 'Menunggu Persetujuan')) throw new HttpError(409, 'Tunggu pembeli mengirim pembaruan jadwal.');
  const values = [
    lokasi.trim().slice(0, 150), tanggalJam.trim().slice(0, 80), catatan ? catatan.trim() : '',
    agreed ? 1 : 0, agreed ? 'Disetujui' : 'Menunggu Persetujuan'
  ];

  const conn = await db.pool.getConnection();
  try {
    await conn.beginTransaction();
    const [lockedOrder] = await conn.query('SELECT status FROM orders WHERE id = ? FOR UPDATE', [order.id]);
    if (!lockedOrder[0] || !['Sudah Dibayar','Menunggu Persetujuan COD','Menunggu Pembaruan Jadwal'].includes(lockedOrder[0].status)) throw new HttpError(409, 'Status pesanan telah berubah.');
    const [lockedCod] = await conn.query('SELECT id, lokasi, waktu_pertemuan, catatan, status_cod, revision FROM informasi_cod WHERE transaksi_id = ? FOR UPDATE', [order.id]);
    if (Number(lockedCod[0]?.revision || 0) !== revisiCod) throw new HttpError(409, 'Jadwal telah berubah. Muat ulang halaman.');
    if (agreed && (!lockedCod[0] || lockedOrder[0].status !== 'Menunggu Persetujuan COD' || lockedCod[0].status_cod !== 'Menunggu Persetujuan' || lockedCod[0].lokasi !== lokasi.trim() || lockedCod[0].waktu_pertemuan !== tanggalJam.trim())) throw new HttpError(409, 'Jadwal telah berubah. Muat ulang halaman.');
    if (agreed) values[2] = lockedCod[0].catatan || '';
    if (!agreed && lockedCod[0]?.status_cod === 'Menunggu Pembaruan Jadwal' && lockedCod[0].lokasi === lokasi.trim() && lockedCod[0].waktu_pertemuan === tanggalJam.trim()) throw new HttpError(400, 'Ubah lokasi atau waktu sesuai permintaan penjual sebelum mengirim ulang.');
    if (lockedCod[0]) {
      await conn.query(
        'UPDATE informasi_cod SET lokasi = ?, waktu_pertemuan = ?, catatan = ?, penjual_setuju = ?, status_cod = ?, change_reason = NULL, revision = revision + 1 WHERE id = ?',
        [...values, lockedCod[0].id]
      );
    } else {
      await conn.query(
        `INSERT INTO informasi_cod (id, barter_id, transaksi_id, lokasi, waktu_pertemuan, catatan, penjual_setuju, status_cod)
         VALUES (?, NULL, ?, ?, ?, ?, ?, ?)`,
        [newId('cod'), order.id, ...values]
      );
    }
    await conn.query('UPDATE orders SET status = ? WHERE id = ?', [
      agreed ? 'COD Disetujui' : 'Menunggu Persetujuan COD', order.id
    ]);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  const other = order.buyer_id === req.user.id ? order.seller_id : order.buyer_id;
  await kirimNotifikasi(
    other, 'cod',
    `${req.user.nama} ${agreed ? 'menyetujui' : 'mengirim'} jadwal COD "${order.nama_produk}".`,
    `/jadwal-cod.html?orderId=${order.id}`
  );

  res.json({
    success: true,
    message: agreed ? 'Jadwal COD berhasil disetujui.' : 'Jadwal COD berhasil dikirim. Tunggu persetujuan penjual.'
  });
});

// Seller requests a change to the current, unapproved COD proposal.
const requestCodChange = h(async (req, res) => {
  const { alasan, revisiCod } = req.body || {};
  if (typeof alasan !== 'string' || !alasan.trim() || alasan.trim().length > 500 || !Number.isInteger(revisiCod) || revisiCod < 1)
    throw new HttpError(400, 'Isi alasan perubahan (1–500 karakter) dan muat jadwal terbaru.');
  const order = await loadOrder(req.params.id, req.user);
  if (!order || order.seller_id !== req.user.id) throw new HttpError(404, 'Pesanan tidak ditemukan.');
  if (order.pembayaran_status !== 'Terkonfirmasi' || order.status !== 'Menunggu Persetujuan COD' || order.status_cod !== 'Menunggu Persetujuan' || Number(order.cod_revision) !== revisiCod)
    throw new HttpError(409, 'Jadwal tidak lagi menunggu persetujuan. Muat ulang halaman.');
  const conn = await db.pool.getConnection();
  try {
    await conn.beginTransaction();
    const [locked] = await conn.query('SELECT status FROM orders WHERE id = ? FOR UPDATE', [order.id]);
    if (locked[0]?.status !== 'Menunggu Persetujuan COD') throw new HttpError(409, 'Status pesanan sudah berubah.');
    const [changed] = await conn.query("UPDATE informasi_cod SET status_cod = 'Menunggu Pembaruan Jadwal', change_reason = ?, revision = revision + 1 WHERE transaksi_id = ? AND status_cod = 'Menunggu Persetujuan' AND penjual_setuju = 0 AND revision = ?", [alasan.trim(),order.id,revisiCod]);
    if (changed.affectedRows !== 1) throw new HttpError(409, 'Jadwal sudah berubah. Muat ulang halaman.');
    await conn.query("UPDATE orders SET status = 'Menunggu Pembaruan Jadwal' WHERE id = ?",[order.id]);
    await conn.query('INSERT INTO notifications (user_id, jenis, isi_pesan, link, waktu, status_baca) VALUES (?, ?, ?, ?, ?, 0)', [order.buyer_id,'cod','Penjual meminta perubahan jadwal COD untuk "' + order.nama_produk + '". Buka detail untuk melihat alasan dan memperbarui jadwal.','/jadwal-cod.html?orderId='+order.id,new Date()]);
    await conn.commit();
  } catch (err) { await conn.rollback(); throw err; } finally { conn.release(); }
  res.json({success:true,message:'Permintaan perubahan jadwal berhasil dikirim kepada pembeli.'});
});

// PATCH /api/orders/:id/complete - pembeli menandai barang sudah diterima (belum ada tombolnya di UI)
const completeOrder = h(async (req, res) => {
  const order = await loadOrder(req.params.id, req.user);
  if (!order || order.buyer_id !== req.user.id) throw new HttpError(404, 'Pesanan tidak ditemukan.');
  if (order.status !== 'COD Disetujui' || order.pembayaran_status !== 'Terkonfirmasi') {
    throw new HttpError(409, 'Pesanan baru bisa diselesaikan setelah jadwal COD disetujui.');
  }

  const conn = await db.pool.getConnection();
  try {
    await conn.beginTransaction();
    const [done] = await conn.query("UPDATE orders SET status = 'Selesai' WHERE id = ? AND status = 'COD Disetujui'", [order.id]);
    if (!done.affectedRows) throw new HttpError(409, 'Status pesanan sudah berubah.');
    if (order.product_id) await conn.query("UPDATE products SET status = 'Terjual' WHERE id = ? AND status <> 'Ditarik'", [order.product_id]);
    await conn.commit();
  } catch (err) { await conn.rollback(); throw err; } finally { conn.release(); }
  await kirimNotifikasi(order.seller_id, 'pesanan', `Pesanan "${order.nama_produk}" telah diselesaikan pembeli.`, '/profil.html');

  res.json({ success: true, message: 'Pesanan selesai.' });
});

module.exports = {
  createOrder,
  getOrderById,
  submitPayment,
  cancelOrder,
  saveCodSchedule,
  requestCodChange,
  completeOrder
};
