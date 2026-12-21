const db = require('../config/db');
const h = require('../utils/asyncHandler');
const HttpError = require('../utils/httpError');
const { checkoutAmounts } = require('../utils/checkoutAmounts');
const { newId, makeThumb, removeUploadedFile, removeReqFiles } = require('../utils/helpers');

const BASE_SQL = `
  SELECT p.id, p.user_id, p.nama, p.kategori, p.harga, p.kondisi, p.deskripsi, p.foto, p.status,
         u.nama AS penjual
  FROM products p
  JOIN users u ON u.id = p.user_id`;

const toApi = (r, me) => ({
  id: r.id,
  sellerId: r.user_id,
  nama: r.nama,
  kategori: r.kategori,
  harga: r.harga,
  kondisi: r.kondisi,
  deskripsi: r.deskripsi || '',
  foto: r.foto,
  penjual: r.penjual,
  isMine: r.user_id === me,
  status: r.status
});

async function findProduct(id) {
  const [rows] = await db.query(`${BASE_SQL} WHERE p.id = ?`, [id]);
  return rows[0] || null;
}

// GET /api/products  (filter: q, kategori, kondisi, minHarga, maxHarga, mine, status)
const getAllProducts = h(async (req, res) => {
  const me = req.user.id;
  const { q, kategori, kondisi, minHarga, maxHarga, mine, status } = req.query;
  const where = [];
  const params = [];

  if (mine === 'true') {
    where.push('p.user_id = ?');
    params.push(me);
  } else {
    // Katalog publik hanya menampilkan produk yang tidak ditarik / sedang dimoderasi
    where.push("p.status IN ('Aktif', 'Dilaporkan', 'Terjual')");
  }

  if (status && status !== 'Semua') {
    where.push('LOWER(p.status) = ?');
    params.push(String(status).toLowerCase());
  }
  if (q) {
    const kw = `%${String(q).toLowerCase()}%`;
    where.push('(LOWER(p.nama) LIKE ? OR LOWER(p.kategori) LIKE ? OR LOWER(u.nama) LIKE ?)');
    params.push(kw, kw, kw);
  }
  if (kategori) {
    const list = String(kategori).split(',').map((c) => c.trim().toLowerCase()).filter(Boolean);
    if (list.length) {
      where.push('LOWER(p.kategori) IN (?)');
      params.push(list);
    }
  }
  if (kondisi) {
    const list = String(kondisi).split(',').map((c) => c.trim().toLowerCase()).filter(Boolean);
    if (list.length) {
      where.push('LOWER(p.kondisi) IN (?)');
      params.push(list);
    }
  }
  if (minHarga !== undefined && minHarga !== '' && Number.isFinite(Number(minHarga))) {
    where.push('p.harga >= ?');
    params.push(Number(minHarga));
  }
  if (maxHarga !== undefined && maxHarga !== '' && Number.isFinite(Number(maxHarga))) {
    where.push('p.harga <= ?');
    params.push(Number(maxHarga));
  }

  const [rows] = await db.query(
    `${BASE_SQL} WHERE ${where.join(' AND ')} ORDER BY p.created_at DESC, p.id DESC`,
    params
  );
  res.json({ success: true, data: rows.map((r) => toApi(r, me)) });
});

// GET /api/products/:id
const getProductById = h(async (req, res) => {
  const row = await findProduct(req.params.id);
  const hidden = row && ['Ditarik', 'Baru', 'Direservasi'].includes(row.status);
  const allowed = row && (row.user_id === req.user.id || req.user.role === 'admin');

  if (!row || (hidden && !allowed)) {
    throw new HttpError(404, 'Produk tidak ditemukan.');
  }
  res.json({ success: true, data: { ...toApi(row, req.user.id), checkout: checkoutAmounts(row.harga) } });
});

// POST /api/products
const createProduct = h(async (req, res) => {
  const { nama, kategori, harga, kondisi, deskripsi } = req.body;
  const id = newId('prod');

  await db.query(
    `INSERT INTO products (id, user_id, nama, kategori, harga, kondisi, deskripsi, foto, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Baru', ?)`,
    [
      id, req.user.id, nama.trim(), kategori.trim(), Math.round(Number(harga)), kondisi,
      deskripsi ? deskripsi.trim() : '',
      req.file ? `/uploads/${req.file.filename}` : makeThumb('#CBE0DC', '📦'),
      new Date()
    ]
  );

  res.status(201).json({
    success: true,
    message: 'Produk berhasil ditambahkan!',
    data: toApi(await findProduct(id), req.user.id)
  });
});

