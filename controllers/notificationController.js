const db = require('../config/db');
const h = require('../utils/asyncHandler');
const HttpError = require('../utils/httpError');

const toApi = (n) => ({
  id: n.id,
  jenis: n.jenis,
  isiPesan: n.isi_pesan,
  link: n.link || '',
  waktu: n.waktu,
  statusBaca: Boolean(n.status_baca)
});

// GET /api/notifications  (30 notifikasi terbaru milik user + jumlah yang belum dibaca)
const getNotifications = h(async (req, res) => {
  const [rows] = await db.query(
    'SELECT id, jenis, isi_pesan, link, waktu, status_baca FROM notifications WHERE user_id = ? ORDER BY waktu DESC, id DESC LIMIT 30',
    [req.user.id]
  );
  const [[{ n }]] = await db.query(
    'SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND status_baca = 0',
    [req.user.id]
  );
  res.json({ success: true, unread: n, data: rows.map(toApi) });
});

// PATCH /api/notifications/:id/read   (Notifikasi.tandaiDibaca)
const tandaiDibaca = h(async (req, res) => {
  if (!/^\d+$/.test(req.params.id) || Number(req.params.id) > 2147483647) throw new HttpError(400, 'ID notifikasi tidak valid.');
  const [r] = await db.query(
    'UPDATE notifications SET status_baca = 1 WHERE id = ? AND user_id = ?',
    [req.params.id, req.user.id]
  );
  if (!r.affectedRows) throw new HttpError(404, 'Notifikasi tidak ditemukan.');
  res.json({ success: true });
});

// PATCH /api/notifications/read-all
const tandaiSemuaDibaca = h(async (req, res) => {
  await db.query('UPDATE notifications SET status_baca = 1 WHERE user_id = ?', [req.user.id]);
  res.json({ success: true });
});

module.exports = { getNotifications, tandaiDibaca, tandaiSemuaDibaca };
