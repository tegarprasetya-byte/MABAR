const db = require('../config/db');
const h = require('../utils/asyncHandler');
const HttpError = require('../utils/httpError');
const { newId, avatarFor } = require('../utils/helpers');

// Ambil percakapan milik user (semua, atau satu saja bila onlyId diisi) lengkap dengan pesannya
async function loadConversations(me, onlyId) {
  const params = [me, me, me];
  let sql = `
    SELECT c.id, c.last_message, c.last_at, u.id AS other_id, u.nama AS other_nama
    FROM conversations c
    JOIN users u ON u.id = CASE WHEN c.user_a = ? THEN c.user_b ELSE c.user_a END
    WHERE (c.user_a = ? OR c.user_b = ?)`;
  if (onlyId) {
    sql += ' AND c.id = ?';
    params.push(onlyId);
  }
  sql += ' ORDER BY c.last_at DESC, c.id DESC';

  const [convs] = await db.query(sql, params);
  if (convs.length === 0) return [];

  const [msgs] = await db.query(
    `SELECT m.conversation_id, m.sender_id, m.text, m.is_read, m.created_at, m.product_id, p.nama AS product_nama
     FROM messages m LEFT JOIN products p ON p.id = m.product_id
     WHERE m.conversation_id IN (?) ORDER BY m.id ASC`,
    [convs.map((c) => c.id)]
  );

  return convs.map((c) => {
    const own = msgs.filter((m) => m.conversation_id === c.id);
    return {
      id: c.id,
      otherUserId: c.other_id,
      name: c.other_nama,
      avatar: avatarFor(c.other_nama),
      lastMessage: c.last_message || '',
      unread: own.filter((m) => m.sender_id !== me && !m.is_read).length,
      messages: own.map((m) => ({
        sender: m.sender_id === me ? 'me' : 'them',
        text: m.text,
        waktu: m.created_at,
        statusBaca: Boolean(m.is_read),
        productId: m.product_id || null,
        productName: m.product_nama || null
      }))
    };
  });
}

async function assertParticipant(id, me) {
  const [rows] = await db.query(
    'SELECT id FROM conversations WHERE id = ? AND (user_a = ? OR user_b = ?)',
    [id, me, me]
  );
  if (!rows[0]) throw new HttpError(404, 'Percakapan tidak ditemukan.');
}

// GET /api/chats
const getConversations = h(async (req, res) => {
  res.json({ success: true, data: await loadConversations(req.user.id) });
});

// POST /api/chats  { userId }  -> buka (atau buat) percakapan dengan user lain
const startConversation = h(async (req, res) => {
  const me = req.user.id;
  const other = Number(req.body.userId);

  if (!Number.isSafeInteger(other) || other <= 0 || other === me) {
    throw new HttpError(400, 'Pengguna tujuan tidak valid.');
  }
  const [users] = await db.query("SELECT id FROM users WHERE id = ? AND status = 'verified' AND (suspended_until IS NULL OR suspended_until <= NOW())", [other]);
  if (!users[0]) throw new HttpError(404, 'Pengguna tidak ditemukan.');

  const a = Math.min(me, other);
  const b = Math.max(me, other);
  const [existing] = await db.query('SELECT id FROM conversations WHERE user_a = ? AND user_b = ?', [a, b]);
  if (existing[0]) {
    return res.json({ success: true, data: { id: existing[0].id } });
  }

  const id = newId('chat');
  const now = new Date();
  await db.query(
    "INSERT INTO conversations (id, user_a, user_b, last_message, last_at, created_at) VALUES (?, ?, ?, '', ?, ?) ON DUPLICATE KEY UPDATE id = id",
    [id, a, b, now, now]
  );
  const [saved] = await db.query('SELECT id FROM conversations WHERE user_a = ? AND user_b = ?', [a,b]);
  res.status(201).json({ success: true, data: { id: saved[0].id } });
});

// POST /api/chats/:id/messages
const sendMessage = h(async (req, res) => {
  const me = req.user.id;
  await assertParticipant(req.params.id, me);

  const text = String(req.body.text).trim();
  const now = new Date();

  // Chat.id_produk: produk yang sedang dibahas (opsional)
  let productId = null;
  if (req.body.productId) {
    const [prods] = await db.query('SELECT id FROM products WHERE id = ?', [String(req.body.productId)]);
    productId = prods[0] ? prods[0].id : null;
  }

  await db.query(
    'INSERT INTO messages (conversation_id, sender_id, product_id, text, is_read, created_at) VALUES (?, ?, ?, ?, 0, ?)',
    [req.params.id, me, productId, text, now]
  );
  await db.query('UPDATE conversations SET last_message = ?, last_at = ? WHERE id = ?', [text, now, req.params.id]);

  const [conv] = await loadConversations(me, req.params.id);
  res.status(201).json({ success: true, data: conv });
});

// PATCH /api/chats/:id/read
const markAsRead = h(async (req, res) => {
  const me = req.user.id;
  await assertParticipant(req.params.id, me);
  await db.query('UPDATE messages SET is_read = 1 WHERE conversation_id = ? AND sender_id <> ?', [req.params.id, me]);
  res.json({ success: true });
});

module.exports = { getConversations, startConversation, sendMessage, markAsRead };
