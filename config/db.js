const mysql = require('mysql2/promise');
const { db } = require('./env');

const pool = mysql.createPool({
  ...db,
  waitForConnections: true,
  connectionLimit: 10,
  charset: 'utf8mb4',
  decimalNumbers: true
});

// db.query(sql, params) -> [rows] untuk SELECT, [{ insertId, affectedRows }] untuk INSERT/UPDATE/DELETE
module.exports = {
  query: (sql, params) => pool.query(sql, params),
  pool
};
