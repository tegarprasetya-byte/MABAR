const db = require('../config/db');

// Class Notifikasi.kirimNotifikasi(): simpan notifikasi untuk satu pengguna.
// Kegagalan kirim notifikasi tidak boleh menggagalkan proses utama.
async function kirimNotifikasi(userId, jenis, isiPesan, link = null) {
  if (!userId) return;
  try {
    await db.query(
      'INSERT INTO notifications (user_id, jenis, isi_pesan, link, waktu, status_baca) VALUES (?, ?, ?, ?, ?, 0)',
      [userId, jenis, String(isiPesan).slice(0, 300), link, new Date()]
    );
  } catch (err) {
    console.error('Gagal mengirim notifikasi:', err.message);
  }
}

module.exports = { kirimNotifikasi };