// PUT /api/products/:id  (hanya pemilik)
const updateProduct = h(async (req, res) => {
  const row = await findProduct(req.params.id);
  if (!row) {
    removeReqFiles(req);
    throw new HttpError(404, 'Produk tidak ditemukan.');
  }
  if (row.user_id !== req.user.id) {
    removeReqFiles(req);
    throw new HttpError(403, 'Kamu hanya bisa mengubah produk milikmu sendiri.');
  }

  if (row.status !== 'Baru') { removeReqFiles(req); throw new HttpError(409, 'Produk yang sudah dikirim untuk moderasi tidak dapat diubah. Hubungi admin jika perlu koreksi.'); }
  const { nama, kategori, harga, kondisi, deskripsi } = req.body;
  const newFoto = req.file ? `/uploads/${req.file.filename}` : row.foto;

  await db.query(
    'UPDATE products SET nama = ?, kategori = ?, harga = ?, kondisi = ?, deskripsi = ?, foto = ? WHERE id = ?',
    [
      nama.trim(), kategori.trim(), Math.round(Number(harga)), kondisi,
      deskripsi !== undefined ? deskripsi.trim() : row.deskripsi,
      newFoto, row.id
    ]
  );
  if (req.file) removeUploadedFile(row.foto);

  res.json({
    success: true,
    message: 'Perubahan produk berhasil disimpan!',
    data: toApi(await findProduct(row.id), req.user.id)
  });
});

// PATCH /api/products/:id/status  (Aktif <-> Terjual, hanya pemilik)
const toggleProductStatus = h(async (req, res) => {
  const row = await findProduct(req.params.id);
  if (!row) throw new HttpError(404, 'Produk tidak ditemukan.');
  if (row.user_id !== req.user.id) throw new HttpError(403, 'Kamu hanya bisa mengubah produk milikmu sendiri.');
  if (!['Aktif', 'Terjual'].includes(row.status)) {
    throw new HttpError(409, `Produk berstatus ${row.status} dan sedang ditangani admin.`);
  }

  if (row.status === 'Terjual') { const [sold] = await db.query("SELECT id FROM orders WHERE product_id = ? AND status = 'Selesai' LIMIT 1", [row.id]); const [swapped] = await db.query("SELECT id FROM barters WHERE (target_product_id = ? OR offered_product_id = ?) AND status IN ('accepted','completed') LIMIT 1", [row.id,row.id]); if (sold.length || swapped.length) throw new HttpError(409, 'Produk telah diserahkan atau sedang dibarter.'); }
  const [busy] = await db.query("SELECT id FROM orders WHERE product_id = ? AND status NOT IN ('Selesai','Dibatalkan') LIMIT 1", [row.id]);
  if (busy.length) throw new HttpError(409, 'Produk sedang dalam transaksi.');
  const next = row.status === 'Aktif' ? 'Terjual' : 'Aktif';
  await db.query('UPDATE products SET status = ? WHERE id = ?', [next, row.id]);

  res.json({
    success: true,
    message: `Status produk diubah menjadi ${next}.`,
    data: toApi(await findProduct(row.id), req.user.id)
  });
});

// DELETE /api/products/:id  (hanya pemilik)
const deleteProduct = h(async (req, res) => {
  const row = await findProduct(req.params.id);
  if (!row) throw new HttpError(404, 'Produk tidak ditemukan.');
  if (row.user_id !== req.user.id) throw new HttpError(403, 'Kamu hanya bisa menghapus produk milikmu sendiri.');

  const [related] = await db.query('SELECT id FROM orders WHERE product_id = ? UNION ALL SELECT id FROM barters WHERE target_product_id = ? OR offered_product_id = ? UNION ALL SELECT id FROM reports WHERE product_id = ? LIMIT 1', [row.id, row.id, row.id, row.id]);
  if (related.length || !['Aktif','Baru','Terjual'].includes(row.status)) throw new HttpError(409, 'Produk memiliki riwayat transaksi, barter, atau laporan dan tidak boleh dihapus.');
  await db.query('DELETE FROM products WHERE id = ? AND user_id = ?', [row.id, req.user.id]);
  removeUploadedFile(row.foto);

  res.json({ success: true, message: 'Produk berhasil dihapus.' });
});

module.exports = {
  getAllProducts,
  getProductById,
  createProduct,
  updateProduct,
  toggleProductStatus,
  deleteProduct
};
