const db = require('../config/db');
const h = require('../utils/asyncHandler');
const HttpError = require('../utils/httpError');
const { newId, removeReqFiles } = require('../utils/helpers');
const { kirimNotifikasi } = require('../utils/notify');

// POST /api/reports  (multipart: jenisLaporan, deskripsi, productId?, bukti[])
const createReport = h(async (req, res) => {
  const me = req.user.id;
  const { jenisLaporan, deskripsi, productId, orderId } = req.body;

  if (!productId && !orderId) { removeReqFiles(req); throw new HttpError(400, 'Pilih produk atau transaksi yang dilaporkan.'); }
  let product = null;
  if (productId) {
    const [rows] = await db.query('SELECT id, user_id, status FROM products WHERE id = ?', [productId]);
    product = rows[0];
    if (!product) {
      removeReqFiles(req);
      throw new HttpError(404, 'Produk yang dilaporkan tidak ditemukan.');
    }
    if (product.user_id === me && !orderId) {
      removeReqFiles(req);
      throw new HttpError(400, 'Kamu tidak bisa melaporkan produkmu sendiri.');
    }
    const [dup] = await db.query(
      "SELECT id FROM reports WHERE reporter_id = ? AND product_id = ? AND decision = '' LIMIT 1",
      [me, product.id]
    );
    if (dup[0]) {
      removeReqFiles(req);
      throw new HttpError(409, 'Laporanmu untuk produk ini masih menunggu tinjauan admin.');
    }
  }

  // Laporan.id_transaksi: laporan yang terkait suatu pesanan (hanya pembeli / penjual pesanan itu)
  let order = null;
  if (orderId) {
    const [orows] = await db.query('SELECT id, buyer_id, seller_id, product_id FROM orders WHERE id = ?', [orderId]);
    order = orows[0];
    if (!order || (order.buyer_id !== me && order.seller_id !== me)) {
      removeReqFiles(req);
      throw new HttpError(404, 'Pesanan yang dilaporkan tidak ditemukan.');
    }
  }

  // Pihak terlapor: pemilik produk, atau lawan transaksi bila hanya pesanan yang dilaporkan
  const otherParty = order ? (order.buyer_id === me ? order.seller_id : order.buyer_id) : null;
  if (order && product && order.product_id !== product.id) { removeReqFiles(req); throw new HttpError(400, 'Produk tidak sesuai dengan transaksi.'); }
  const reportedUserId = order ? otherParty : product.user_id;
  const reportedProductId = product ? product.id : order && order.product_id ? order.product_id : null;

  const id = newId('rep');
  await db.query(
    `INSERT INTO reports (id, reporter_id, reported_user_id, product_id, order_id, jenis, deskripsi, status, decision, sanction, admin_note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'Menunggu Tinjauan Admin', '', 'Peringatan', '', ?)`,
    [id, me, reportedUserId, reportedProductId, order ? order.id : null, jenisLaporan.trim(), deskripsi.trim(), new Date()]
  );

  const files = (req.files || []).map((f) => `/uploads/${f.filename}`);
  for (const path of files) {
    await db.query('INSERT INTO report_evidence (report_id, path) VALUES (?, ?)', [id, path]);
  }

  // Produk yang dilaporkan masuk antrean moderasi admin
  if (product && product.status === 'Aktif') {
    await db.query("UPDATE products SET status = 'Dilaporkan' WHERE id = ?", [product.id]);
  }

  const [admins] = await db.query("SELECT id FROM users WHERE role = 'admin' AND status = 'verified'");
  for (const a of admins) {
    await kirimNotifikasi(a.id, 'laporan', `Laporan baru dari ${req.user.nama}: ${jenisLaporan.trim().slice(0, 80)}.`, '/admin-beranda.html');
  }

  res.status(201).json({
    success: true,
    message: 'Laporan Terkirim',
    data: {
      id,
      pelapor: req.user.nama,
      jenisLaporan: jenisLaporan.trim(),
      deskripsi: deskripsi.trim(),
      bukti: files,
      status: 'Menunggu Tinjauan Admin'
    }
  });
});

module.exports = { createReport };
