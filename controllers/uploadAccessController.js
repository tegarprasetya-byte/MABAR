const path = require('path');
const db = require('../config/db');
const h = require('../utils/asyncHandler');
const { requireAuth } = require('../middleware/authGuard');
const root = path.join(__dirname, '..', 'uploads');

const serve = (res, next, filename, privateFile) => {
  res.set('X-Content-Type-Options', 'nosniff');
  if (privateFile) res.set('Cache-Control', 'private, no-store');
  res.sendFile(filename, { root }, err => { if (err) next(err); });
};
const accessUpload = h(async (req, res, next) => {
  const file = req.params.filename;
  if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(file)) return res.sendStatus(404);
  const url = '/uploads/' + file;
  // Default deny for documents; only catalog images are public.
  if (!/^(ktm|bukti|report|profile)-/i.test(file)) {
    const [products] = await db.query('SELECT id FROM products WHERE foto = ? AND status IN (\'Aktif\',\'Dilaporkan\',\'Terjual\',\'Direservasi\') LIMIT 1', [url]);
    if (products.length) return serve(res, next, file, false);
  }
  requireAuth(req, res, (err) => {
    if (err) return next(err);
    Promise.resolve().then(async () => {
    const me = req.user.id, admin = req.user.role === 'admin';
    const [ktm] = await db.query('SELECT id FROM users WHERE ktm_path = ? AND (id = ? OR ? = 1) LIMIT 1', [url,me,admin?1:0]);
    const [pay] = await db.query('SELECT p.id FROM pembayaran p JOIN orders o ON o.id = p.transaksi_id WHERE p.bukti_bayar = ? AND (o.buyer_id = ? OR o.seller_id = ? OR ? = 1) LIMIT 1', [url,me,me,admin?1:0]);
    const [report] = await db.query('SELECT e.id FROM report_evidence e JOIN reports r ON r.id = e.report_id WHERE e.path = ? AND (r.reporter_id = ? OR ? = 1) LIMIT 1', [url,me,admin?1:0]);
    const [product]=await db.query('SELECT id FROM products WHERE foto=? AND (user_id=? OR ?=1) UNION ALL SELECT id FROM orders WHERE foto_produk=? AND (buyer_id=? OR seller_id=? OR ?=1) LIMIT 1',[url,me,admin?1:0,url,me,me,admin?1:0]);
    const [profile]=await db.query('SELECT id FROM users WHERE foto_profil=? AND (id=? OR ?=1) LIMIT 1',[url,me,admin?1:0]);
    if (!ktm.length && !pay.length && !report.length && !product.length && !profile.length) return res.sendStatus(404);
    serve(res,next,file,true);
    }).catch(next);
  });
});
module.exports = { accessUpload };
