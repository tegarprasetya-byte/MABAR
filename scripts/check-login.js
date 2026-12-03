// Diagnosa login: kenapa suatu akun tidak bisa masuk?
//   npm run check:login                              -> daftar semua akun + statusnya
//   npm run check:login -- <email-atau-npm> <password>  -> simulasi login & tampilkan penyebabnya
const db = require('../config/db');
const { verifyPassword } = require('../utils/auth');

async function main() {
  const [identifier, password] = process.argv.slice(2);

  if (!identifier) {
    const [rows] = await db.query('SELECT id, nama, email, npm, role, status, reject_reason FROM users ORDER BY id');
    console.table(rows.map((u) => ({ id: u.id, nama: u.nama, email: u.email, npm: u.npm, role: u.role, status: u.status, alasan_tolak: u.reject_reason })));
    console.log('Hanya akun berstatus "verified" yang bisa login.');
    return;
  }

  const key = identifier.trim().toLowerCase();
  const [rows] = await db.query('SELECT * FROM users WHERE LOWER(email) = ? OR npm = ?', [key, key]);

  if (rows.length === 0) {
    console.log(`✖ Tidak ada akun dengan email/NPM "${identifier}".`);
    console.log('  -> Cek ejaan, atau jalankan "npm run check:login" untuk melihat semua akun.');
    return;
  }
  if (rows.length > 1) console.log(`⚠ Ada ${rows.length} akun cocok; login memakai yang pertama ditemukan.`);

  const u = rows[0];
  console.log(`Akun : #${u.id} ${u.nama} | email=${u.email} | npm=${u.npm} | role=${u.role}`);
  console.log(`Status: ${u.status}${u.reject_reason ? ' (' + u.reject_reason + ')' : ''}`);
  console.log(`Hash  : ${String(u.password_hash).startsWith('scrypt$') ? 'format benar (scrypt)' : '✖ FORMAT SALAH (bukan hasil register/admin:create) -> password tidak akan pernah cocok'}`);

  if (password === undefined) {
    console.log('(isi password sebagai argumen kedua untuk mengetes kecocokannya)');
  } else {
    console.log(`Password: ${verifyPassword(password, u.password_hash) ? '✔ COCOK' : '✖ TIDAK COCOK'}`);
  }

  console.log('\nKESIMPULAN');
  if (password !== undefined && !verifyPassword(password, u.password_hash)) {
    console.log('✖ Password salah (atau akun dibuat tanpa lewat halaman Daftar).');
    if (u.role === 'admin') {
      console.log(`   Reset dengan: npm run admin:create -- ${u.email} PasswordBaru`);
    } else {
      console.log('   Reset lewat "Lupa kata sandi" di halaman login (butuh OTP dari email akun).');
    }
  } else if (u.status === 'pending') {
    console.log('✖ Akun masih "pending": admin belum menyetujui KTM-nya.');
    console.log(`   Setujui lewat halaman admin, atau SQL:  UPDATE users SET status = 'verified' WHERE id = ${u.id};`);
  } else if (u.status === 'rejected') {
    console.log('✖ KTM ditolak admin. Pengguna harus daftar ulang dengan email & NPM yang sama.');
  } else if (u.suspended_until && new Date(u.suspended_until) > new Date()) {
    console.log(`✖ Akun ditangguhkan sampai ${u.suspended_until}.`);
  } else {
    console.log('✔ Akun ini seharusnya BISA login. Kalau browser tetap menolak, tekan Ctrl+Shift+R dan coba lagi.');
  }
}

main()
  .catch((err) => console.error('✖ Gagal:', err.message))
  .finally(() => db.pool && db.pool.end());