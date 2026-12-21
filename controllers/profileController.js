const db = require('../config/db');
const h = require('../utils/asyncHandler');
const HttpError = require('../utils/httpError');
const { storedAmounts } = require('../utils/checkoutAmounts');
const { removeReqFiles, removeUploadedFile } = require('../utils/helpers');
const fs = require('fs');
const path = require('path');

const dateLong = (d) =>
  new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

const userPayload = (u) => ({
  id: u.id,
  nama: u.nama,
  email: u.email,
  npm: u.npm,
  role: u.role,
  foto_profil: u.foto_profil || '/images/default-avatar.svg',
  avatar: u.foto_profil || '/images/default-avatar.svg'
});

// GET /api/profile?status=Semua|Berjalan|Selesai
const getProfileAndTransactions = h(async (req, res) => {
  const { status } = req.query;

  await db.query("UPDATE orders SET status = 'Dibatalkan' WHERE (buyer_id = ? OR seller_id = ?) AND status IN ('Menunggu Jadwal COD','Menunggu Pembayaran') AND batas_waktu <= NOW() AND EXISTS (SELECT 1 FROM pembayaran p WHERE p.transaksi_id = orders.id AND p.status = 'Menunggu' AND p.bukti_bayar IS NULL)", [req.user.id, req.user.id]);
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
  let conn, committed=false;
  try {
  if(req.file){const header=Buffer.alloc(12);const fd=fs.openSync(path.join(__dirname,'..','uploads',req.file.filename),'r');let count;try{count=fs.readSync(fd,header,0,12,0);}finally{fs.closeSync(fd);}
    const detected=count>=3&&header[0]===255&&header[1]===216&&header[2]===255?'image/jpeg':count>=8&&header.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'image/png':count>=12&&header.toString('ascii',0,4)==='RIFF'&&header.toString('ascii',8,12)==='WEBP'?'image/webp':'';
    if(!detected||detected!==req.file.mimetype)throw new HttpError(400,'Format gambar harus JPG, PNG, atau WEBP.');}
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

  const reset=req.body.resetFoto==='true'||req.body.resetFoto===true;
  if(req.file&&reset)throw new HttpError(400,'Pilih ganti foto atau gunakan foto default.');
  conn=await db.pool.getConnection();await conn.beginTransaction();
  const [previous]=await conn.query('SELECT foto_profil FROM users WHERE id=? FOR UPDATE',[req.user.id]);
  if(!previous[0])throw new HttpError(404,'Akun tidak ditemukan.');
  const oldPhoto=previous[0].foto_profil||'/images/default-avatar.svg';
  const foto_profil=req.file?'/uploads/'+req.file.filename:reset?'/images/default-avatar.svg':oldPhoto;
  await conn.query('UPDATE users SET nama=?,foto_profil=? WHERE id=?',[nama,foto_profil,req.user.id]);
  await conn.commit();committed=true;
  if(oldPhoto!==foto_profil&&/^\/uploads\/profile-[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(oldPhoto))removeUploadedFile(oldPhoto);

  res.json({
    success: true,
    message: 'Profil berhasil diperbarui!',
    user: userPayload({ ...req.user, nama, npm, email, foto_profil })
  });
  }catch(err){if(!committed){if(conn)await conn.rollback();removeReqFiles(req);}throw err;}finally{if(conn)conn.release();}
});

module.exports = { getProfileAndTransactions, updateProfile };
