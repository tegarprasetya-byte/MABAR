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
  if (status === 'Baru' && action === 'reject') return 'Ditolak';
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
    const message=action==='approve'?'Produk Berhasil Disetujui':action==='reject'?'Produk Ditolak':action==='activate'?'Produk Berhasil Diaktifkan':'Produk Berhasil Ditarik';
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
    if(valid&&sanction==='Tidak Ada Sanksi'&&r.source==='Produk'&&r.product_id){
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
