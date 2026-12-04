const db = require('../config/db');
const h = require('../utils/asyncHandler');
const HttpError = require('../utils/httpError');
const { storedAmounts } = require('../utils/checkoutAmounts');
const { avatarFor } = require('../utils/helpers');

const dateLong = (d) =>
  new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

const userPayload = (u) => ({
  id: u.id,
  nama: u.nama,
  email: u.email,
  npm: u.npm,
  role: u.role,
  avatar: avatarFor(u.nama)
});

// GET /api/profile?status=Semua|Berjalan|Selesai
const getProfileAndTransactions = h(async (req, res) => {
  const { status } = req.query;

  await db.query("UPDATE orders SET status = 'Dibatalkan' WHERE (buyer_id = ? OR seller_id = ?) AND status = 'Menunggu Pembayaran' AND batas_waktu < NOW()", [req.user.id, req.user.id]);
  const [orders] = await db.query(
    `SELECT o.id, o.buyer_id, o.seller_id, p.status AS pembayaran_status, o.nama_produk, o.foto_produk, o.harga, o.jumlah, o.total_harga, p.platform_fee, c.waktu_pertemuan AS tanggal_jam_cod, o.status, o.created_at, s.nama AS penjual
     FROM orders o JOIN users s ON s.id = o.seller_id
     LEFT JOIN pembayaran p ON p.transaksi_id = o.id
     LEFT JOIN informasi_cod c ON c.transaksi_id = o.id
     WHERE (o.buyer_id = ? OR o.seller_id = ?) ORDER BY o.created_at DESC, o.id DESC`,
    [req.user.id, req.user.id]
  );

  let transactions = orders.map((o) => {
    const dateMatch = String(o.tanggal_jam_cod || '').match(/^(.*?\d{4})/);
    return {
      id: o.id,
      isBuyer: o.buyer_id === req.user.id,
      orderStatus: o.status,
      paymentStatus: o.pembayaran_status,
      namaProduk: o.nama_produk,
      penjual: o.penjual,
      tanggalCod: dateMatch ? dateMatch[1].trim() : o.tanggal_jam_cod || 'Jadwal COD belum diatur',
      harga: o.harga,
      subtotalHarga: storedAmounts(o).subtotal,
      biayaAdmin: storedAmounts(o).adminFee,
      totalHarga: storedAmounts(o).total,
      penjualTerima: storedAmounts(o).sellerReceives,
      biayaPenjualLama: storedAmounts(o).legacySellerFee,
      tanggalBeli: `Dibeli ${dateLong(o.created_at)}`,
      status: o.status === 'Selesai' ? 'Selesai' : o.status === 'Dibatalkan' ? 'Dibatalkan' : 'Berjalan',
      foto: o.foto_produk
    };
  });

  if (status && status !== 'Semua') {
    transactions = transactions.filter((t) => t.status.toLowerCase() === String(status).toLowerCase());
  }

  res.json({ success: true, user: userPayload(req.user), transactions });
});

// PUT /api/profile
const updateProfile = h(async (req, res) => {
  const nama = req.body.nama.trim();
  const npm = req.body.npm.trim();
  const email = req.body.email.trim().toLowerCase();
  if (npm !== req.user.npm || email !== req.user.email.toLowerCase()) throw new HttpError(403, 'Perubahan NPM atau email memerlukan verifikasi identitas melalui admin.');

  const [clash] = await db.query(
    'SELECT id, email, npm FROM users WHERE (LOWER(email) = ? OR npm = ?) AND id <> ?',
    [email, npm, req.user.id]
  );
  if (clash[0]) {
    throw new HttpError(409, clash[0].email.toLowerCase() === email ? 'Email sudah dipakai akun lain.' : 'NPM sudah dipakai akun lain.');
  }

  await db.query('UPDATE users SET nama = ?, npm = ?, email = ? WHERE id = ?', [nama, npm, email, req.user.id]);

  res.json({
    success: true,
    message: 'Profil berhasil diperbarui!',
    user: userPayload({ ...req.user, nama, npm, email })
  });
});

module.exports = { getProfileAndTransactions, updateProfile };
