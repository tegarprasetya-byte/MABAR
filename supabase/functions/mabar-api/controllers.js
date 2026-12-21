// PostgreSQL controller variants; original local MySQL modules remain intact.
import { Buffer } from 'node:buffer';
export const controllers = {
"controllers/authController": function(require,module,exports,process) {
const db = require('../config/db');
const h = require('../utils/asyncHandler');
const { hashPassword, verifyPassword, signToken } = require('../utils/auth');
const { removeReqFiles, removeUploadedFile } = require('../utils/helpers');

const publicUser = (u) => ({
  id: u.id,
  nama: u.nama,
  npm: u.npm,
  email: u.email,
  foto_profil: u.foto_profil || '/images/default-avatar.svg',
  role: u.role
});

// POST /api/auth/register  (multipart: nama, npm, email, password, ktm)
const register = h(async (req, res) => {
  const nama = req.body.nama.trim();
  const npm = req.body.npm.trim();
  const email = req.body.email.trim().toLowerCase();
  const password = req.body.password;
  const ktmPath = `/uploads/${req.file.filename}`;

  const [existing] = await db.query(
    'SELECT id, email, npm, role, status, ktm_path, password_hash FROM users WHERE LOWER(email) = ? OR npm = ?',
    [email, npm]
  );

  if (existing.length > 0) {
    // Pengajuan ulang: KTM sebelumnya ditolak admin, email & NPM sama -> boleh kirim ulang
    const prev = existing[0];
    const resubmit =
      existing.length === 1 && prev.status === 'rejected' &&
      prev.email.toLowerCase() === email && prev.npm === npm;

    if (resubmit && prev.role !== 'admin') {
      if (!verifyPassword(password, prev.password_hash)) { removeReqFiles(req); return res.status(403).json({success:false,message:'Gunakan kata sandi akun sebelumnya atau reset melalui OTP sebelum mengajukan ulang KTM.'}); }
      await db.query(
        "UPDATE users SET nama = ?, password_hash = ?, ktm_path = ?, status = 'pending', reject_reason = '' WHERE id = ?",
        [nama, hashPassword(password), ktmPath, prev.id]
      );
      removeUploadedFile(prev.ktm_path);
      return res.status(201).json({
        success: true,
        code: 'REGISTERED_PENDING',
        message: 'Tunggu Verifikasi Admin.'
      });
    }

    removeReqFiles(req);
    const emailTaken = existing.some((u) => u.email.toLowerCase() === email);
    return res.status(409).json(
      emailTaken
        ? { success: false, code: 'EMAIL_EXISTS', message: 'Email Sudah terdaftar' }
        : { success: false, code: 'NPM_EXISTS', message: 'NPM sudah terdaftar.' }
    );
  }

  await db.query(
    `INSERT INTO users (nama, npm, email, password_hash, role, status, ktm_path, reject_reason, created_at)
     VALUES (?, ?, ?, ?, 'user', 'pending', ?, '', ?)`,
    [nama, npm, email, hashPassword(password), ktmPath, new Date()]
  );

  res.status(201).json({
    success: true,
    code: 'REGISTERED_PENDING',
    message: 'Tunggu Verifikasi Admin.'
  });
});

// POST /api/auth/login
const login = h(async (req, res) => {
  const identifier = String(req.body.username).trim().toLowerCase();
  const [rows] = await db.query(
    'SELECT * FROM users WHERE LOWER(email) = ? OR npm = ? LIMIT 1',
    [identifier, identifier]
  );
  const user = rows[0];

  const genericFail = {
    success: false,
    code: 'INVALID_CREDENTIALS',
    message: 'Email/NPM atau kata sandi salah.'
  };

  if (!user || !verifyPassword(req.body.password, user.password_hash)) {
    return res.status(401).json(genericFail);
  }
  if (user.status === 'rejected') {
    return res.status(401).json({
      success: false,
      message: `Verifikasi KTM ditolak: ${user.reject_reason || 'data tidak sesuai'}. Daftar ulang dengan KTM yang benar.`
    });
  }
  if (user.status !== 'verified') {
    return res.status(403).json({ success: false, code: 'PENDING_VERIFICATION', message: 'KTM belum disetujui admin. Tunggu verifikasi sebelum login.' });
  }
  if (user.suspended_until && new Date(user.suspended_until) > new Date()) {
    return res.status(403).json({
      success: false,
      message: `Akun kamu ditangguhkan sementara sampai ${new Date(user.suspended_until).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}.`
    });
  }

  res.json({
    success: true,
    message: `Login berhasil! Selamat datang, ${user.nama}.`,
    token: signToken({ id: user.id, role: user.role, credentialVersion: require('../utils/auth').credentialVersion(user.password_hash) }),
    user: publicUser(user)
  });
});

// GET /api/auth/me (dipakai frontend untuk memastikan sesi masih valid)
const me = (req, res) => {
  res.json({ success: true, user: publicUser(req.user) });
};

module.exports = { register, login, me };

},
"controllers/adminController": function(require,module,exports,process) {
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
  const [mods] = await db.query("SELECT id, nama FROM products WHERE status IN ('Baru','Dilaporkan') ORDER BY created_at DESC LIMIT 10");

  const reviewQueue = [
    ...ktm.map((u) => ({
      id: `ktm-${u.id}`,
      jenis: 'Verifikasi KTM',
      ringkasan: `Pengajuan KTM baru dari ${u.nama}`,
      targetUrl: '/admin-kelola-pengguna.html'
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
      ringkasan: `Produk perlu moderasi: ${p.nama}`,
      targetUrl: '/admin-moderasi-produk.html'
    }))
  ];

  res.json({
    success: true,
    stats: {
      ktmMenunggu: await count("SELECT COUNT(*) AS n FROM users WHERE role = 'user' AND status = 'pending'"),
      produkDilaporkan: await count("SELECT COUNT(*) AS n FROM products WHERE status IN ('Baru','Dilaporkan')"),
      laporanBaru: await count("SELECT COUNT(*) AS n FROM reports WHERE decision = ''")
    },
    reviewQueue
  });
});

