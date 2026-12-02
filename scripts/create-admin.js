// Membuat / mereset akun admin.
//   npm run admin:create                         -> pakai ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_NAME dari .env
//   npm run admin:create -- email password nama  -> pakai nilai dari argumen
const mysql = require('mysql2/promise');
const { db } = require('../config/env');
const { hashPassword } = require('../utils/auth');

// query(sql, params) -> [rows]  (kompatibel dengan koneksi mysql2)
async function ensureAdmin(query, opts = {}) {
  const email = String(opts.email || process.env.ADMIN_EMAIL || 'admin').trim().toLowerCase();
  const password = String(opts.password || process.env.ADMIN_PASSWORD || 'admin123');
  const nama = String(opts.nama || process.env.ADMIN_NAME || 'Administrator').trim();

  const [rows] = await query('SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1', [email]);
  if (rows[0]) {
    await query(
      "UPDATE users SET password_hash = ?, role = 'admin', status = 'verified', nama = ? WHERE id = ?",
      [hashPassword(password), nama, rows[0].id]
    );
    return { email, password, created: false };
  }

  await query(
    `INSERT INTO users (nama, prodi, npm, email, password_hash, role, status, ktm_path, reject_reason, created_at)
     VALUES (?, '', ?, ?, ?, 'admin', 'verified', NULL, '', ?)`,
    [nama, `ADMIN-${Date.now()}`, email, hashPassword(password), new Date()]
  );
  return { email, password, created: true };
}

module.exports = { ensureAdmin };

if (require.main === module) {
  (async () => {
    const [email, password, nama] = process.argv.slice(2);
    const conn = await mysql.createConnection({ ...db, charset: 'utf8mb4' });
    try {
      const r = await ensureAdmin((sql, p) => conn.query(sql, p), { email, password, nama });
      console.log(`✔ Admin ${r.created ? 'dibuat' : 'diperbarui'}: login "${r.email}" / password "${r.password}"`);
    } finally {
      await conn.end();
    }
  })().catch((err) => {
    console.error('✖ Gagal membuat admin:', err.message);
    process.exit(1);
  });
}