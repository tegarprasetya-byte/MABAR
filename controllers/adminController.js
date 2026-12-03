const db = require('../config/db');
const h = require('../utils/asyncHandler');
const HttpError = require('../utils/httpError');
const { kirimNotifikasi } = require('../utils/notify');

const count = async (sql) => {
  const [rows] = await db.query(sql);
  return Number(rows[0].n);
};

// GET /api/admin/dashboard
const getDashboard = h(async (req, res) => {
  const [ktm] = await db.query(
    "SELECT id, nama FROM users WHERE role = 'user' AND status = 'pending' ORDER BY created_at ASC LIMIT 10"
  );
  const [reps] = await db.query("SELECT id, jenis FROM reports WHERE decision = '' ORDER BY created_at ASC LIMIT 10");
  const [mods] = await db.query("SELECT id, nama FROM products WHERE status = 'Dilaporkan' ORDER BY created_at DESC LIMIT 10");

  const reviewQueue = [
    ...ktm.map((u) => ({
      id: `ktm-${u.id}`,
      jenis: 'Verifikasi KTM',
      ringkasan: `Pengajuan KTM baru dari ${u.nama}`,
      targetUrl: '/admin-verifikasi-ktm.html'
    })),
    ...reps.map((r) => ({
      id: r.id,
      jenis: 'Laporan',
      ringkasan: r.jenis,
      targetUrl: `/admin-tinjau-laporan.html?id=${encodeURIComponent(r.id)}`
    })),
    ...mods.map((p) => ({
      id: p.id,
      jenis: 'Moderasi Produk',
      ringkasan: `Produk dilaporkan: ${p.nama}`,
      targetUrl: '/admin-moderasi-produk.html'
    }))
  ];

  res.json({
    success: true,
    stats: {
      ktmMenunggu: await count("SELECT COUNT(*) AS n FROM users WHERE role = 'user' AND status = 'pending'"),
      produkDilaporkan: await count("SELECT COUNT(*) AS n FROM products WHERE status = 'Dilaporkan'"),
      laporanBaru: await count("SELECT COUNT(*) AS n FROM reports WHERE decision = ''")
    },
    reviewQueue
  });
});

// GET /api/admin/products
const getModerationProducts = h(async (req, res) => {
  const { search = '', status = 'Semua status' } = req.query;
  const where = [];
  const params = [];

  if (status && status !== 'Semua status') {
    where.push('LOWER(p.status) = ?');
    params.push(String(status).toLowerCase());
  }
  if (String(search).trim()) {
    const kw = `%${String(search).trim().toLowerCase()}%`;
    where.push('(LOWER(p.nama) LIKE ? OR LOWER(u.nama) LIKE ? OR LOWER(p.kategori) LIKE ?)');
    params.push(kw, kw, kw);
  }

  const [rows] = await db.query(
    `SELECT p.id, p.nama, p.kategori, p.harga, p.kondisi, p.deskripsi, p.foto, p.status, u.nama AS penjual
     FROM products p JOIN users u ON u.id = p.user_id
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY (CASE WHEN p.status = 'Dilaporkan' THEN 0 ELSE 1 END), p.created_at DESC, p.id DESC`,
    params
  );

  res.json({
    success: true,
    data: rows.map((p) => ({
      ...p,
      deskripsi: p.deskripsi || '',
      buttonMode: ['Ditarik', 'Dilaporkan'].includes(p.status) ? 'Setujui' : 'Tarik'
    }))
  });
});

// PATCH /api/admin/products/:id/moderate
const moderateProduct = h(async (req, res) => {
  const [rows] = await db.query('SELECT id, user_id, nama, status FROM products WHERE id = ?', [req.params.id]);
  if (!rows[0]) throw new HttpError(404, 'Produk tidak ditemukan.');

  const { action } = req.body;
  if (['Terjual','Direservasi'].includes(rows[0].status)) throw new HttpError(409, 'Produk terjual tidak dapat diaktifkan kembali oleh moderasi.');
  const status = action === 'takedown' ? 'Ditarik' : 'Aktif';
  await db.query('UPDATE products SET status = ? WHERE id = ?', [status, req.params.id]);
  await kirimNotifikasi(
    rows[0].user_id, 'produk',
    status === 'Ditarik' ? `Produk "${rows[0].nama}" ditarik oleh admin.` : `Produk "${rows[0].nama}" disetujui admin dan tampil kembali.`,
    '/produk-saya.html'
  );

  res.json({
    success: true,
    message: action === 'takedown' ? 'Produk ditarik/diturunkan' : 'Produk disetujui',
    data: { id: req.params.id, status, buttonMode: action === 'takedown' ? 'Setujui' : 'Tarik' }
  });
});

