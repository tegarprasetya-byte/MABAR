const { validFutureWib } = require('../utils/codTime');
const db = require('../config/db');
const h = require('../utils/asyncHandler');
const HttpError = require('../utils/httpError');
const { newId, rupiah, initialsOf, colorFor } = require('../utils/helpers');
const { kirimNotifikasi } = require('../utils/notify');

const BASE_SQL = `
  SELECT b.*,
         tp.nama AS t_nama, tp.harga AS t_harga, tp.kondisi AS t_kondisi, tp.foto AS t_foto,
         op.nama AS o_nama, op.harga AS o_harga, op.kondisi AS o_kondisi, op.foto AS o_foto,
         pu.nama AS proposer_nama,
         ou.nama AS owner_nama,
         c.id AS cod_id, c.lokasi AS cod_lokasi, c.waktu_pertemuan, c.catatan AS cod_catatan,
         c.penjual_setuju, c.status_cod
  FROM barters b
  JOIN products tp ON tp.id = b.target_product_id
  JOIN products op ON op.id = b.offered_product_id
  JOIN users pu ON pu.id = b.proposer_id
  JOIN users ou ON ou.id = b.owner_id
  LEFT JOIN informasi_cod c ON c.barter_id = b.id`;

// Bentuk data disesuaikan dengan sudut pandang user yang sedang login
const toApi = (b, me) => {
  const isOwner = b.owner_id === me;
  const otherName = isOwner ? b.proposer_nama : b.owner_nama;

  return {
    id: b.id,
    direction: isOwner ? 'masuk' : 'terkirim',
    penawar: otherName,
    penawarId: isOwner ? b.proposer_id : b.owner_id,
    initials: initialsOf(otherName),
    avatarBg: colorFor(otherName),
    targetProductId: b.target_product_id,
    barangDiincar: {
      nama: b.t_nama,
      hargaText: rupiah(b.t_harga),
      kondisi: b.t_kondisi,
      foto: b.t_foto
    },
    barangTawaran: {
      nama: b.o_nama,
      hargaText: rupiah(b.o_harga),
      kondisi: b.o_kondisi,
      tambahanUang: b.tambahan_uang > 0 ? `+${Number(b.tambahan_uang).toLocaleString('id-ID')} Tambahan uang` : '',
      foto: b.o_foto
    },
    pesan: b.pesan || '-',
    status: b.status,
    myConfirmed: Boolean(isOwner ? b.owner_confirmed : b.proposer_confirmed),
    cod: b.cod_id
      ? {
          lokasi: b.cod_lokasi,
          tanggalJam: b.waktu_pertemuan,
          catatan: b.cod_catatan || '',
          penjualSetuju: Boolean(b.penjual_setuju),
          statusCod: b.status_cod
        }
      : null
  };
};

// GET /api/barters  (tawaran masuk & terkirim milik user yang login)
const getAllBarters = h(async (req, res) => {
  const me = req.user.id;
  const [rows] = await db.query(
    `${BASE_SQL} WHERE b.proposer_id = ? OR b.owner_id = ? ORDER BY b.created_at DESC, b.id DESC`,
    [me, me]
  );
  res.json({ success: true, data: rows.map((b) => toApi(b, me)) });
});

