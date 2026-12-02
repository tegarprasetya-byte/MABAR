// Membuat database + tabel di MySQL Laragon.
//   npm run db:setup     -> tabel kosong + 1 akun admin (dari .env)        <- default, tanpa data contoh
//   npm run db:demo      -> tabel + data contoh lengkap (database/seed.sql)
//   npm run db:schema    -> tabel kosong saja, tanpa akun apa pun
// PERINGATAN: semua mode menghapus & membuat ulang semua tabel.
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { db } = require('../config/env');
const { ensureAdmin } = require('./create-admin');

async function runFile(conn, file) {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'database', file), 'utf8');
  // Nama database di file SQL disesuaikan dengan DB_NAME di .env
  await conn.query(db.database === 'mabar' ? sql : sql.replace(/\bmabar\b/g, db.database));
  console.log(`✔ ${file} dijalankan`);
}

async function main() {
  const mode = process.argv.includes('--demo') ? 'demo' : process.argv.includes('--schema-only') ? 'schema' : 'admin';

  const conn = await mysql.createConnection({
    host: db.host, port: db.port, user: db.user, password: db.password,
    charset: 'utf8mb4', multipleStatements: true
  });

  try {
    await runFile(conn, 'schema.sql');

    if (mode === 'demo') {
      await runFile(conn, 'seed.sql');
      console.log('  Akun contoh: admin / 123  (lihat README untuk daftar lengkap)');
    } else if (mode === 'admin') {
      const r = await ensureAdmin((sql, p) => conn.query(sql, p));
      console.log(`✔ Akun admin dibuat: login "${r.email}" / password "${r.password}"`);
    }
    console.log(`Selesai. Database "${db.database}" siap dipakai.`);
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('✖ Gagal setup database:', err.message);
  console.error('  Pastikan MySQL di Laragon sudah Start dan pengaturan DB_* di .env benar.');
  process.exit(1);
});