// Products in terminal transaction states remain available for history, but cannot be moderated.
const moderationAction = (status, action) => {
  if (status === 'Baru' && action === 'approve') return 'Aktif';
  if (['Aktif','Dilaporkan'].includes(status) && action === 'takedown') return 'Ditarik';
  if (status === 'Ditarik' && action === 'activate') return 'Aktif';
  return null;
};
async function inTransaction(fn) {
  const conn=await db.pool.getConnection();
  try { await conn.beginTransaction(); const value=await fn(conn); await conn.commit(); return value; }
  catch(error){await conn.rollback();throw error;} finally {conn.release();}
}
async function notify(conn,userId,message,link=null,kind='laporan'){
  if(!userId)return;
  await conn.query('INSERT INTO notifications (user_id,jenis,isi_pesan,link,waktu,status_baca) VALUES (?,?,?,?,?,0)',[userId,kind,String(message).slice(0,300),link,new Date()]);
}
async function auditModeration(conn,p,adminId,action,next,reportId=null){
  await conn.query('INSERT INTO product_moderation_history (product_id,product_ref,admin_id,report_id,action,previous_status,next_status) VALUES (?,?,?,?,?,?,?)',[p.id,p.id,adminId,reportId,action,p.status,next]);
}
const getModerationProducts=h(async(req,res)=>{
  const [rows]=await db.query(`SELECT p.id,p.user_id,p.nama,p.kategori,p.harga,p.kondisi,p.deskripsi,p.foto,p.status,u.nama AS penjual,u.status AS seller_verification FROM products p JOIN users u ON u.id=p.user_id ORDER BY p.created_at DESC,p.id DESC`);
  const search=String(req.query.search||'').trim().toLowerCase(),status=String(req.query.status||'Semua status');
  res.json({success:true,data:rows.filter(p=>(status==='Semua status'||p.status===status)&&[p.nama,p.penjual,p.kategori].some(v=>String(v).toLowerCase().includes(search)))});
});
const getModerationProduct=h(async(req,res)=>{
  const [rows]=await db.query('SELECT p.id,p.user_id,p.nama,p.kategori,p.harga,p.kondisi,p.deskripsi,p.foto,p.status,u.nama AS penjual,u.status AS seller_verification FROM products p JOIN users u ON u.id=p.user_id WHERE p.id=?',[req.params.id]);
  const p=rows[0];if(!p)throw new HttpError(404,'Produk tidak ditemukan.');
  const [reports]=await db.query("SELECT id,jenis,created_at,status FROM reports WHERE product_id=? AND source='Produk' AND decision='valid' ORDER BY created_at DESC",[p.id]);
  const [history]=await db.query('SELECT h.action,h.previous_status,h.next_status,h.created_at,u.nama AS admin FROM product_moderation_history h LEFT JOIN users u ON u.id=h.admin_id WHERE h.product_id=? ORDER BY h.id DESC',[p.id]);
  res.json({success:true,data:{...p,reports,history}});
});
const moderateProduct=h(async(req,res)=>{
  const {action,eligible}=req.body||{};
  const result=await inTransaction(async conn=>{
    const [rows]=await conn.query('SELECT id,user_id,nama,status FROM products WHERE id=? FOR UPDATE',[req.params.id]);
    const p=rows[0];if(!p)throw new HttpError(404,'Produk tidak ditemukan.');
    const next=moderationAction(p.status,action);
    if(!next)throw new HttpError(409,'Tindakan tidak sesuai status produk saat ini.');
    if(action==='activate'){
      if(eligible!==true)throw new HttpError(400,'Konfirmasikan bahwa produk sudah dinyatakan layak.');
      const [busy]=await conn.query("SELECT id FROM orders WHERE product_id=? AND status<>'Dibatalkan' LIMIT 1",[p.id]);
      const [barters]=await conn.query("SELECT id FROM barters WHERE (target_product_id=? OR offered_product_id=?) AND status IN ('accepted','completed') LIMIT 1",[p.id,p.id]);
      if(busy.length||barters.length)throw new HttpError(409,'Produk memiliki transaksi yang berjalan atau telah selesai.');
    }
    const [changed]=await conn.query('UPDATE products SET status=? WHERE id=? AND status=?',[next,p.id,p.status]);
    if(!changed.affectedRows)throw new HttpError(409,'Status produk sudah berubah.');
    await auditModeration(conn,p,req.user.id,action,next);
    const message=action==='approve'?'Produk Berhasil Disetujui':action==='activate'?'Produk Berhasil Diaktifkan':'Produk Berhasil Ditarik';
    await notify(conn,p.user_id,message+': '+p.nama,'/produk-saya.html','produk');
    return {id:p.id,status:next,message};
  });
  res.json({success:true,message:result.message,data:result});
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

// PATCH /api/admin/ktm/:id/verify
const verifyKtm=h(async(req,res)=>{
  const id=Number(req.params.id),{action,reason=''}=req.body||{};
  if(!Number.isInteger(id)||id<1||id>2147483647||!['approve','reject'].includes(action)||(action==='reject'&&(typeof reason!=='string'||!reason.trim()||reason.length>255)))throw new HttpError(400,'Data verifikasi tidak valid.');
  const approve=action==='approve';
  const data=await inTransaction(async conn=>{
    const [rows]=await conn.query("SELECT id,nama FROM users WHERE id=? AND role='user' AND status='pending' FOR UPDATE",[id]);
    const u=rows[0];if(!u)throw new HttpError(404,'Pengajuan KTM tidak ditemukan atau sudah diproses.');
    const status=approve?'verified':'rejected';
    const [changed]=await conn.query("UPDATE users SET status=?,reject_reason=? WHERE id=? AND status='pending'",[status,approve?'':reason.trim(),id]);
    if(!changed.affectedRows)throw new HttpError(409,'Pengajuan KTM sudah diproses.');
    await notify(conn,id,approve?'KTM kamu terverifikasi. Selamat datang di MABAR!':'Verifikasi KTM ditolak: '+reason.trim().slice(0,150)+'.',null,'verifikasi');
    return {id:String(id),nama:u.nama,status};
  });
  res.json({success:true,message:approve?'KTM terverifikasi':'KTM ditolak',data});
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

// All admin report views share the same persisted decision and target.
const REPORT_SQL=`SELECT r.id,r.jenis,r.deskripsi,r.status,r.decision,r.sanction,r.admin_note,r.created_at,r.reviewed_at,r.reviewed_by,r.source,r.product_id,r.order_id,r.reported_user_id,r.reporter_id,
  rp.nama AS pelapor,rp.npm AS pelapor_npm,tu.nama AS terlapor,tu.npm AS terlapor_npm,
  p.nama AS produk,o.nama_produk AS order_produk,o.status AS order_status,a.nama AS reviewer
  FROM reports r JOIN users rp ON rp.id=r.reporter_id
  LEFT JOIN users tu ON tu.id=r.reported_user_id LEFT JOIN products p ON p.id=r.product_id
  LEFT JOIN orders o ON o.id=r.order_id LEFT JOIN users a ON a.id=r.reviewed_by`;
function reportData(r){return {...r,jenisLaporan:r.jenis,productId:r.product_id,orderId:r.order_id,adminNote:r.admin_note||'',statusLabel:r.decision==='valid'?'Valid':r.decision==='invalid'?'Tidak Valid':'Menunggu',sumber:r.source||null,terkait:r.order_produk||r.produk||null};}
const getReports=h(async(req,res)=>{
  const [rows]=await db.query(REPORT_SQL+" ORDER BY CASE WHEN r.decision='' THEN 0 ELSE 1 END,r.created_at DESC,r.id DESC");
  res.json({success:true,data:rows.map(reportData)});
});
const getReport=h(async(req,res)=>{
  const [rows]=await db.query(REPORT_SQL+' WHERE r.id=?',[req.params.id]);
  if(!rows[0])throw new HttpError(404,'Laporan tidak ditemukan.');
  const [files]=await db.query('SELECT path FROM report_evidence WHERE report_id=? ORDER BY id',[req.params.id]);
  res.json({success:true,data:{...reportData(rows[0]),buktiList:files.map(f=>f.path)}});
});
const USER_SQL=`SELECT u.id,u.nama,u.npm,u.email,u.role,u.status,u.reject_reason,u.suspended_until,u.created_at,u.foto_profil,
 (SELECT COUNT(*) FROM reports r WHERE r.reported_user_id=u.id AND r.decision='valid') AS violations FROM users u`;
const userData=u=>({...u,violations:Number(u.violations),verification:u.role==='admin'?'Admin':u.status==='verified'?'Terverifikasi':u.status==='rejected'?'Ditolak':'Menunggu',accountStatus:u.suspended_until&&new Date(u.suspended_until)>new Date()?'Dibatasi':u.status==='verified'?'Aktif':'Belum Aktif'});
const getUsers=h(async(req,res)=>{
  const [rows]=await db.query(USER_SQL+' ORDER BY u.created_at DESC,u.id DESC');
  res.json({success:true,data:rows.map(userData)});
});
const getUser=h(async(req,res)=>{
  if(!/^\d+$/.test(String(req.params.id))||Number(req.params.id)>2147483647||Number(req.params.id)<1)throw new HttpError(400,'ID pengguna tidak valid.');
  const [rows]=await db.query(USER_SQL+' WHERE u.id=?',[Number(req.params.id)]);
  if(!rows[0])throw new HttpError(404,'Pengguna tidak ditemukan.');
  const [history]=await db.query(REPORT_SQL+" WHERE r.reported_user_id=? ORDER BY r.created_at DESC,r.id DESC",[Number(req.params.id)]);
  res.json({success:true,data:{...userData(rows[0]),history:history.map(reportData)}});
});
const SANCTIONS=['Peringatan','Tangguhkan Akun Sementara','Tidak Ada Sanksi'];
const submitReportDecision=h(async(req,res)=>{
  const {decision,adminNote}=req.body||{};
  if(!['valid','invalid'].includes(decision)||typeof adminNote!=='string'||!adminNote.trim()||adminNote.length>2000)throw new HttpError(400,'Pilih keputusan dan isi catatan admin (1–2000 karakter).');
  const valid=decision==='valid',sanction=valid?req.body.sanction:'Tidak Ada Sanksi';
  if(!SANCTIONS.includes(sanction))throw new HttpError(400,'Pilih sanksi yang tersedia. Penarikan produk dilakukan melalui Moderasi Produk.');
  const result=await inTransaction(async conn=>{
    const [rows]=await conn.query('SELECT * FROM reports WHERE id=? FOR UPDATE',[req.params.id]);
    const r=rows[0];if(!r)throw new HttpError(404,'Laporan tidak ditemukan.');
    if(r.decision)throw new HttpError(409,'Laporan sudah diputuskan.');
    if(valid&&(!r.reported_user_id||!['Produk','Transaksi'].includes(r.source)))throw new HttpError(409,'Identitas terlapor atau sumber laporan belum tercatat secara lengkap.');
    if(valid&&sanction==='Tangguhkan Akun Sementara'){
      const [users]=await conn.query("SELECT id,suspended_until FROM users WHERE id=? AND role='user' FOR UPDATE",[r.reported_user_id]);
      if(!users[0])throw new HttpError(409,'Akun terlapor tidak tersedia untuk sanksi ini.');
      const until=new Date(Math.max(Date.now()+7*86400000,new Date(users[0].suspended_until||0).getTime()));
      await conn.query('UPDATE users SET suspended_until=? WHERE id=?',[until,r.reported_user_id]);
    }
    const [changed]=await conn.query("UPDATE reports SET decision=?,sanction=?,admin_note=?,status=?,reviewed_at=?,reviewed_by=? WHERE id=? AND decision=''",
      [decision,sanction,adminNote.trim(),valid?'Laporan Valid':'Laporan Tidak Valid',new Date(),req.user.id,r.id]);
    if(!changed.affectedRows)throw new HttpError(409,'Laporan sudah diputuskan.');
    if(valid&&r.source==='Produk'&&r.product_id){
      const [products]=await conn.query('SELECT id,status FROM products WHERE id=? FOR UPDATE',[r.product_id]);
      const p=products[0];
      if(p&&p.status==='Aktif'){
        const [updated]=await conn.query("UPDATE products SET status='Dilaporkan' WHERE id=? AND status='Aktif'",[p.id]);
        if(!updated.affectedRows)throw new HttpError(409,'Status produk berubah.');
        await auditModeration(conn,p,req.user.id,'valid_report','Dilaporkan',r.id);
      }
    }
    await notify(conn,r.reporter_id,'Laporanmu telah ditinjau admin: '+(valid?'valid':'tidak valid')+'.');
    if(r.reported_user_id&&r.reported_user_id!==r.reporter_id)await notify(conn,r.reported_user_id,valid?'Laporan terhadapmu dinyatakan valid. Sanksi: '+sanction+'.':'Laporan terhadapmu dinyatakan tidak valid. Tidak ada sanksi.');
    return {id:r.id,decision,sanction,adminNote:adminNote.trim()};
  });
  res.json({success:true,message:'Laporan Berhasil Disimpan',data:result});
});
module.exports = {
  getDashboard,
  getModerationProducts,
  moderateProduct,
  getKtmList,
  verifyKtm,
  getPlatformFee,
  updatePlatformFee,
  getReports, getReport, getUsers, getUser, getModerationProduct,
  submitReportDecision
};

},
"controllers/chatController": function(require,module,exports,process) {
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
    "INSERT INTO conversations (id, user_a, user_b, last_message, last_at, created_at) VALUES (?, ?, ?, '', ?, ?) ON CONFLICT (user_a, user_b) DO NOTHING",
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

},
"controllers/notificationController": function(require,module,exports,process) {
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
  res.json({ success: true, unread: Number(n), data: rows.map(toApi) });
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

},
"controllers/barterController": function(require,module,exports,process) {
const { validFutureWib } = require('../utils/codTime');
const db = require('../config/db');
const h = require('../utils/asyncHandler');
const HttpError = require('../utils/httpError');
const { newId, rupiah, initialsOf, colorFor } = require('../utils/helpers');
const { kirimNotifikasi } = require('../utils/notify');

const BASE_SQL = `
  SELECT b.*,
         tp.nama AS t_nama, tp.harga AS t_harga, tp.kondisi AS t_kondisi, tp.foto AS t_foto,
         op.nama AS o_nama, op.harga AS o_harga, op.kondisi AS o_kondisi, op.foto AS o_foto,
         pu.nama AS proposer_nama,
         ou.nama AS owner_nama,
         c.id AS cod_id, c.lokasi AS cod_lokasi, c.waktu_pertemuan, c.catatan AS cod_catatan,
         c.penjual_setuju, c.status_cod
  FROM barters b
  JOIN products tp ON tp.id = b.target_product_id
  JOIN products op ON op.id = b.offered_product_id
  JOIN users pu ON pu.id = b.proposer_id
  JOIN users ou ON ou.id = b.owner_id
  LEFT JOIN informasi_cod c ON c.barter_id = b.id`;

// Bentuk data disesuaikan dengan sudut pandang user yang sedang login
const toApi = (b, me) => {
  const isOwner = b.owner_id === me;
  const otherName = isOwner ? b.proposer_nama : b.owner_nama;

  return {
    id: b.id,
    direction: isOwner ? 'masuk' : 'terkirim',
    penawar: otherName,
    penawarId: isOwner ? b.proposer_id : b.owner_id,
    initials: initialsOf(otherName),
    avatarBg: colorFor(otherName),
    targetProductId: b.target_product_id,
    barangDiincar: {
      nama: b.t_nama,
      hargaText: rupiah(b.t_harga),
      kondisi: b.t_kondisi,
      foto: b.t_foto
    },
    barangTawaran: {
      nama: b.o_nama,
      hargaText: rupiah(b.o_harga),
      kondisi: b.o_kondisi,
      tambahanUang: b.tambahan_uang > 0 ? `+${Number(b.tambahan_uang).toLocaleString('id-ID')} Tambahan uang` : '',
      foto: b.o_foto
    },
    pesan: b.pesan || '-',
    status: b.status,
    myConfirmed: Boolean(isOwner ? b.owner_confirmed : b.proposer_confirmed),
    cod: b.cod_id
      ? {
          lokasi: b.cod_lokasi,
          tanggalJam: b.waktu_pertemuan,
          catatan: b.cod_catatan || '',
          penjualSetuju: Boolean(b.penjual_setuju),
          statusCod: b.status_cod
        }
      : null
  };
};

// GET /api/barters  (tawaran masuk & terkirim milik user yang login)
const getAllBarters = h(async (req, res) => {
  const me = req.user.id;
  const [rows] = await db.query(
    `${BASE_SQL} WHERE b.proposer_id = ? OR b.owner_id = ? ORDER BY b.created_at DESC, b.id DESC`,
    [me, me]
  );
  res.json({ success: true, data: rows.map((b) => toApi(b, me)) });
});

// POST /api/barters
const createBarterOffer = h(async (req, res) => {
  const me = req.user.id;
  const { targetProductId, offeredProductId, tambahanUang, pesan } = req.body;

  const [targets] = await db.query('SELECT id, user_id, status FROM products WHERE id = ?', [targetProductId]);
  const [offers] = await db.query('SELECT id, user_id, status FROM products WHERE id = ?', [offeredProductId]);
  const target = targets[0];
  const offered = offers[0];

  if (!target) throw new HttpError(404, 'Produk yang ingin dibarter tidak ditemukan.');
  if (target.status !== 'Aktif') throw new HttpError(409, 'Produk yang diincar sudah tidak tersedia.');
  if (target.user_id === me) throw new HttpError(400, 'Kamu tidak bisa barter dengan produkmu sendiri.');
  if (!offered || offered.user_id !== me) throw new HttpError(400, 'Produk yang ditawarkan harus milikmu sendiri.');
  if (offered.status !== 'Aktif') throw new HttpError(409, 'Produk yang kamu tawarkan harus berstatus Aktif.');

  const [dup] = await db.query(
    "SELECT id FROM barters WHERE proposer_id = ? AND target_product_id = ? AND offered_product_id = ? AND status = 'pending' LIMIT 1",
    [me, target.id, offered.id]
  );
  if (dup[0]) throw new HttpError(409, 'Tawaran yang sama masih menunggu jawaban pemilik.');

  const cash = Number(tambahanUang || 0);
  const id = newId('barter');

  await db.query(
    `INSERT INTO barters (id, proposer_id, owner_id, target_product_id, offered_product_id, tambahan_uang, pesan, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
    [id, me, target.user_id, target.id, offered.id, cash, pesan ? String(pesan).trim().slice(0, 1000) : '', new Date()]
  );

  const [rows] = await db.query(`${BASE_SQL} WHERE b.id = ?`, [id]);
  await kirimNotifikasi(
    target.user_id, 'barter',
    `${req.user.nama} mengajukan barter untuk "${rows[0].t_nama}" milikmu.`,
    '/daftar-barter.html'
  );
  res.status(201).json({
    success: true,
    message: 'Tawaran barter berhasil dikirim ke pemilik produk!',
    data: toApi(rows[0], me)
  });
});

// PATCH /api/barters/:id/respond  (hanya pemilik barang yang diincar)
const respondBarterOffer = h(async (req, res) => {
  const me = req.user.id;
  const { action } = req.body;

  const [rows] = await db.query(`${BASE_SQL} WHERE b.id = ?`, [req.params.id]);
  const barter = rows[0];
  if (!barter || barter.owner_id !== me) {
    throw new HttpError(404, 'Tawaran barter tidak ditemukan.');
  }
  if (barter.status !== 'pending') {
    throw new HttpError(409, 'Tawaran ini sudah ditanggapi.');
  }

  const status = action === 'accept' ? 'accepted' : 'rejected';
  const conn = await db.pool.getConnection();
  try {
    await conn.beginTransaction();
    if (status === 'accepted') {
      const ids = [barter.target_product_id, barter.offered_product_id].sort();
      const [products] = await conn.query('SELECT id, status FROM products WHERE id IN (?) ORDER BY id FOR UPDATE', [ids]);
      if (products.length !== 2 || products.some(p => p.status !== 'Aktif')) throw new HttpError(409, 'Salah satu produk tidak tersedia.');
      const [orders] = await conn.query("SELECT id FROM orders WHERE product_id IN (?) AND status NOT IN ('Selesai','Dibatalkan') LIMIT 1", [ids]);
      if (orders.length) throw new HttpError(409, 'Produk sedang dalam transaksi.');
      await conn.query("UPDATE products SET status = 'Direservasi' WHERE id IN (?)", [ids]);
    }
    const [changed] = await conn.query("UPDATE barters SET status = ? WHERE id = ? AND status = 'pending'", [status, barter.id]);
    if (!changed.affectedRows) throw new HttpError(409, 'Tawaran sudah ditanggapi.');
    await conn.commit();
  } catch (err) { await conn.rollback(); throw err; } finally { conn.release(); }
  await kirimNotifikasi(
    barter.proposer_id, 'barter',
    `${req.user.nama} ${status === 'accepted' ? 'menerima' : 'menolak'} tawaran barter untuk "${barter.t_nama}".`,
    '/daftar-barter.html'
  );

  res.json({
    success: true,
    message: action === 'accept' ? 'Barter diterima. Silakan atur jadwal COD.' : 'Barter Ditolak!',
    data: toApi({ ...barter, status }, me)
  });
});

// PUT /api/barters/:id/cod  { lokasi, tanggalJam, catatan?, penjualSetuju? }
// InformasiCOD untuk barter: hanya setelah tawaran diterima, oleh pengaju atau pemilik barang
const saveBarterCod = h(async (req, res) => {
  const me = req.user.id;
  const [rows] = await db.query(`${BASE_SQL} WHERE b.id = ?`, [req.params.id]);
  const barter = rows[0];
  if (!barter || (barter.owner_id !== me && barter.proposer_id !== me)) {
    throw new HttpError(404, 'Tawaran barter tidak ditemukan.');
  }
  if (barter.status !== 'accepted') {
    throw new HttpError(409, 'Jadwal COD baru bisa diatur setelah tawaran barter diterima.');
  }

  const { lokasi, tanggalJam, catatan, penjualSetuju } = req.body;
  if (typeof lokasi !== 'string' || !lokasi.trim() || lokasi.length > 150 || !validFutureWib(tanggalJam)) {
    throw new HttpError(400, 'Isi lokasi dan jadwal pertemuan yang valid di masa depan (WIB).');
  }
  const agreed = penjualSetuju === true || penjualSetuju === 'true';
  if (barter.penjual_setuju) throw new HttpError(409, 'Jadwal sudah disetujui.');
  if (agreed && (me !== barter.owner_id || !barter.cod_id || lokasi.trim() !== barter.cod_lokasi || tanggalJam.trim() !== barter.waktu_pertemuan)) throw new HttpError(403, 'Pemilik hanya boleh menyetujui jadwal yang diajukan.');
  if (!agreed && me !== barter.proposer_id) throw new HttpError(403, 'Jadwal diajukan oleh pengaju barter.');
  const values = [
    String(lokasi).trim().slice(0, 150), String(tanggalJam).trim().slice(0, 80),
    catatan ? String(catatan).trim() : '', agreed ? 1 : 0, agreed ? 'Disetujui' : 'Menunggu Persetujuan'
  ];

  if (barter.cod_id) {
    await db.query(
      'UPDATE informasi_cod SET lokasi = ?, waktu_pertemuan = ?, catatan = ?, penjual_setuju = ?, status_cod = ? WHERE id = ?',
      [...values, barter.cod_id]
    );
  } else {
    await db.query(
      `INSERT INTO informasi_cod (id, barter_id, transaksi_id, lokasi, waktu_pertemuan, catatan, penjual_setuju, status_cod)
       VALUES (?, ?, NULL, ?, ?, ?, ?, ?)`,
      [newId('cod'), barter.id, ...values]
    );
  }

  const other = barter.owner_id === me ? barter.proposer_id : barter.owner_id;
  await kirimNotifikasi(
    other, 'cod',
    `${req.user.nama} ${agreed ? 'menyetujui' : 'mengirim'} jadwal COD barter "${barter.t_nama}".`,
    '/daftar-barter.html'
  );

  const [after] = await db.query(`${BASE_SQL} WHERE b.id = ?`, [barter.id]);
  res.json({ success: true, message: 'Jadwal COD barter tersimpan.', data: toApi(after[0], me) });
});

const completeBarter = h(async (req,res) => {
  const me = req.user.id;
  const conn = await db.pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT b.*, c.status_cod FROM barters b LEFT JOIN informasi_cod c ON c.barter_id = b.id WHERE b.id = ? FOR UPDATE OF b', [req.params.id]);
    const b = rows[0];
    if (!b || ![b.owner_id,b.proposer_id].includes(me)) throw new HttpError(404,'Barter tidak ditemukan.');
    if (b.status !== 'accepted' || b.status_cod !== 'Disetujui') throw new HttpError(409,'Jadwal COD belum disetujui atau barter sudah selesai.');
    const owner = b.owner_id === me;
    const done = owner ? Boolean(b.proposer_confirmed) : Boolean(b.owner_confirmed);
    await conn.query(owner ? 'UPDATE barters SET owner_confirmed = 1 WHERE id = ?' : 'UPDATE barters SET proposer_confirmed = 1 WHERE id = ?', [b.id]);
    if (done) {
      await conn.query("UPDATE barters SET status = 'completed' WHERE id = ?", [b.id]);
      await conn.query("UPDATE products SET status = 'Terjual' WHERE id IN (?) AND status = 'Direservasi'", [[b.target_product_id,b.offered_product_id]]);
    }
    await conn.commit();
    res.json({success:true,message: done ? 'Barter selesai.' : 'Konfirmasi tersimpan. Menunggu pihak lain.'});
  } catch (err) { await conn.rollback(); throw err; } finally { conn.release(); }
});
module.exports = { getAllBarters, createBarterOffer, respondBarterOffer, saveBarterCod, completeBarter };

},
"controllers/passwordResetController": function(require,module,exports,process) {
const crypto = require('crypto');
const db = require('../config/db');
const h = require('../utils/asyncHandler');
const { hashPassword, credentialVersion } = require('../utils/auth');
const { sendResetCode } = require('../utils/resetMailer');

const generic = 'Jika email terdaftar, kode OTP akan dikirim. Periksa kotak masuk dan spam.';
const invalid = 'Kode OTP salah, kedaluwarsa, atau sudah digunakan. Minta kode baru.';
const normalize = email => email.trim().toLowerCase();
const digest = (user, code) => crypto.createHmac('sha256', credentialVersion(user.password_hash))
  .update(JSON.stringify([user.id, normalize(user.email), code])).digest('hex');

async function transaction(fn) {
  const conn = await db.pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally { conn.release(); }
}

async function lockedUser(conn, email) {
  const [rows] = await conn.query(
    "SELECT id, email, password_hash FROM users WHERE email = ? AND role = 'user' FOR UPDATE", [email]);
  return rows[0];
}

const requestCode = h(async (req, res) => {
  if (!process.env.BREVO_API_KEY || !process.env.RESET_SENDER_EMAIL) {
    return res.status(503).json({ success: false, message: 'Layanan email belum tersedia. Hubungi admin.' });
  }
  const email = normalize(req.body.username);
  const delivery = await transaction(async conn => {
    const user = await lockedUser(conn, email);
    if (!user) return null;
    const [rows] = await conn.query('SELECT EXTRACT(EPOCH FROM (NOW() - created_at)) AS age FROM password_reset_codes WHERE user_id = ?', [user.id]);
    if (rows[0] && Number(rows[0].age) < 60) return null;
    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    await conn.query(
      'INSERT INTO password_reset_codes (user_id, code_hash, expires_at, attempts, created_at) VALUES (?, ?, (NOW() + INTERVAL \'10 minutes\'), 0, NOW()) ON CONFLICT (user_id) DO UPDATE SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at, attempts = 0, created_at = NOW()',
      [user.id, digest(user, code)]);
    return { email: user.email, code };
  });
  if (delivery) {
    try { await sendResetCode(delivery.email, delivery.code); }
    catch (_) { console.error('MABAR: password reset email delivery failed'); }
  }
  res.json({ success: true, message: generic });
});

const resetPassword = h(async (req, res) => {
  const email = normalize(req.body.username);
  const result = await transaction(async conn => {
    const user = await lockedUser(conn, email);
    if (!user) return false;
    const [rows] = await conn.query('SELECT code_hash, attempts, expires_at > NOW() AS valid FROM password_reset_codes WHERE user_id = ? FOR UPDATE', [user.id]);
    const entry = rows[0];
    if (!entry || !Number(entry.valid) || Number(entry.attempts) >= 5) return false;
    const expected = Buffer.from(entry.code_hash, 'hex');
    const actual = Buffer.from(digest(user, req.body.verify), 'hex');
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      await conn.query('UPDATE password_reset_codes SET attempts = attempts + 1 WHERE user_id = ?', [user.id]);
      return false;
    }
    await conn.query('UPDATE users SET password_hash = ? WHERE id = ?', [hashPassword(req.body.newPassword), user.id]);
    await conn.query('DELETE FROM password_reset_codes WHERE user_id = ?', [user.id]);
    return true;
  });
  if (!result) return res.status(400).json({ success: false, message: invalid });
  res.json({ success: true, message: 'Kata sandi berhasil diperbarui. Silakan login kembali.' });
});
module.exports = { requestCode, resetPassword };

},
"controllers/productController": function(require,module,exports,process) {
const db = require('../config/db');
const h = require('../utils/asyncHandler');
const HttpError = require('../utils/httpError');
const { checkoutAmounts } = require('../utils/checkoutAmounts');
const { newId, makeThumb, removeUploadedFile, removeReqFiles } = require('../utils/helpers');

const BASE_SQL = `
  SELECT p.id, p.user_id, p.nama, p.kategori, p.harga, p.kondisi, p.deskripsi, p.foto, p.status,
         u.nama AS penjual
  FROM products p
  JOIN users u ON u.id = p.user_id`;

const toApi = (r, me) => ({
  id: r.id,
  sellerId: r.user_id,
  nama: r.nama,
  kategori: r.kategori,
  harga: r.harga,
  kondisi: r.kondisi,
  deskripsi: r.deskripsi || '',
  foto: r.foto,
  penjual: r.penjual,
  isMine: r.user_id === me,
  status: r.status
});

async function findProduct(id) {
  const [rows] = await db.query(`${BASE_SQL} WHERE p.id = ?`, [id]);
  return rows[0] || null;
}

// GET /api/products  (filter: q, kategori, kondisi, minHarga, maxHarga, mine, status)
const getAllProducts = h(async (req, res) => {
  const me = req.user.id;
  const { q, kategori, kondisi, minHarga, maxHarga, mine, status } = req.query;
  const where = [];
  const params = [];

  if (mine === 'true') {
    where.push('p.user_id = ?');
    params.push(me);
  } else {
    // Katalog publik hanya menampilkan produk yang tidak ditarik / sedang dimoderasi
    where.push("p.status IN ('Aktif', 'Dilaporkan', 'Terjual')");
  }

  if (status && status !== 'Semua') {
    where.push('LOWER(p.status) = ?');
    params.push(String(status).toLowerCase());
  }
  if (q) {
    const kw = `%${String(q).toLowerCase()}%`;
    where.push('(LOWER(p.nama) LIKE ? OR LOWER(p.kategori) LIKE ? OR LOWER(u.nama) LIKE ?)');
    params.push(kw, kw, kw);
  }
  if (kategori) {
    const list = String(kategori).split(',').map((c) => c.trim().toLowerCase()).filter(Boolean);
    if (list.length) {
      where.push('LOWER(p.kategori) IN (?)');
      params.push(list);
    }
  }
  if (kondisi) {
    const list = String(kondisi).split(',').map((c) => c.trim().toLowerCase()).filter(Boolean);
    if (list.length) {
      where.push('LOWER(p.kondisi) IN (?)');
      params.push(list);
    }
  }
  if (minHarga !== undefined && minHarga !== '' && Number.isFinite(Number(minHarga))) {
    where.push('p.harga >= ?');
    params.push(Number(minHarga));
  }
  if (maxHarga !== undefined && maxHarga !== '' && Number.isFinite(Number(maxHarga))) {
    where.push('p.harga <= ?');
    params.push(Number(maxHarga));
  }

  const [rows] = await db.query(
    `${BASE_SQL} WHERE ${where.join(' AND ')} ORDER BY p.created_at DESC, p.id DESC`,
    params
  );
  res.json({ success: true, data: rows.map((r) => toApi(r, me)) });
});

// GET /api/products/:id
const getProductById = h(async (req, res) => {
  const row = await findProduct(req.params.id);
  const hidden = row && ['Ditarik', 'Baru', 'Direservasi'].includes(row.status);
  const allowed = row && (row.user_id === req.user.id || req.user.role === 'admin');

  if (!row || (hidden && !allowed)) {
    throw new HttpError(404, 'Produk tidak ditemukan.');
  }
  res.json({ success: true, data: { ...toApi(row, req.user.id), checkout: checkoutAmounts(row.harga) } });
});

// POST /api/products
const createProduct = h(async (req, res) => {
  const { nama, kategori, harga, kondisi, deskripsi } = req.body;
  const id = newId('prod');

  await db.query(
    `INSERT INTO products (id, user_id, nama, kategori, harga, kondisi, deskripsi, foto, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Baru', ?)`,
    [
      id, req.user.id, nama.trim(), kategori.trim(), Math.round(Number(harga)), kondisi,
      deskripsi ? deskripsi.trim() : '',
      req.file ? `/uploads/${req.file.filename}` : makeThumb('#CBE0DC', '📦'),
      new Date()
    ]
  );

  res.status(201).json({
    success: true,
    message: 'Produk berhasil ditambahkan!',
    data: toApi(await findProduct(id), req.user.id)
  });
});

// PUT /api/products/:id  (hanya pemilik)
const updateProduct = h(async (req, res) => {
  const row = await findProduct(req.params.id);
  if (!row) {
    removeReqFiles(req);
    throw new HttpError(404, 'Produk tidak ditemukan.');
  }
  if (row.user_id !== req.user.id) {
    removeReqFiles(req);
    throw new HttpError(403, 'Kamu hanya bisa mengubah produk milikmu sendiri.');
  }

  if (!['Aktif','Baru'].includes(row.status)) { removeReqFiles(req); throw new HttpError(409, 'Hanya produk baru atau aktif yang bisa diubah.'); }
  const { nama, kategori, harga, kondisi, deskripsi } = req.body;
  const newFoto = req.file ? `/uploads/${req.file.filename}` : row.foto;

  await db.query(
    'UPDATE products SET nama = ?, kategori = ?, harga = ?, kondisi = ?, deskripsi = ?, foto = ? WHERE id = ?',
    [
      nama.trim(), kategori.trim(), Math.round(Number(harga)), kondisi,
      deskripsi !== undefined ? deskripsi.trim() : row.deskripsi,
      newFoto, row.id
    ]
  );
  if (req.file) removeUploadedFile(row.foto);

  res.json({
    success: true,
    message: 'Perubahan produk berhasil disimpan!',
    data: toApi(await findProduct(row.id), req.user.id)
  });
});

// PATCH /api/products/:id/status  (Aktif <-> Terjual, hanya pemilik)
const toggleProductStatus = h(async (req, res) => {
  const row = await findProduct(req.params.id);
  if (!row) throw new HttpError(404, 'Produk tidak ditemukan.');
  if (row.user_id !== req.user.id) throw new HttpError(403, 'Kamu hanya bisa mengubah produk milikmu sendiri.');
  if (!['Aktif', 'Terjual'].includes(row.status)) {
    throw new HttpError(409, `Produk berstatus ${row.status} dan sedang ditangani admin.`);
  }

  if (row.status === 'Terjual') { const [sold] = await db.query("SELECT id FROM orders WHERE product_id = ? AND status = 'Selesai' LIMIT 1", [row.id]); const [swapped] = await db.query("SELECT id FROM barters WHERE (target_product_id = ? OR offered_product_id = ?) AND status IN ('accepted','completed') LIMIT 1", [row.id,row.id]); if (sold.length || swapped.length) throw new HttpError(409, 'Produk telah diserahkan atau sedang dibarter.'); }
  const [busy] = await db.query("SELECT id FROM orders WHERE product_id = ? AND status NOT IN ('Selesai','Dibatalkan') LIMIT 1", [row.id]);
  if (busy.length) throw new HttpError(409, 'Produk sedang dalam transaksi.');
  const next = row.status === 'Aktif' ? 'Terjual' : 'Aktif';
  await db.query('UPDATE products SET status = ? WHERE id = ?', [next, row.id]);

  res.json({
    success: true,
    message: `Status produk diubah menjadi ${next}.`,
    data: toApi(await findProduct(row.id), req.user.id)
  });
});

// DELETE /api/products/:id  (hanya pemilik)
const deleteProduct = h(async (req, res) => {
  const row = await findProduct(req.params.id);
  if (!row) throw new HttpError(404, 'Produk tidak ditemukan.');
  if (row.user_id !== req.user.id) throw new HttpError(403, 'Kamu hanya bisa menghapus produk milikmu sendiri.');

  const [related] = await db.query('SELECT id FROM orders WHERE product_id = ? UNION ALL SELECT id FROM barters WHERE target_product_id = ? OR offered_product_id = ? UNION ALL SELECT id FROM reports WHERE product_id = ? LIMIT 1', [row.id, row.id, row.id, row.id]);
  if (related.length || !['Aktif','Baru','Terjual'].includes(row.status)) throw new HttpError(409, 'Produk memiliki riwayat transaksi, barter, atau laporan dan tidak boleh dihapus.');
  await db.query('DELETE FROM products WHERE id = ? AND user_id = ?', [row.id, req.user.id]);
  removeUploadedFile(row.foto);

  res.json({ success: true, message: 'Produk berhasil dihapus.' });
});

module.exports = {
  getAllProducts,
  getProductById,
  createProduct,
  updateProduct,
  toggleProductStatus,
  deleteProduct
};

},
"controllers/profileController": function(require,module,exports,process) {
const db = require('../config/db');
const h = require('../utils/asyncHandler');
const HttpError = require('../utils/httpError');
const { storedAmounts } = require('../utils/checkoutAmounts');
const storage = require('../config/storage');

const dateLong = (d) =>
  new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

const userPayload = (u) => ({
  id: u.id,
  nama: u.nama,
  email: u.email,
  npm: u.npm,
  role: u.role,
  foto_profil: u.foto_profil || '/images/default-avatar.svg',
  avatar: u.foto_profil || '/images/default-avatar.svg'
});

// GET /api/profile?status=Semua|Berjalan|Selesai
const getProfileAndTransactions = h(async (req, res) => {
  const { status } = req.query;

  await db.query("UPDATE orders SET status = 'Dibatalkan' WHERE (buyer_id = ? OR seller_id = ?) AND status IN ('Menunggu Jadwal COD','Menunggu Pembayaran') AND batas_waktu <= NOW() AND EXISTS (SELECT 1 FROM pembayaran p WHERE p.transaksi_id = orders.id AND p.status = 'Menunggu' AND p.bukti_bayar IS NULL)", [req.user.id, req.user.id]);
  const [orders] = await db.query(
    `SELECT o.id, o.buyer_id, o.seller_id, p.status AS pembayaran_status, p.is_simulation, o.nama_produk, o.foto_produk, o.harga, o.jumlah, o.total_harga, p.platform_fee, c.waktu_pertemuan AS tanggal_jam_cod, o.status, o.created_at, s.nama AS penjual
     FROM orders o JOIN users s ON s.id = o.seller_id
     LEFT JOIN pembayaran p ON p.transaksi_id = o.id
     LEFT JOIN informasi_cod c ON c.transaksi_id = o.id
     WHERE (o.buyer_id = ? OR o.seller_id = ?) ORDER BY o.created_at DESC, o.id DESC`,
    [req.user.id, req.user.id]
  );

  let transactions = orders.map((o) => {
    const dateMatch = String(o.tanggal_jam_cod || '').match(/^(.*?\d{4})/);
    return {
      id: o.id,
      isBuyer: o.buyer_id === req.user.id,
      orderStatus: o.status,
      paymentStatus: o.pembayaran_status,
      paymentMode: o.is_simulation ? 'simulation' : 'real',
      namaProduk: o.nama_produk,
      penjual: o.penjual,
      tanggalCod: dateMatch ? dateMatch[1].trim() : o.tanggal_jam_cod || 'Jadwal COD belum diatur',
      harga: o.harga,
      subtotalHarga: storedAmounts(o).subtotal,
      biayaAdmin: storedAmounts(o).adminFee,
      totalHarga: storedAmounts(o).total,
      penjualTerima: storedAmounts(o).sellerReceives,
      biayaPenjualLama: storedAmounts(o).legacySellerFee,
      tanggalBeli: `Dibeli ${dateLong(o.created_at)}`,
      status: o.status === 'Selesai' ? 'Selesai' : o.status === 'Dibatalkan' ? 'Dibatalkan' : 'Berjalan',
      foto: o.foto_produk
    };
  });

  if (status && status !== 'Semua') {
    transactions = transactions.filter((t) => t.status.toLowerCase() === String(status).toLowerCase());
  }

  res.json({ success: true, user: userPayload(req.user), transactions });
});

// PUT /api/profile
const updateProfile = h(async (req, res) => {
  const nama = req.body.nama.trim();
  const npm = req.body.npm.trim();
  const email = req.body.email.trim().toLowerCase();
  if (npm !== req.user.npm || email !== req.user.email.toLowerCase()) throw new HttpError(403, 'Perubahan NPM atau email memerlukan verifikasi identitas melalui admin.');

  const [clash] = await db.query(
    'SELECT id, email, npm FROM users WHERE (LOWER(email) = ? OR npm = ?) AND id <> ?',
    [email, npm, req.user.id]
  );
  if (clash[0]) {
    throw new HttpError(409, clash[0].email.toLowerCase() === email ? 'Email sudah dipakai akun lain.' : 'NPM sudah dipakai akun lain.');
  }

  const reset = req.body.resetFoto === 'true' || req.body.resetFoto === true;
  if (req.file && reset) throw new HttpError(400, 'Pilih ganti foto atau gunakan foto default.');
  const [previous] = await db.query('SELECT foto_profil FROM users WHERE id = ? FOR UPDATE', [req.user.id]);
  if (!previous[0]) throw new HttpError(404, 'Akun tidak ditemukan.');
  const oldPhoto = previous[0].foto_profil || '/images/default-avatar.svg';
  const foto_profil = req.file ? '/uploads/' + req.file.filename : reset ? '/images/default-avatar.svg' : oldPhoto;
  await db.query('UPDATE users SET nama = ?, foto_profil = ? WHERE id = ?', [nama, foto_profil, req.user.id]);
  if (oldPhoto !== foto_profil) storage.markReplacedProfile(oldPhoto);

  res.json({
    success: true,
    message: 'Profil berhasil diperbarui!',
    user: userPayload({ ...req.user, nama, npm, email, foto_profil })
  });
});

module.exports = { getProfileAndTransactions, updateProfile };

},
"controllers/reportController": function(require,module,exports,process) {
const db = require('../config/db');
const h = require('../utils/asyncHandler');
const HttpError = require('../utils/httpError');
const { newId, removeReqFiles } = require('../utils/helpers');
const { kirimNotifikasi } = require('../utils/notify');

// POST /api/reports  (multipart: jenisLaporan, deskripsi, productId?, bukti[])
const createReport = h(async (req, res) => {
  const me = req.user.id;
  const { jenisLaporan, deskripsi, productId, orderId } = req.body;

  if (!productId && !orderId) { removeReqFiles(req); throw new HttpError(400, 'Pilih produk atau transaksi yang dilaporkan.'); }
  let product = null;
  if (productId) {
    const [rows] = await db.query('SELECT id, user_id, status FROM products WHERE id = ?', [productId]);
    product = rows[0];
    if (!product) {
      removeReqFiles(req);
      throw new HttpError(404, 'Produk yang dilaporkan tidak ditemukan.');
    }
    if (product.user_id === me && !orderId) {
      removeReqFiles(req);
      throw new HttpError(400, 'Kamu tidak bisa melaporkan produkmu sendiri.');
    }
    const [dup] = await db.query(
      "SELECT id FROM reports WHERE reporter_id = ? AND product_id = ? AND order_id IS NULL AND decision = '' LIMIT 1",
      [me, product.id]
    );
    if (dup[0] && !orderId) {
      removeReqFiles(req);
      throw new HttpError(409, 'Laporanmu untuk produk ini masih menunggu tinjauan admin.');
    }
  }

  // Laporan.id_transaksi: laporan yang terkait suatu pesanan (hanya pembeli / penjual pesanan itu)
  let order = null;
  if (orderId) {
    const [orows] = await db.query('SELECT id, buyer_id, seller_id, product_id FROM orders WHERE id = ?', [orderId]);
    order = orows[0];
    if (!order || (order.buyer_id !== me && order.seller_id !== me)) {
      removeReqFiles(req);
      throw new HttpError(404, 'Pesanan yang dilaporkan tidak ditemukan.');
    }
  }

  if(order){const [dup]=await db.query("SELECT id FROM reports WHERE reporter_id=? AND order_id=? AND decision='' LIMIT 1",[me,order.id]);if(dup.length){removeReqFiles(req);throw new HttpError(409,'Laporan transaksi masih menunggu tinjauan.');}}
  // Pihak terlapor: pemilik produk, atau lawan transaksi bila hanya pesanan yang dilaporkan
  const otherParty = order ? (order.buyer_id === me ? order.seller_id : order.buyer_id) : null;
  if (order && product && order.product_id !== product.id) { removeReqFiles(req); throw new HttpError(400, 'Produk tidak sesuai dengan transaksi.'); }
  const reportedUserId = order ? otherParty : product.user_id;
  const reportedProductId = product ? product.id : order && order.product_id ? order.product_id : null;

  const id = newId('rep');
  await db.query(
    `INSERT INTO reports (id, reporter_id, reported_user_id, product_id, order_id, source, jenis, deskripsi, status, decision, sanction, admin_note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Menunggu Tinjauan Admin', '', 'Tidak Ada Sanksi', '', ?)`,
    [id, me, reportedUserId, reportedProductId, order ? order.id : null, order ? 'Transaksi' : 'Produk', jenisLaporan.trim(), deskripsi.trim(), new Date()]
  );

  const files = (req.files || []).map((f) => `/uploads/${f.filename}`);
  for (const path of files) {
    await db.query('INSERT INTO report_evidence (report_id, path) VALUES (?, ?)', [id, path]);
  }

  // Pending reports do not change product status.

  const [admins] = await db.query("SELECT id FROM users WHERE role = 'admin' AND status = 'verified'");
  for (const a of admins) {
    await kirimNotifikasi(a.id, 'laporan', `Laporan baru dari ${req.user.nama}: ${jenisLaporan.trim().slice(0, 80)}.`, '/admin-beranda.html');
  }

  res.status(201).json({
    success: true,
    message: 'Laporan Terkirim',
    data: {
      id,
      pelapor: req.user.nama,
      jenisLaporan: jenisLaporan.trim(),
      deskripsi: deskripsi.trim(),
      bukti: files,
      status: 'Menunggu Tinjauan Admin'
    }
  });
});

module.exports = { createReport };

},
"controllers/orderController": function(require,module,exports,process) {
const db = require('../config/db');
const h = require('../utils/asyncHandler');
const HttpError = require('../utils/httpError');
const { newId, removeUploadedFile, removeReqFiles } = require('../utils/helpers');
const { kirimNotifikasi } = require('../utils/notify');
const { checkoutAmounts, storedAmounts } = require('../utils/checkoutAmounts');
const { validFutureWib } = require('../utils/codTime');

const isSimulation = () => process.env.MABAR_PAYMENT_MODE === 'simulation';
const bankName = () => isSimulation() ? 'Bank Simulasi MABAR' : process.env.MABAR_BANK_NAME || '';
const bankAccount = () => isSimulation() ? 'DEMO-ONLY' : process.env.MABAR_BANK_ACCOUNT || '';
const qrisImage = () => !isSimulation() && /^https:\/\//.test(process.env.MABAR_QRIS_IMAGE_URL || '') ? process.env.MABAR_QRIS_IMAGE_URL : '';
const DEFAULT_BANK = '';
const BATAS_BAYAR_JAM = 24;
const SCHEDULE_STATES = ['Menunggu Jadwal COD', 'Sudah Dibayar', 'Menunggu Pembayaran', 'Menunggu Persetujuan COD', 'Menunggu Pembaruan Jadwal'];
const UNPAID_STATES_SQL = "('Menunggu Jadwal COD','Menunggu Pembayaran','Menunggu Persetujuan COD','Menunggu Pembaruan Jadwal')";
// Only an untouched, unpaid order can be cancelled/expired; preserve existing payment records.
const UNPAID_SQL = "EXISTS (SELECT 1 FROM pembayaran p WHERE p.transaksi_id = orders.id AND p.status = 'Menunggu' AND p.bukti_bayar IS NULL)";
const isApproved = o => Boolean(o.cod_id && Number(o.penjual_setuju) === 1 && o.status_cod === 'Disetujui');
const canPay = o => o.status === 'Menunggu Pembayaran' && !!o.pembayaran_id &&
  o.pembayaran_status === 'Menunggu' && !o.bukti_bayar && isApproved(o) && validFutureWib(o.waktu_pertemuan) &&
  (!o.batas_waktu || new Date(o.batas_waktu).getTime() > Date.now());
const canCancel = o => ['Menunggu Jadwal COD','Menunggu Pembayaran','Menunggu Persetujuan COD','Menunggu Pembaruan Jadwal'].includes(o.status) &&
  o.pembayaran_status === 'Menunggu' && !o.bukti_bayar;


// Transaksi (orders) + Pembayaran (+ subtipe TransferBank / EWalletQRIS) + InformasiCOD
const ORDER_SQL = `
  SELECT o.*, s.nama AS penjual_nama,
         p.id AS pembayaran_id, p.metode, p.bukti_bayar, p.jumlah AS jumlah_pembayaran, p.fee_percent, p.platform_fee,
         p.status AS pembayaran_status, p.is_simulation,
         tb.nama_bank, tb.nomor_rekening, ew.nama_ewallet, ew.kode_qris,
         c.id AS cod_id, c.lokasi AS cod_lokasi, c.waktu_pertemuan, c.catatan AS cod_catatan,
         c.penjual_setuju, c.status_cod, c.change_reason, c.revision AS cod_revision
  FROM orders o
  JOIN users s ON s.id = o.seller_id
  LEFT JOIN pembayaran p ON p.transaksi_id = o.id
  LEFT JOIN pembayaran_transfer_bank tb ON tb.pembayaran_id = p.id
  LEFT JOIN pembayaran_ewallet_qris ew ON ew.pembayaran_id = p.id
  LEFT JOIN informasi_cod c ON c.transaksi_id = o.id`;

const toApi = (o) => ({
  id: o.id,
  productId: o.product_id,
  namaProduk: o.nama_produk,
  fotoProduk: o.foto_produk,
  harga: o.harga,
  deskripsi: o.deskripsi || '',
  penjual: o.penjual_nama,
  penjualId: o.seller_id,
  pembeliId: o.buyer_id,
  jumlah: o.jumlah,
  totalHarga: o.total_harga,
  subtotalHarga: storedAmounts(o).subtotal,
  biayaAdmin: storedAmounts(o).adminFee,
  penjualTerima: storedAmounts(o).sellerReceives,
  biayaPenjualLama: storedAmounts(o).legacySellerFee,
  serahTerima: o.serah_terima,
  batasWaktu: o.batas_waktu,
  metodePembayaran: o.metode || 'QRIS',
  bankDipilih: o.nama_bank ? `${o.nama_bank} - ${o.nomor_rekening}` : DEFAULT_BANK,
  paymentMode: o.is_simulation || (isSimulation() && o.pembayaran_status === 'Menunggu' && !o.bukti_bayar) ? 'simulation' : 'real',
  paymentOptions: { simulation: isSimulation(), bankName: bankName(), bankAccount: bankAccount(), qrisImage: qrisImage() },
  kodeQris: o.kode_qris || '',
  buktiBayar: o.bukti_bayar || null,
  pembayaranStatus: o.pembayaran_status || 'Menunggu',
  lokasiCod: o.cod_lokasi || o.serah_terima || '',
  tanggalJamCod: o.waktu_pertemuan || '',
  catatanPenjual: o.cod_catatan || '',
  jadwalTerkirim: Boolean(o.cod_id),
  penjualSetuju: isApproved(o),
  bolehBayar: canPay(o),
  bolehBatalkan: canCancel(o),
  statusCod: o.status_cod || '',
  alasanPerubahan: o.change_reason || '',
  revisiCod: Number(o.cod_revision || 0),
  platformFeePercent: o.fee_percent || 0,
  platformFeeAmount: o.platform_fee || 0,
  status: o.status
});

// Pesanan hanya boleh dilihat/diubah oleh pembeli, penjual, atau admin
async function loadOrder(id, user) {
  // Batas reservasi awal / pembayaran setelah persetujuan; jangan batalkan pembayaran lama.
  await db.query(
    `UPDATE orders SET status = 'Dibatalkan' WHERE id = ? AND status IN ('Menunggu Jadwal COD','Menunggu Pembayaran') AND batas_waktu IS NOT NULL AND batas_waktu <= ? AND ${UNPAID_SQL}`,
    [id, new Date()]
  );
  const [rows] = await db.query(`${ORDER_SQL} WHERE o.id = ?`, [id]);
  const order = rows[0];
  if (!order || (order.buyer_id !== user.id && order.seller_id !== user.id && user.role !== 'admin')) {
    return null;
  }
  return order;
}

// POST /api/orders (Langkah 1: Buat Pesanan)  -> Transaksi.buatPesanan()
const createOrder = h(async (req, res) => {
  const me = req.user.id;
  const { productId, serahTerima } = req.body;

  const conn = await db.pool.getConnection();
  let id, product;
  try {
    await conn.beginTransaction();
  const [prods] = await conn.query('SELECT * FROM products WHERE id = ? FOR UPDATE', [productId]);
  product = prods[0];
  if (!product) throw new HttpError(404, 'Produk tidak ditemukan.');
  if (product.user_id === me) throw new HttpError(400, 'Kamu tidak bisa membeli produk milikmu sendiri.');
  if (product.status !== 'Aktif') throw new HttpError(409, 'Produk ini sudah tidak tersedia.');

  // Cegah pesanan ganda (misalnya tombol terklik dua kali)
  await conn.query(`UPDATE orders SET status = 'Dibatalkan' WHERE product_id = ? AND status IN ('Menunggu Jadwal COD','Menunggu Pembayaran') AND batas_waktu <= NOW() AND ${UNPAID_SQL}`, [product.id]);
  const [open] = await conn.query("SELECT id, buyer_id FROM orders WHERE product_id = ? AND status NOT IN ('Selesai','Dibatalkan') LIMIT 1", [product.id]);
  if (open[0]) {
    if (open[0].buyer_id !== me) throw new HttpError(409, 'Produk sedang dipesan pengguna lain.');
    await conn.commit();
    return res.json({
      success: true,
      message: 'Pesanan sebelumnya masih berjalan.',
      data: toApi(await loadOrder(open[0].id, req.user))
    });
  }

  const amounts = checkoutAmounts(product.harga);
  const total = amounts.total;
  const feeAmount = amounts.adminFee;
  const feePercent = 0; // Flat fee, not a percentage.

  id = newId('ord');
  const now = new Date();
  const batas = new Date(now.getTime() + BATAS_BAYAR_JAM * 60 * 60 * 1000);
  const payId = newId('pay');

    await conn.query(
      `INSERT INTO orders
         (id, product_id, buyer_id, seller_id, nama_produk, foto_produk, harga, deskripsi, jumlah, total_harga,
          serah_terima, batas_waktu, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, 'Menunggu Jadwal COD', ?)`,
      [
        id, product.id, me, product.user_id, product.nama, product.foto, product.harga, product.deskripsi || '', total,
        serahTerima && serahTerima.trim() ? serahTerima.trim().slice(0, 100) : 'Area Kampus',
        batas, now
      ]
    );
    // Siapkan nominal pembayaran, tetapi pembayaran terkunci sampai jadwal disetujui.
    await conn.query(
      `INSERT INTO pembayaran (id, transaksi_id, metode, jumlah, fee_percent, platform_fee, bukti_bayar, status, is_simulation)
       VALUES (?, ?, 'QRIS', ?, ?, ?, NULL, 'Menunggu', ?)`,
      [payId, id, total, feePercent, feeAmount, isSimulation()]
    );
    await conn.query(
      "INSERT INTO pembayaran_ewallet_qris (pembayaran_id, nama_ewallet, kode_qris) VALUES (?, 'QRIS', ?)",
      [payId, '']
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  await kirimNotifikasi(product.user_id, 'pesanan', `${req.user.nama} memesan "${product.nama}" milikmu. Tunggu usulan jadwal COD.`, '/jadwal-cod.html?orderId=' + id);

  res.status(201).json({
    success: true,
    message: 'Pesanan berhasil dibuat.',
    data: toApi(await loadOrder(id, req.user))
  });
});

// GET /api/orders/:id
const getOrderById = h(async (req, res) => {
  const order = await loadOrder(req.params.id, req.user);
  if (!order) throw new HttpError(404, 'Pesanan tidak ditemukan.');
  res.json({ success: true, data: toApi(order) });
});

// PUT /api/orders/:id/payment — hanya pembeli, setelah penjual menyetujui jadwal
// -> Pembayaran.pilihMetode() + unggahBukti()
const submitPayment = h(async (req, res) => {
  const order = await loadOrder(req.params.id, req.user);
  if (!order || order.buyer_id !== req.user.id) {
    removeReqFiles(req);
    throw new HttpError(404, 'Pesanan tidak ditemukan.');
  }
  if (!canPay(order)) {
    removeReqFiles(req);
    throw new HttpError(409, 'Pembayaran hanya dapat dilakukan setelah jadwal COD disetujui dan sebelum batas waktu.');
  }

  const { metode } = req.body;
  if (!isSimulation()) {
    removeReqFiles(req);
    throw new HttpError(503, 'Pembayaran nyata belum tersedia. Jangan transfer dana.');
  }
  if (!['QRIS','Transfer Bank'].includes(metode) || !req.file || !req.file.filename || order.pembayaran_status === 'Terkonfirmasi') {
    removeReqFiles(req);
    throw new HttpError(400, 'Metode atau bukti simulasi tidak valid, atau pembayaran telah terkonfirmasi.');
  }
  if (order.bukti_bayar && !order.is_simulation) { removeReqFiles(req); throw new HttpError(409, 'Pembayaran nyata lama tidak dapat diubah menjadi simulasi.'); }
  if (Number(order.jumlah_pembayaran) !== Number(order.total_harga) || !Number.isSafeInteger(Number(order.total_harga)) || Number(order.total_harga) < 0) {
    removeReqFiles(req); throw new HttpError(409, 'Nominal pembayaran tidak sesuai dengan pesanan. Hubungi admin.');
  }
  const bukti = '/uploads/' + req.file.filename;

  const conn = await db.pool.getConnection();
  try {
    await conn.beginTransaction();
    const [locked] = await conn.query('SELECT status, batas_waktu FROM orders WHERE id = ? FOR UPDATE', [order.id]);
    const [payment] = await conn.query('SELECT status, bukti_bayar, is_simulation FROM pembayaran WHERE id = ? FOR UPDATE', [order.pembayaran_id]);
    const [cod] = await conn.query('SELECT id AS cod_id, penjual_setuju, status_cod, waktu_pertemuan FROM informasi_cod WHERE transaksi_id = ? FOR UPDATE', [order.id]);
    if (!locked[0] || !payment[0] || !cod[0] || !canPay({ ...locked[0], ...cod[0], pembayaran_id: order.pembayaran_id, pembayaran_status: payment[0].status, bukti_bayar: payment[0].bukti_bayar })) {
      throw new HttpError(409, 'Jadwal atau status pembayaran telah berubah. Muat ulang halaman.');
    }
    if (payment[0].bukti_bayar && !payment[0].is_simulation) throw new HttpError(409, 'Pembayaran nyata lama tidak dapat diubah menjadi simulasi.');
    await conn.query(
      "UPDATE pembayaran SET metode = ?, bukti_bayar = ?, status = 'Terkonfirmasi', is_simulation = ? WHERE id = ?",
      [metode, bukti || null, isSimulation(), order.pembayaran_id]
    );

    if (metode === 'Transfer Bank') {
      const rek = bankAccount();
      await conn.query('DELETE FROM pembayaran_ewallet_qris WHERE pembayaran_id = ?', [order.pembayaran_id]);
      await conn.query(
        `INSERT INTO pembayaran_transfer_bank (pembayaran_id, nama_bank, nomor_rekening) VALUES (?, ?, ?)
         ON CONFLICT (pembayaran_id) DO UPDATE SET nama_bank = EXCLUDED.nama_bank, nomor_rekening = EXCLUDED.nomor_rekening`,
        [order.pembayaran_id, bankName().trim().slice(0, 60), rek.slice(0, 40)]
      );
    } else {
      await conn.query('DELETE FROM pembayaran_transfer_bank WHERE pembayaran_id = ?', [order.pembayaran_id]);
      await conn.query(
        `INSERT INTO pembayaran_ewallet_qris (pembayaran_id, nama_ewallet, kode_qris) VALUES (?, 'QRIS', ?)
         ON CONFLICT (pembayaran_id) DO UPDATE SET nama_ewallet = EXCLUDED.nama_ewallet, kode_qris = EXCLUDED.kode_qris`,
        [order.pembayaran_id, '']
      );
    }

    await conn.query("UPDATE orders SET status = 'COD Disetujui', batas_waktu = NULL WHERE id = ?", [order.id]);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    removeReqFiles(req);
    throw err;
  } finally {
    conn.release();
  }
  if (req.file && order.bukti_bayar) removeUploadedFile(order.bukti_bayar);

  await kirimNotifikasi(order.seller_id, 'pembayaran', `Pembayaran simulasi untuk "${order.nama_produk}" berhasil divalidasi sistem. Silakan bertemu sesuai jadwal COD.`, '/jadwal-cod.html?orderId=' + order.id);
  await kirimNotifikasi(order.buyer_id, 'pembayaran', `Pembayaran simulasi untuk "${order.nama_produk}" berhasil divalidasi sistem. Silakan bertemu sesuai jadwal COD dan konfirmasi setelah barang diterima.`, '/jadwal-cod.html?orderId=' + order.id);
  res.json({ success: true, paymentStatus: 'Terkonfirmasi', message: 'Pembayaran simulasi berhasil divalidasi sistem. Silakan lakukan COD sesuai jadwal.' });
});

// PATCH /api/orders/:id/cancel - pembeli membatalkan pesanan -> Transaksi.batalkanPesanan()
const cancelOrder = h(async (req, res) => {
  const order = await loadOrder(req.params.id, req.user);
  if (!order || order.buyer_id !== req.user.id) throw new HttpError(404, 'Pesanan tidak ditemukan.');
  if (!canCancel(order)) {
    throw new HttpError(409, `Pesanan berstatus "${order.status}" dan tidak bisa dibatalkan.`);
  }

  const [cancelled] = await db.query(`UPDATE orders SET status = 'Dibatalkan' WHERE id = ? AND status IN ${UNPAID_STATES_SQL} AND ${UNPAID_SQL}`, [order.id]);
  if (!cancelled.affectedRows) throw new HttpError(409, 'Status pesanan sudah berubah.');
  await kirimNotifikasi(order.seller_id, 'pesanan', `${req.user.nama} membatalkan pesanan "${order.nama_produk}".`, '/profil.html');

  res.json({ success: true, message: 'Pesanan dibatalkan.' });
});

// PUT /api/orders/:id/schedule — pembeli mengajukan, penjual menyetujui sebelum pembayaran
// -> InformasiCOD.isiLokasiWaktu() + setujuiCOD()
const saveCodSchedule = h(async (req, res) => {
  const order = await loadOrder(req.params.id, req.user);
  if (!order || (order.buyer_id !== req.user.id && order.seller_id !== req.user.id)) {
    throw new HttpError(404, 'Pesanan tidak ditemukan.');
  }
  if (order.status === 'Selesai') {
    throw new HttpError(409, 'Pesanan sudah selesai.');
  }
  if (order.status === 'Dibatalkan') {
    throw new HttpError(409, 'Pesanan ini sudah dibatalkan.');
  }

  const { lokasi, tanggalJam, catatan, penjualSetuju, revisiCod } = req.body;
  if (!Number.isInteger(revisiCod) || revisiCod < 0 || revisiCod !== Number(order.cod_revision || 0)) throw new HttpError(409, 'Jadwal telah berubah. Muat ulang halaman sebelum melanjutkan.');
  const agreed = penjualSetuju === true || penjualSetuju === 'true';
  if (!SCHEDULE_STATES.includes(order.status) || isApproved(order)) throw new HttpError(409, 'Jadwal sudah disetujui atau pesanan tidak dapat diubah.');
  if (agreed && (req.user.id !== order.seller_id || !order.cod_id || lokasi.trim() !== order.cod_lokasi || tanggalJam.trim() !== order.waktu_pertemuan)) throw new HttpError(403, 'Penjual hanya boleh menyetujui jadwal yang telah diajukan.');
  if (!agreed && req.user.id !== order.buyer_id) throw new HttpError(403, 'Jadwal diajukan oleh pembeli.');
  if (agreed && (order.status !== 'Menunggu Persetujuan COD' || order.status_cod !== 'Menunggu Persetujuan')) throw new HttpError(409, 'Tunggu pembeli mengirim pembaruan jadwal.');
  const values = [
    lokasi.trim().slice(0, 150), tanggalJam.trim().slice(0, 80), catatan ? catatan.trim() : '',
    agreed ? 1 : 0, agreed ? 'Disetujui' : 'Menunggu Persetujuan'
  ];

  const conn = await db.pool.getConnection();
  try {
    await conn.beginTransaction();
    const [lockedOrder] = await conn.query('SELECT status FROM orders WHERE id = ? FOR UPDATE', [order.id]);
    if (!lockedOrder[0] || !SCHEDULE_STATES.includes(lockedOrder[0].status)) throw new HttpError(409, 'Status pesanan telah berubah.');
    const [lockedCod] = await conn.query('SELECT id, lokasi, waktu_pertemuan, catatan, penjual_setuju, status_cod, revision FROM informasi_cod WHERE transaksi_id = ? FOR UPDATE', [order.id]);
    if (lockedCod[0] && (Number(lockedCod[0].penjual_setuju) === 1 || lockedCod[0].status_cod === 'Disetujui')) throw new HttpError(409, 'Jadwal sudah disetujui.');
    if (!validFutureWib(tanggalJam)) throw new HttpError(400, 'Jadwal COD harus di masa depan (WIB).');
    if (Number(lockedCod[0]?.revision || 0) !== revisiCod) throw new HttpError(409, 'Jadwal telah berubah. Muat ulang halaman.');
    if (agreed && (!lockedCod[0] || lockedOrder[0].status !== 'Menunggu Persetujuan COD' || lockedCod[0].status_cod !== 'Menunggu Persetujuan' || lockedCod[0].lokasi !== lokasi.trim() || lockedCod[0].waktu_pertemuan !== tanggalJam.trim())) throw new HttpError(409, 'Jadwal telah berubah. Muat ulang halaman.');
    if (agreed) values[2] = lockedCod[0].catatan || '';
    if (!agreed && lockedCod[0]?.status_cod === 'Menunggu Pembaruan Jadwal' && lockedCod[0].lokasi === lokasi.trim() && lockedCod[0].waktu_pertemuan === tanggalJam.trim()) throw new HttpError(400, 'Ubah lokasi atau waktu sesuai permintaan penjual sebelum mengirim ulang.');
    if (lockedCod[0]) {
      await conn.query(
        'UPDATE informasi_cod SET lokasi = ?, waktu_pertemuan = ?, catatan = ?, penjual_setuju = ?, status_cod = ?, change_reason = NULL, revision = revision + 1 WHERE id = ?',
        [...values, lockedCod[0].id]
      );
    } else {
      await conn.query(
        `INSERT INTO informasi_cod (id, barter_id, transaksi_id, lokasi, waktu_pertemuan, catatan, penjual_setuju, status_cod)
         VALUES (?, NULL, ?, ?, ?, ?, ?, ?)`,
        [newId('cod'), order.id, ...values]
      );
    }
    // A legacy confirmed payment is preserved. Otherwise, approval unlocks payment.
    const [payment] = await conn.query('SELECT status FROM pembayaran WHERE transaksi_id = ? FOR UPDATE', [order.id]);
    if (!payment[0]) throw new HttpError(409, 'Data pembayaran tidak ditemukan. Hubungi admin.');
    const paid = payment[0].status === 'Terkonfirmasi';
    const nextStatus = !agreed ? 'Menunggu Persetujuan COD' : paid ? 'COD Disetujui' : 'Menunggu Pembayaran';
    const paymentDeadline = agreed && !paid ? new Date(Math.min(
      Date.now() + BATAS_BAYAR_JAM * 3600000,
      Date.parse(tanggalJam + ':00+07:00')
    )) : null;
    await conn.query('UPDATE orders SET status = ?, batas_waktu = ? WHERE id = ?', [nextStatus, paymentDeadline, order.id]);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  const other = order.buyer_id === req.user.id ? order.seller_id : order.buyer_id;
  await kirimNotifikasi(
    other, 'cod',
    `${req.user.nama} ${agreed ? 'menyetujui' : 'mengirim'} jadwal COD "${order.nama_produk}".${agreed && order.pembayaran_status !== 'Terkonfirmasi' ? ' Silakan bayar ke sistem sebelum COD.' : ''}`,
    `/jadwal-cod.html?orderId=${order.id}`
  );

  res.json({
    success: true,
    message: agreed ? (order.pembayaran_status === 'Terkonfirmasi' ? 'Jadwal COD berhasil disetujui.' : 'Jadwal COD berhasil disetujui. Pembeli dapat melakukan pembayaran ke sistem.') : 'Jadwal COD berhasil dikirim. Tunggu persetujuan penjual.'
  });
});

// Seller requests a change to the current, unapproved COD proposal.
const requestCodChange = h(async (req, res) => {
  const { alasan, revisiCod } = req.body || {};
  if (typeof alasan !== 'string' || !alasan.trim() || alasan.trim().length > 500 || !Number.isInteger(revisiCod) || revisiCod < 1)
    throw new HttpError(400, 'Isi alasan perubahan (1–500 karakter) dan muat jadwal terbaru.');
  const order = await loadOrder(req.params.id, req.user);
  if (!order || order.seller_id !== req.user.id) throw new HttpError(404, 'Pesanan tidak ditemukan.');
  if (order.status !== 'Menunggu Persetujuan COD' || order.status_cod !== 'Menunggu Persetujuan' || Number(order.cod_revision) !== revisiCod)
    throw new HttpError(409, 'Jadwal tidak lagi menunggu persetujuan. Muat ulang halaman.');
  const conn = await db.pool.getConnection();
  try {
    await conn.beginTransaction();
    const [locked] = await conn.query('SELECT status FROM orders WHERE id = ? FOR UPDATE', [order.id]);
    if (locked[0]?.status !== 'Menunggu Persetujuan COD') throw new HttpError(409, 'Status pesanan sudah berubah.');
    const [changed] = await conn.query("UPDATE informasi_cod SET status_cod = 'Menunggu Pembaruan Jadwal', change_reason = ?, revision = revision + 1 WHERE transaksi_id = ? AND status_cod = 'Menunggu Persetujuan' AND penjual_setuju = 0 AND revision = ?", [alasan.trim(),order.id,revisiCod]);
    if (changed.affectedRows !== 1) throw new HttpError(409, 'Jadwal sudah berubah. Muat ulang halaman.');
    await conn.query("UPDATE orders SET status = 'Menunggu Pembaruan Jadwal' WHERE id = ?",[order.id]);
    await conn.query('INSERT INTO notifications (user_id, jenis, isi_pesan, link, waktu, status_baca) VALUES (?, ?, ?, ?, ?, 0)', [order.buyer_id,'cod','Penjual meminta perubahan jadwal COD untuk "' + order.nama_produk + '". Buka detail untuk melihat alasan dan memperbarui jadwal.','/jadwal-cod.html?orderId='+order.id,new Date()]);
    await conn.commit();
  } catch (err) { await conn.rollback(); throw err; } finally { conn.release(); }
  res.json({success:true,message:'Permintaan perubahan jadwal berhasil dikirim kepada pembeli.'});
});

// PATCH /api/orders/:id/complete — pembeli mengonfirmasi barang diterima setelah COD
const completeOrder = h(async (req, res) => {
  const order = await loadOrder(req.params.id, req.user);
  if (!order || order.buyer_id !== req.user.id) throw new HttpError(404, 'Pesanan tidak ditemukan.');
  if (order.status !== 'COD Disetujui' || order.pembayaran_status !== 'Terkonfirmasi' || !isApproved(order)) {
    throw new HttpError(409, 'Pesanan baru bisa diselesaikan setelah jadwal COD disetujui, pembayaran terkonfirmasi, dan barang diterima.');
  }

  const conn = await db.pool.getConnection();
  try {
    await conn.beginTransaction();
    const [done] = await conn.query("UPDATE orders SET status = 'Selesai' WHERE id = ? AND status = 'COD Disetujui'", [order.id]);
    if (!done.affectedRows) throw new HttpError(409, 'Status pesanan sudah berubah.');
    if (order.product_id) await conn.query("UPDATE products SET status = 'Terjual' WHERE id = ? AND status <> 'Ditarik'", [order.product_id]);
    await conn.commit();
  } catch (err) { await conn.rollback(); throw err; } finally { conn.release(); }
  await kirimNotifikasi(order.seller_id, 'pesanan', `Pesanan "${order.nama_produk}" telah diselesaikan pembeli.`, '/profil.html');

  res.json({ success: true, message: 'Pesanan selesai.' });
});

module.exports = {
  createOrder,
  getOrderById,
  submitPayment,
  cancelOrder,
  saveCodSchedule,
  requestCodChange,
  completeOrder
};

},
"controllers/uploadAccessController": function(require,module,exports,process) {
const db = require('../config/db');
const storage = require('../config/storage');
const { requireAuth } = require('../middleware/authGuard');
const h = require('../utils/asyncHandler');
const accessUpload = h(async (req,res) => {
 const file=req.params.filename;
 if(!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(file)) return res.sendStatus(404);
 const url='/uploads/'+file;
 if(!/^(ktm|bukti|report|profile)-/i.test(file)){
   const [rows]=await db.query("SELECT id FROM products WHERE foto = ? AND status IN ('Aktif','Dilaporkan','Terjual','Direservasi') LIMIT 1",[url]);
   if(rows.length) return res.file(await storage.download(file),false);
 }
 let authenticated=false;
 await requireAuth(req,res,err=>{if(err)throw err;authenticated=true});
 if(!authenticated) return;
 const me=req.user.id, admin=req.user.role==='admin'?1:0;
 const [ktm]=await db.query('SELECT id FROM users WHERE ktm_path = ? AND (id = ? OR ? = 1) LIMIT 1',[url,me,admin]);
 const [pay]=await db.query('SELECT p.id FROM pembayaran p JOIN orders o ON o.id=p.transaksi_id WHERE p.bukti_bayar = ? AND (o.buyer_id = ? OR o.seller_id = ? OR ? = 1) LIMIT 1',[url,me,me,admin]);
 const [report]=await db.query('SELECT e.id FROM report_evidence e JOIN reports r ON r.id=e.report_id WHERE e.path = ? AND (r.reporter_id = ? OR ? = 1) LIMIT 1',[url,me,admin]);
 const [product]=await db.query('SELECT id FROM products WHERE foto = ? AND (user_id = ? OR ? = 1) UNION ALL SELECT id FROM orders WHERE foto_produk = ? AND (buyer_id = ? OR seller_id = ? OR ? = 1) LIMIT 1',[url,me,admin,url,me,me,admin]);
 const [profile]=await db.query('SELECT id FROM users WHERE foto_profil=? AND (id=? OR ?=1) LIMIT 1',[url,me,admin]);
 if(!ktm.length&&!pay.length&&!report.length&&!product.length&&!profile.length) return res.sendStatus(404);
 return res.file(await storage.download(file),true);
});
module.exports={accessUpload};
},
};
