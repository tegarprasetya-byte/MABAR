const db = require('../config/db');
const h = require('../utils/asyncHandler');
const HttpError = require('../utils/httpError');
const { newId, removeReqFiles } = require('../utils/helpers');


// POST /api/reports  (multipart: jenisLaporan, deskripsi, productId?, bukti[])
const createReport = h(async (req, res) => {
  const conn=await db.pool.getConnection();
  try { await conn.beginTransaction();
  const me = req.user.id;
  const { jenisLaporan, deskripsi, productId, orderId } = req.body;

  if (!productId && !orderId) { removeReqFiles(req); throw new HttpError(400, 'Pilih produk atau transaksi yang dilaporkan.'); }
  let product = null;
  if (productId) {
    const [rows] = await conn.query('SELECT id, user_id, status FROM products WHERE id = ? FOR UPDATE', [productId]);
    product = rows[0];
    if (!product) {
      removeReqFiles(req);
      throw new HttpError(404, 'Produk yang dilaporkan tidak ditemukan.');
    }
    if (product.user_id === me && !orderId) {
      removeReqFiles(req);
      throw new HttpError(400, 'Kamu tidak bisa melaporkan produkmu sendiri.');
    }
    const [dup] = await conn.query(
      "SELECT id FROM reports WHERE reporter_id = ? AND product_id = ? AND order_id IS NULL AND decision = '' LIMIT 1",
      [me, product.id]
    );
    if (dup[0] && !orderId) {
      removeReqFiles(req);
      throw new HttpError(409, 'Laporanmu untuk produk ini masih menunggu tinjauan admin.');
    }
  }

  // Laporan.id_transaksi: laporan yang terkait suatu pesanan (hanya pembeli / penjual pesanan itu)
  let order = null;
  if (orderId) {
    const [orows] = await conn.query('SELECT id, buyer_id, seller_id, product_id FROM orders WHERE id = ? FOR UPDATE', [orderId]);
    order = orows[0];
    if (!order || (order.buyer_id !== me && order.seller_id !== me)) {
      removeReqFiles(req);
      throw new HttpError(404, 'Pesanan yang dilaporkan tidak ditemukan.');
    }
  }

  if(order){const [dup]=await conn.query("SELECT id FROM reports WHERE reporter_id=? AND order_id=? AND decision='' LIMIT 1",[me,order.id]);if(dup.length){removeReqFiles(req);throw new HttpError(409,'Laporan transaksi masih menunggu tinjauan.');}}
  // Pihak terlapor: pemilik produk, atau lawan transaksi bila hanya pesanan yang dilaporkan
  const otherParty = order ? (order.buyer_id === me ? order.seller_id : order.buyer_id) : null;
  if (order && product && order.product_id !== product.id) { removeReqFiles(req); throw new HttpError(400, 'Produk tidak sesuai dengan transaksi.'); }
  const reportedUserId = order ? otherParty : product.user_id;
  const reportedProductId = product ? product.id : order && order.product_id ? order.product_id : null;

  const id = newId('rep');
  await conn.query(
    `INSERT INTO reports (id, reporter_id, reported_user_id, product_id, order_id, source, jenis, deskripsi, status, decision, sanction, admin_note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Menunggu Tinjauan Admin', '', 'Tidak Ada Sanksi', '', ?)`,
    [id, me, reportedUserId, reportedProductId, order ? order.id : null, order ? 'Transaksi' : 'Produk', jenisLaporan.trim(), deskripsi.trim(), new Date()]
  );

  const files = (req.files || []).map((f) => `/uploads/${f.filename}`);
  for (const path of files) {
    await conn.query('INSERT INTO report_evidence (report_id, path) VALUES (?, ?)', [id, path]);
  }

  // Pending reports do not change product status.

  const [admins] = await conn.query("SELECT id FROM users WHERE role = 'admin' AND status = 'verified'");
  for (const a of admins) {
    await conn.query('INSERT INTO notifications(user_id,jenis,isi_pesan,link,waktu,status_baca) VALUES (?,?,?,?,?,0)',[a.id,'laporan',`Laporan baru dari ${req.user.nama}: ${jenisLaporan.trim().slice(0,80)}.`.slice(0,300),'/admin-daftar-laporan.html',new Date()]);
  }

  await conn.commit();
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
  } catch(err){await conn.rollback();removeReqFiles(req);throw err;}finally{conn.release();}
});

module.exports = { createReport };
