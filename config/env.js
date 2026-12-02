// Loader .env sederhana (tanpa library tambahan) + konfigurasi default untuk Laragon.
const fs = require('fs');
const path = require('path');

const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
}

module.exports = {
  port: Number(process.env.PORT) || 3000,
  authSecret: process.env.AUTH_SECRET || 'mabar-dev-secret-ganti-di-file-env',
  db: {
    // 127.0.0.1 (bukan "localhost") supaya Node tidak mencoba IPv6 (::1) di Windows
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'mabar'
  }
};
