// Integration suite uses a disposable PostgreSQL instance only. Never point at production.
import test from 'node:test';
import assert from 'node:assert/strict';
import postgres from 'postgres';
import { makeDb } from '../supabase/functions/mabar-api/database.js';
import { loadModules } from '../supabase/functions/mabar-api/modules.js';
const url=process.env.MABAR_TEST_DATABASE_URL;
if(!url||!['localhost','127.0.0.1','::1'].includes(new URL(url).hostname))throw Error('A local disposable PostgreSQL database is required.');
const sql=postgres(url,{max:3,prepare:false});
let seq=0;
const response=()=>({code:200,body:null,status(n){this.code=n;return this},json(data){this.body=data;return this}});
const adminUser={id:901,role:'admin',nama:'Admin Test'};
const reporter={id:902,role:'user',nama:'Pelapor Test'};
const seller={id:903,role:'user',nama:'Terlapor Test'};
async function withTx(fn){return sql.begin(async tx=>{
 await tx.unsafe('SET LOCAL search_path TO mabar,pg_catalog');
 const db=makeDb(tx);
 const storage={middleware:{single:()=>()=>{},array:()=>()=>{}},remove(){},delete(){},markDiscard(){}};
 const load=loadModules({db,storage,authSecret:'test-only-ephemeral-secret-32-characters',environment:{MABAR_PAYMENT_MODE:'simulation'}});
 const admin=load('controllers/adminController'),reports=load('controllers/reportController'),products=load('controllers/productController');
 async function invoke(handler,req={}){const res=response();await handler({user:adminUser,body:{},query:{},params:{},...req},res,err=>{if(err)throw err});return res.body;}
 return fn({db,admin,reports,products,invoke,load});
});}
async function state(id){return withTx(async({db})=>(await db.query('SELECT status FROM products WHERE id=?',[id]))[0][0].status);}
async function createProduct(status='Aktif'){
 const id='test-product-'+(++seq);
 await withTx(({db})=>db.query("INSERT INTO products(id,user_id,nama,kategori,harga,kondisi,foto,status,created_at) VALUES(?,903,?,'Buku',10000,'Bekas','data:image/png;base64,AA==',?,CURRENT_TIMESTAMP)",[id,id,status]));
 return id;
}
async function createReport(productId,orderId,actor=reporter){
 return withTx(({reports,invoke})=>invoke(reports.createReport,{user:actor,body:{productId,orderId,jenisLaporan:'Kendala COD',deskripsi:'Data khusus pengujian'},files:[{filename:'report-test.png'}]}));
}
async function review(id,decision='valid',sanction='Peringatan',adminNote='Catatan uji'){
 return withTx(({admin,invoke})=>invoke(admin.submitReportDecision,{params:{id},body:{decision,sanction,adminNote}}));
}
async function moderate(id,action,eligible=false){return withTx(({admin,invoke})=>invoke(admin.moderateProduct,{params:{id},body:{action,eligible}}));}
async function getReport(id){return withTx(({admin,invoke})=>invoke(admin.getReport,{params:{id}}));}
await test('Admin v8 integration: PostgreSQL, controllers, validation and access',async t=>{
 try{
 await sql.unsafe("INSERT INTO mabar.users(id,nama,npm,email,password_hash,role,status,created_at) VALUES (901,'Admin Test','TEST901','admin@example.test','test-only','admin','verified',NOW()),(902,'Pelapor Test','TEST902','reporter@example.test','test-only','user','verified',NOW()),(903,'Terlapor Test','TEST903','seller@example.test','test-only','user','verified',NOW()),(904,'KTM Test','TEST904','ktm@example.test','test-only','user','pending',NOW()),(905,'KTM Reject','TEST905','reject@example.test','test-only','user','pending',NOW())");
 let p,validId,invalidId,orderId,orderReport;
 await t.test('New product is Baru and is excluded from public catalogue',async()=>{
  const r=await withTx(({products,invoke})=>invoke(products.createProduct,{user:seller,body:{nama:'Produk Baru Uji',kategori:'Buku',harga:1000,kondisi:'Bekas'},file:{filename:'product-test.png'}}));
  p=r.data.id;assert.equal(r.data.status,'Baru');
  const list=await withTx(({products,invoke})=>invoke(products.getAllProducts,{user:reporter}));assert.ok(!list.data.some(x=>x.id===p));
  await assert.rejects(moderate(p,'takedown'),e=>e.status===409);
  assert.equal((await moderate(p,'approve')).data.status,'Aktif');
  await assert.rejects(moderate(p,'approve'),e=>e.status===409);
 });
 await t.test('Pending report leaves product active and duplicate pending report is rejected',async()=>{
  const r=await createReport(p);validId=r.data.id;assert.equal(await state(p),'Aktif');
  await assert.rejects(createReport(p),e=>e.status===409);
  const detail=(await getReport(validId)).data;
  assert.equal(detail.sumber,'Produk');assert.equal(detail.statusLabel,'Menunggu');assert.equal(detail.reported_user_id,903);assert.deepEqual(detail.buktiList,['/uploads/report-test.png']);
 });
 await t.test('Invalid decision requires notes, ignores sanctions and does not affect product',async()=>{
  await assert.rejects(review(validId,'valid','Tarik Produk'),e=>e.status===400);
  await assert.rejects(review(validId,'invalid','Peringatan',''),e=>e.status===400);
  invalidId=validId;await review(invalidId,'invalid','Tangguhkan Akun Sementara');
  const r=(await getReport(invalidId)).data;assert.equal(r.statusLabel,'Tidak Valid');assert.equal(r.sanction,'Tidak Ada Sanksi');assert.equal(await state(p),'Aktif');
  assert.equal(r.reviewed_by,901);assert.ok(r.reviewed_at);
 });
 await t.test('Valid report flags product, derives exactly one violation, preserves valid decision',async()=>{
  validId=(await createReport(p)).data.id;await review(validId);
  assert.equal(await state(p),'Dilaporkan');await assert.rejects(review(validId,'invalid'),e=>e.status===409);
  const u=(await withTx(({admin,invoke})=>invoke(admin.getUser,{params:{id:'903'}}))).data;
  assert.equal(u.violations,1);assert.equal(u.history.length,2);assert.ok(u.history.some(x=>x.id===validId&&x.jenis==='Kendala COD'));
  const visible=await withTx(({products,invoke})=>invoke(products.getAllProducts,{user:reporter}));assert.ok(visible.data.some(x=>x.id===p&&x.status==='Dilaporkan'));
  const detail=await withTx(({products,invoke})=>invoke(products.getProductById,{user:reporter,params:{id:p}}));assert.equal(detail.data.status,'Dilaporkan');
 });
 await t.test('Invalid later report cannot restore a flagged product',async()=>{
  const r=await createReport(p);await review(r.data.id,'invalid');assert.equal(await state(p),'Dilaporkan');
 });
 await t.test('Withdraw and reactivate preserve audit trail and valid reports',async()=>{
  await moderate(p,'takedown');assert.equal(await state(p),'Ditarik');await assert.rejects(moderate(p,'activate'),e=>e.status===400);
  const list=await withTx(({products,invoke})=>invoke(products.getAllProducts,{user:reporter}));assert.ok(!list.data.some(x=>x.id===p));
  await moderate(p,'activate',true);assert.equal(await state(p),'Aktif');
  const d=(await withTx(({admin,invoke})=>invoke(admin.getModerationProduct,{params:{id:p}}))).data;
  assert.equal(d.reports.length,1);assert.equal(d.history.length,4);assert.ok(d.history.some(h=>h.action==='valid_report'));
 });
 await t.test('Valid product report does not change withdrawn status',async()=>{
  const q=await createProduct();await moderate(q,'takedown');
  const r=await createReport(q);await review(r.data.id);assert.equal(await state(q),'Ditarik');
 });
 await t.test('Valid transaction report targets the other party and preserves completed order and product',async()=>{
  const q=await createProduct('Terjual');orderId='test-order-'+(++seq);
  await withTx(({db})=>db.query("INSERT INTO orders(id,product_id,buyer_id,seller_id,nama_produk,foto_produk,harga,total_harga,status,created_at) VALUES(?,?,902,903,'Order Uji','data:image/png;base64,AA==',10000,12000,'Selesai',CURRENT_TIMESTAMP)",[orderId,q]));
  orderReport=(await createReport(q,orderId)).data.id;
  assert.equal((await getReport(orderReport)).data.sumber,'Transaksi');
  await review(orderReport);assert.equal(await state(q),'Terjual');
  const [o]=await withTx(({db})=>db.query('SELECT status FROM orders WHERE id=?',[orderId]));assert.equal(o[0].status,'Selesai');
  await assert.rejects(moderate(q,'activate',true),e=>e.status===409);
 });
 await t.test('KTM approval and rejection retain existing flow and notifications',async()=>{
  await withTx(({admin,invoke})=>invoke(admin.verifyKtm,{params:{id:'904'},body:{action:'approve'}}));
  await withTx(({admin,invoke})=>invoke(admin.verifyKtm,{params:{id:'905'},body:{action:'reject',reason:'Dokumen uji'}}));
  const [u]=await withTx(({db})=>db.query('SELECT status,reject_reason FROM users WHERE id IN (?) ORDER BY id',[[904,905]]));
  assert.deepEqual(u.map(x=>x.status),['verified','rejected']);assert.equal(u[1].reject_reason,'Dokumen uji');
 });
 await t.test('Admin role guard rejects students; new endpoints are registered',async()=>{
  await withTx(async({load})=>{
   const guard=load('middleware/authGuard').requireAdmin;
   const res=response();let advanced=false;guard({user:reporter},res,()=>advanced=true);
   assert.equal(res.code,403);assert.equal(advanced,false);
   const routes=load('routes/adminRoutes').routes.map(r=>r.method+' '+r.pattern);
   for(const r of ['GET /users','GET /users/:id','GET /reports/:id','GET /products/:id','PATCH /reports/:id/decision'])assert.ok(routes.includes(r),r);
  });
 });
 await t.test('Notification write failure rolls back report decision, product and audit',async()=>{
  const q=await createProduct(),r=await createReport(q);
  await sql.unsafe("CREATE FUNCTION mabar.test_reject_notification() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test failure'; END $$; CREATE TRIGGER test_reject_notification BEFORE INSERT ON mabar.notifications FOR EACH ROW EXECUTE FUNCTION mabar.test_reject_notification()");
  try{await assert.rejects(review(r.data.id));assert.equal(await state(q),'Aktif');assert.equal((await getReport(r.data.id)).data.statusLabel,'Menunggu');
    const [h]=await withTx(({db})=>db.query('SELECT id FROM product_moderation_history WHERE product_id=?',[q]));assert.equal(h.length,0);
  }finally{await sql.unsafe('DROP TRIGGER test_reject_notification ON mabar.notifications; DROP FUNCTION mabar.test_reject_notification()');}
 });
 await t.test('Repeated concurrent decision creates only one decision and two notifications',async()=>{
  const q=await createProduct(),r=await createReport(q);
  const [before]=await withTx(({db})=>db.query("SELECT COUNT(*) AS n FROM notifications WHERE user_id IN (902,903)"));
  const outcomes=await Promise.allSettled([review(r.data.id),review(r.data.id)]);
  assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(outcomes.filter(x=>x.status==='rejected'&&x.reason.status===409).length,1);
  const [after]=await withTx(({db})=>db.query("SELECT COUNT(*) AS n FROM notifications WHERE user_id IN (902,903)"));assert.equal(Number(after[0].n)-Number(before[0].n),2);
 });
 await t.test('All user and report data are retrieved consistently; no credentials exposed',async()=>{
  const users=(await withTx(({admin,invoke})=>invoke(admin.getUsers))).data;
  assert.ok(users.some(u=>u.id===903&&u.violations>=1));assert.ok(users.every(u=>!('password_hash' in u)));
  const reports=(await withTx(({admin,invoke})=>invoke(admin.getReports))).data;
  assert.equal(reports.find(r=>r.id===orderReport).sumber,'Transaksi');
  assert.equal(reports.find(r=>r.id===invalidId).statusLabel,'Tidak Valid');
 });
 }finally{await sql.end();}
});