// GET /api/admin/ktm  (antrean verifikasi = user berstatus pending)
const getKtmList = h(async (req, res) => {
  const [rows] = await db.query(
    "SELECT id, nama, npm, ktm_path, status, reject_reason FROM users WHERE role = 'user' AND status = 'pending' ORDER BY created_at ASC, id ASC"
  );
  res.json({
    success: true,
    data: rows.map((u) => ({
      id: String(u.id),
      nama: u.nama,
      nim: u.npm,
      ktmUrl: u.ktm_path || '',
      status: u.status,
      alasanPenolakan: u.reject_reason || ''
    }))
  });
});

// PATCH /api/admin/ktm/:id/verify  -> langsung mengubah status akun di tabel users
const verifyKtm = h(async (req, res) => {
  const id = Number(req.params.id);
  const [rows] = await db.query("SELECT id, nama, npm FROM users WHERE id = ? AND role = 'user' AND status = 'pending'", [id]);
  const user = rows[0];
  if (!user) throw new HttpError(404, 'Pengajuan KTM tidak ditemukan atau sudah diproses.');

  const { action, reason = '' } = req.body;
  const approve = action === 'approve';

  await db.query('UPDATE users SET status = ?, reject_reason = ? WHERE id = ?', [
    approve ? 'verified' : 'rejected',
    approve ? '' : String(reason).trim().slice(0, 255),
    id
  ]);
  await kirimNotifikasi(
    id, 'verifikasi',
    approve ? 'KTM kamu terverifikasi. Selamat datang di MABAR!' : `Verifikasi KTM ditolak: ${String(reason).trim().slice(0, 150) || 'data tidak sesuai'}.`
  );

  res.json({
    success: true,
    message: approve ? 'KTM terverifikasi' : 'KTM ditolak',
    data: { id: String(id), nama: user.nama, status: approve ? 'verified' : 'rejected' }
  });
});

async function readPlatformFee() {
  const [history] = await db.query('SELECT effective_date, percentage, active FROM platform_fee_history ORDER BY id DESC');
  const active = history.find((x) => x.active) || history[0];
  return {
    percentage: active ? Number(active.percentage) : 0,
    effectiveDate: active ? active.effective_date : '',
    history: history.map((x) => ({
      date: x.effective_date,
      percentage: Number(x.percentage),
      active: Boolean(x.active)
    }))
  };
}

// GET /api/admin/platform-fee
const getPlatformFee = h(async (req, res) => {
  res.json({ success: true, data: await readPlatformFee() });
});

// PUT /api/admin/platform-fee
const updatePlatformFee = h(async (req, res) => {
  const pct = Number(req.body.percentage);
  const effectiveDate = req.body.effectiveDate.trim();

  await db.query('UPDATE platform_fee_history SET active = 0');

  const [same] = await db.query(
    'SELECT id FROM platform_fee_history WHERE effective_date = ? AND percentage = ? LIMIT 1',
    [effectiveDate, pct]
  );
  if (same[0]) {
    await db.query('UPDATE platform_fee_history SET active = 1 WHERE id = ?', [same[0].id]);
  } else {
    await db.query('INSERT INTO platform_fee_history (effective_date, percentage, active) VALUES (?, ?, 1)', [effectiveDate, pct]);
  }

  res.json({
    success: true,
    message: `Platform diperbarui menjadi ${pct}%`,
    data: await readPlatformFee()
  });
});