// POST /api/barters
const createBarterOffer = h(async (req, res) => {
  const me = req.user.id;
  const { targetProductId, offeredProductId, tambahanUang, pesan } = req.body;

  const [targets] = await db.query('SELECT id, user_id, status FROM products WHERE id = ?', [targetProductId]);
  const [offers] = await db.query('SELECT id, user_id, status FROM products WHERE id = ?', [offeredProductId]);
  const target = targets[0];
  const offered = offers[0];

  if (!target) throw new HttpError(404, 'Produk yang ingin dibarter tidak ditemukan.');
  if (target.status !== 'Aktif') throw new HttpError(409, 'Produk yang diincar sudah tidak tersedia.');
  if (target.user_id === me) throw new HttpError(400, 'Kamu tidak bisa barter dengan produkmu sendiri.');
  if (!offered || offered.user_id !== me) throw new HttpError(400, 'Produk yang ditawarkan harus milikmu sendiri.');
  if (offered.status !== 'Aktif') throw new HttpError(409, 'Produk yang kamu tawarkan harus berstatus Aktif.');

  const [dup] = await db.query(
    "SELECT id FROM barters WHERE proposer_id = ? AND target_product_id = ? AND offered_product_id = ? AND status = 'pending' LIMIT 1",
    [me, target.id, offered.id]
  );
  if (dup[0]) throw new HttpError(409, 'Tawaran yang sama masih menunggu jawaban pemilik.');

  const cash = Number(tambahanUang || 0);
  const id = newId('barter');

  await db.query(
    `INSERT INTO barters (id, proposer_id, owner_id, target_product_id, offered_product_id, tambahan_uang, pesan, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
    [id, me, target.user_id, target.id, offered.id, cash, pesan ? String(pesan).trim().slice(0, 1000) : '', new Date()]
  );

  const [rows] = await db.query(`${BASE_SQL} WHERE b.id = ?`, [id]);
  await kirimNotifikasi(
    target.user_id, 'barter',
    `${req.user.nama} mengajukan barter untuk "${rows[0].t_nama}" milikmu.`,
    '/daftar-barter.html'
  );
  res.status(201).json({
    success: true,
    message: 'Tawaran barter berhasil dikirim ke pemilik produk!',
    data: toApi(rows[0], me)
  });
});

// PATCH /api/barters/:id/respond  (hanya pemilik barang yang diincar)
const respondBarterOffer = h(async (req, res) => {
  const me = req.user.id;
  const { action } = req.body;

  const [rows] = await db.query(`${BASE_SQL} WHERE b.id = ?`, [req.params.id]);
  const barter = rows[0];
  if (!barter || barter.owner_id !== me) {
    throw new HttpError(404, 'Tawaran barter tidak ditemukan.');
  }
  if (barter.status !== 'pending') {
    throw new HttpError(409, 'Tawaran ini sudah ditanggapi.');
  }

  const status = action === 'accept' ? 'accepted' : 'rejected';
  const conn = await db.pool.getConnection();
  try {
    await conn.beginTransaction();
    if (status === 'accepted') {
      const ids = [barter.target_product_id, barter.offered_product_id].sort();
      const [products] = await conn.query('SELECT id, status FROM products WHERE id IN (?) ORDER BY id FOR UPDATE', [ids]);
      if (products.length !== 2 || products.some(p => p.status !== 'Aktif')) throw new HttpError(409, 'Salah satu produk tidak tersedia.');
      const [orders] = await conn.query("SELECT id FROM orders WHERE product_id IN (?) AND status NOT IN ('Selesai','Dibatalkan') LIMIT 1", [ids]);
      if (orders.length) throw new HttpError(409, 'Produk sedang dalam transaksi.');
      await conn.query("UPDATE products SET status = 'Direservasi' WHERE id IN (?)", [ids]);
    }
    const [changed] = await conn.query("UPDATE barters SET status = ? WHERE id = ? AND status = 'pending'", [status, barter.id]);
    if (!changed.affectedRows) throw new HttpError(409, 'Tawaran sudah ditanggapi.');
    await conn.commit();
  } catch (err) { await conn.rollback(); throw err; } finally { conn.release(); }
  await kirimNotifikasi(
    barter.proposer_id, 'barter',
    `${req.user.nama} ${status === 'accepted' ? 'menerima' : 'menolak'} tawaran barter untuk "${barter.t_nama}".`,
    '/daftar-barter.html'
  );

  res.json({
    success: true,
    message: action === 'accept' ? 'Barter diterima. Silakan atur jadwal COD.' : 'Barter Ditolak!',
    data: toApi({ ...barter, status }, me)
  });
});

// PUT /api/barters/:id/cod  { lokasi, tanggalJam, catatan?, penjualSetuju? }
// InformasiCOD untuk barter: hanya setelah tawaran diterima, oleh pengaju atau pemilik barang
const saveBarterCod = h(async (req, res) => {
  const me = req.user.id;
  const [rows] = await db.query(`${BASE_SQL} WHERE b.id = ?`, [req.params.id]);
  const barter = rows[0];
  if (!barter || (barter.owner_id !== me && barter.proposer_id !== me)) {
    throw new HttpError(404, 'Tawaran barter tidak ditemukan.');
  }
  if (barter.status !== 'accepted') {
    throw new HttpError(409, 'Jadwal COD baru bisa diatur setelah tawaran barter diterima.');
  }

  const { lokasi, tanggalJam, catatan, penjualSetuju } = req.body;
  if (typeof lokasi !== 'string' || !lokasi.trim() || lokasi.length > 150 || !validFutureWib(tanggalJam)) {
    throw new HttpError(400, 'Isi lokasi dan jadwal pertemuan yang valid di masa depan (WIB).');
  }
  const agreed = penjualSetuju === true || penjualSetuju === 'true';
  if (barter.penjual_setuju) throw new HttpError(409, 'Jadwal sudah disetujui.');
  if (agreed && (me !== barter.owner_id || !barter.cod_id || lokasi.trim() !== barter.cod_lokasi || tanggalJam.trim() !== barter.waktu_pertemuan)) throw new HttpError(403, 'Pemilik hanya boleh menyetujui jadwal yang diajukan.');
  if (!agreed && me !== barter.proposer_id) throw new HttpError(403, 'Jadwal diajukan oleh pengaju barter.');
  const values = [
    String(lokasi).trim().slice(0, 150), String(tanggalJam).trim().slice(0, 80),
    catatan ? String(catatan).trim() : '', agreed ? 1 : 0, agreed ? 'Disetujui' : 'Menunggu Persetujuan'
  ];

  if (barter.cod_id) {
    await db.query(
      'UPDATE informasi_cod SET lokasi = ?, waktu_pertemuan = ?, catatan = ?, penjual_setuju = ?, status_cod = ? WHERE id = ?',
      [...values, barter.cod_id]
    );
  } else {
    await db.query(
      `INSERT INTO informasi_cod (id, barter_id, transaksi_id, lokasi, waktu_pertemuan, catatan, penjual_setuju, status_cod)
       VALUES (?, ?, NULL, ?, ?, ?, ?, ?)`,
      [newId('cod'), barter.id, ...values]
    );
  }

  const other = barter.owner_id === me ? barter.proposer_id : barter.owner_id;
  await kirimNotifikasi(
    other, 'cod',
    `${req.user.nama} ${agreed ? 'menyetujui' : 'mengirim'} jadwal COD barter "${barter.t_nama}".`,
    '/daftar-barter.html'
  );

  const [after] = await db.query(`${BASE_SQL} WHERE b.id = ?`, [barter.id]);
  res.json({ success: true, message: 'Jadwal COD barter tersimpan.', data: toApi(after[0], me) });
});

const completeBarter = h(async (req,res) => {
  const me = req.user.id;
  const conn = await db.pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT b.*, c.status_cod FROM barters b LEFT JOIN informasi_cod c ON c.barter_id = b.id WHERE b.id = ? FOR UPDATE', [req.params.id]);
    const b = rows[0];
    if (!b || ![b.owner_id,b.proposer_id].includes(me)) throw new HttpError(404,'Barter tidak ditemukan.');
    if (b.status !== 'accepted' || b.status_cod !== 'Disetujui') throw new HttpError(409,'Jadwal COD belum disetujui atau barter sudah selesai.');
    const owner = b.owner_id === me;
    const done = owner ? Boolean(b.proposer_confirmed) : Boolean(b.owner_confirmed);
    await conn.query(owner ? 'UPDATE barters SET owner_confirmed = 1 WHERE id = ?' : 'UPDATE barters SET proposer_confirmed = 1 WHERE id = ?', [b.id]);
    if (done) {
      await conn.query("UPDATE barters SET status = 'completed' WHERE id = ?", [b.id]);
      await conn.query("UPDATE products SET status = 'Terjual' WHERE id IN (?) AND status = 'Direservasi'", [[b.target_product_id,b.offered_product_id]]);
    }
    await conn.commit();
    res.json({success:true,message: done ? 'Barter selesai.' : 'Konfirmasi tersimpan. Menunggu pihak lain.'});
  } catch (err) { await conn.rollback(); throw err; } finally { conn.release(); }
});
module.exports = { getAllBarters, createBarterOffer, respondBarterOffer, saveBarterCod, completeBarter };