// GET /api/admin/reports  (yang belum diputuskan tampil paling atas)
const getReports = h(async (req, res) => {
  const [rows] = await db.query(
    `SELECT r.*, rp.nama AS pelapor_nama, tu.nama AS terlapor_nama
     FROM reports r
     JOIN users rp ON rp.id = r.reporter_id
     LEFT JOIN users tu ON tu.id = r.reported_user_id
     ORDER BY (CASE WHEN r.decision = '' THEN 0 ELSE 1 END), r.created_at DESC, r.id DESC`
  );

  let evidence = [];
  if (rows.length) {
    [evidence] = await db.query('SELECT report_id, path FROM report_evidence WHERE report_id IN (?) ORDER BY id ASC', [rows.map((r) => r.id)]);
  }

  res.json({
    success: true,
    data: rows.map((r) => {
      const files = evidence.filter((e) => e.report_id === r.id).map((e) => e.path);
      return {
        id: r.id,
        jenisLaporan: r.jenis,
        pelapor: r.pelapor_nama,
        terlapor: r.terlapor_nama || '-',
        productId: r.product_id,
        deskripsi: r.deskripsi,
        bukti: files[0] || '',
        buktiList: files,
        decision: r.decision,
        sanction: r.sanction,
        adminNote: r.admin_note || ''
      };
    })
  });
});

const SANCTIONS = ['Peringatan', 'Tarik Produk', 'Tangguhkan Akun Sementara', 'Tidak Ada Sanksi'];

// PATCH /api/admin/reports/:id/decision
const submitReportDecision = h(async (req, res) => {
  const [rows] = await db.query('SELECT * FROM reports WHERE id = ?', [req.params.id]);
  const report = rows[0];
  if (!report) throw new HttpError(404, 'Laporan tidak ditemukan.');
  if (report.decision) throw new HttpError(409, 'Laporan sudah diputuskan.');

  const { decision, adminNote = '' } = req.body;
  const sanction = decision === 'invalid' ? 'Tidak Ada Sanksi' : SANCTIONS.includes(req.body.sanction) ? req.body.sanction : 'Peringatan';
  const valid = decision === 'valid';

  const [changed] = await db.query(
    "UPDATE reports SET decision = ?, sanction = ?, admin_note = ?, status = ? WHERE id = ? AND decision = ''",
    [decision, sanction, String(adminNote).trim().slice(0, 2000), valid ? 'Laporan Valid' : 'Laporan Tidak Valid', report.id]
  );

  if (!changed.affectedRows) throw new HttpError(409, 'Laporan sudah diputuskan.');
  // Dampak sanksi hanya berlaku bila laporan valid
  if (valid && sanction === 'Tarik Produk' && report.product_id) {
    await db.query("UPDATE products SET status = 'Ditarik' WHERE id = ?", [report.product_id]);
  }
  if (valid && sanction === 'Tangguhkan Akun Sementara' && report.reported_user_id) {
    const until = new Date(Date.now() + 7 * 24 * 3600 * 1000);
    await db.query("UPDATE users SET suspended_until = ? WHERE id = ? AND role = 'user'", [until, report.reported_user_id]);
  }

  // Produk yang masih berstatus "Dilaporkan" kembali aktif bila tidak ada laporan lain yang menunggu
  if (report.product_id) {
    const [open] = await db.query(
      "SELECT id FROM reports WHERE product_id = ? AND decision = '' AND id <> ? LIMIT 1",
      [report.product_id, report.id]
    );
    if (!open[0]) {
      await db.query("UPDATE products SET status = 'Aktif' WHERE id = ? AND status = 'Dilaporkan'", [report.product_id]);
    }
  }

  await kirimNotifikasi(
    report.reporter_id, 'laporan',
    `Laporanmu telah ditinjau admin: ${valid ? 'valid' : 'tidak valid'}.`
  );
  if (valid && report.reported_user_id) {
    await kirimNotifikasi(
      report.reported_user_id, 'laporan',
      sanction === 'Tidak Ada Sanksi' ? 'Ada laporan terhadapmu yang dinyatakan valid oleh admin.' : `Ada laporan terhadapmu yang dinyatakan valid. Sanksi: ${sanction}.`
    );
  }

  res.json({
    success: true,
    message: valid ? 'Laporan ditandai valid' : 'Laporan ditandai tidak valid',
    data: { id: report.id, decision, sanction, adminNote: String(adminNote).trim() }
  });
});

module.exports = {
  getDashboard,
  getModerationProducts,
  moderateProduct,
  getKtmList,
  verifyKtm,
  getPlatformFee,
  updatePlatformFee,
  getReports,
  submitReportDecision
};
