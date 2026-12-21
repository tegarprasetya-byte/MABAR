// Exercise both production controller implementations against a disposable SQL fixture.
// SQLite adapts only dialect-specific locking/upsert syntax; no live data or payment is used.
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { createRequire } = require('node:module');

const buyer = {id: 1, nama: 'Pembeli', role: 'user'};
const seller = {id: 2, nama: 'Penjual', role: 'user'};
const stranger = {id: 3, nama: 'Pengguna lain', role: 'user'};
const future = hours => new Date(Date.now() + (hours + 7) * 3600000).toISOString().slice(0,16);
const fixture = () => {
  const sql = new DatabaseSync(':memory:');
  sql.exec(`
    CREATE TABLE users(id INTEGER PRIMARY KEY,nama TEXT);
    INSERT INTO users VALUES(1,'Pembeli'),(2,'Penjual'),(3,'Lain');
    CREATE TABLE products(id TEXT PRIMARY KEY,user_id INTEGER,nama TEXT,foto TEXT,harga INTEGER,deskripsi TEXT,status TEXT);
    INSERT INTO products VALUES('p1',2,'Buku','/foto.png',10000,'Buku uji','Aktif'),('p2',2,'Pensil','/foto.png',2000,'Pensil uji','Aktif');
    CREATE TABLE orders(id TEXT PRIMARY KEY,product_id TEXT,buyer_id INTEGER,seller_id INTEGER,nama_produk TEXT,foto_produk TEXT,harga INTEGER,deskripsi TEXT,jumlah INTEGER,total_harga INTEGER,serah_terima TEXT,batas_waktu TEXT,status TEXT,created_at TEXT);
    CREATE TABLE pembayaran(id TEXT PRIMARY KEY,transaksi_id TEXT UNIQUE,metode TEXT,jumlah INTEGER,fee_percent INTEGER,platform_fee INTEGER,bukti_bayar TEXT,status TEXT,is_simulation INTEGER DEFAULT 0);
    CREATE TABLE pembayaran_transfer_bank(pembayaran_id TEXT PRIMARY KEY,nama_bank TEXT,nomor_rekening TEXT);
    CREATE TABLE pembayaran_ewallet_qris(pembayaran_id TEXT PRIMARY KEY,nama_ewallet TEXT,kode_qris TEXT);
    CREATE TABLE informasi_cod(id TEXT PRIMARY KEY,barter_id TEXT,transaksi_id TEXT UNIQUE,lokasi TEXT,waktu_pertemuan TEXT,catatan TEXT,penjual_setuju INTEGER,status_cod TEXT,change_reason TEXT,revision INTEGER DEFAULT 1);
    CREATE TABLE notifications(user_id INTEGER,jenis TEXT,isi_pesan TEXT,link TEXT,waktu TEXT,status_baca INTEGER);
  `);
  sql.function('NOW', () => new Date().toISOString());
  async function query(source, args = []) {
    const statement = source.replace(/ FOR UPDATE/g, '')
      .replace(/ON DUPLICATE KEY UPDATE /g, 'ON CONFLICT (pembayaran_id) DO UPDATE SET ')
      .replace(/VALUES\((\w+)\)/g, 'EXCLUDED.$1');
    const params = args.map(v => v instanceof Date ? v.toISOString() : typeof v === 'boolean' ? Number(v) : v);
    const stmt = sql.prepare(statement);
    if (/^\s*SELECT\b/i.test(statement)) return [stmt.all(...params)];
    return [{affectedRows: Number(stmt.run(...params).changes)}];
  }
  const db = {query, pool: {async getConnection() {
    return {query, async beginTransaction(){sql.exec('BEGIN')}, async commit(){sql.exec('COMMIT')}, async rollback(){sql.exec('ROLLBACK')}, release(){}};
  }}};
  return {sql,db};
};

async function controller(kind, db) {
  const environment = {MABAR_PAYMENT_MODE:'simulation'};
  if (kind === 'edge') {
    const {loadModules} = await import('../supabase/functions/mabar-api/modules.js');
    return loadModules({db, environment, storage:{markDiscard(){}}})('controllers/orderController');
  }
  const filename = path.resolve(__dirname,'../controllers/orderController.js');
  const nativeRequire = createRequire(filename);
  const mod = {exports:{}};
  vm.compileFunction(fs.readFileSync(filename,'utf8'), ['require','module','exports','process'], {filename})(
    key => key === '../config/db' ? db : key === '../utils/notify' ?
      {kirimNotifikasi: (userId,jenis,isi,link) => db.query('INSERT INTO notifications VALUES (?,?,?,?,?,0)',[userId,jenis,isi,link,new Date()])} : nativeRequire(key),
    mod,mod.exports,{env:environment});
  return mod.exports;
}

for(const kind of ['express','edge']) {
  test(kind + ': schedule review, revision, approval, system payment and completion', async () => {
    const {sql,db} = fixture();
    try {
      const api = await controller(kind,db);
      let id;
      async function call(handler,user=buyer,body={},file) {
        let data;
        const res={status(){return this},json(value){data=value;return this}};
        await api[handler]({user,params:{id},body,file},res,err=>{throw err});
        return data;
      }
      const get=async()=> (await call('getOrderById')).data;
      const payment= (user=buyer,metode='QRIS')=>call('submitPayment',user,{metode},{filename:'test-simulation.png'});
      const reject=(action,status=409)=>assert.rejects(action,err=>err.status===status);
      const created=(await call('createOrder',buyer,{productId:'p1',serahTerima:'Kampus'})).data;
      id=created.id;
      assert.equal(created.status,'Menunggu Jadwal COD');
      assert.equal(created.bolehBayar,false);
      assert.equal(created.bolehBatalkan,true);
      assert.equal(created.totalHarga,12000);
      assert.equal((await call('createOrder',buyer,{productId:'p1'})).data.id,id);
      await reject(()=>call('createOrder',stranger,{productId:'p1'}));
      await reject(()=>payment());
      await reject(()=>call('completeOrder'));
      await reject(()=>call('getOrderById',stranger),404);
      const first={lokasi:'Perpustakaan',tanggalJam:future(48),catatan:'Dekat pintu',penjualSetuju:false,revisiCod:0};
      await reject(()=>call('saveCodSchedule',seller,first),403);
      await call('saveCodSchedule',buyer,first);
      let order=await get();assert.equal(order.status,'Menunggu Persetujuan COD');assert.equal(order.revisiCod,1);
      assert.equal(order.pembayaranStatus,'Menunggu');assert.equal(order.bolehBayar,false);
      await reject(()=>payment());
      await reject(()=>call('saveCodSchedule',buyer,{...first,penjualSetuju:true,revisiCod:1}),403);
      await reject(()=>call('requestCodChange',buyer,{alasan:'Ubah',revisiCod:1}),404);
      await call('requestCodChange',seller,{alasan:'Ganti lokasi',revisiCod:1});
      order=await get();assert.equal(order.status,'Menunggu Pembaruan Jadwal');assert.equal(order.alasanPerubahan,'Ganti lokasi');assert.equal(order.revisiCod,2);
      await reject(()=>payment());
      await reject(()=>call('saveCodSchedule',seller,{...first,penjualSetuju:true,revisiCod:2}));
      await reject(()=>call('saveCodSchedule',buyer,{...first,revisiCod:2}),400);
      const revised={...first,lokasi:'Kantin',tanggalJam:future(48),revisiCod:2};
      await call('saveCodSchedule',buyer,revised);
      order=await get();assert.equal(order.revisiCod,3);assert.equal(order.alasanPerubahan,'');
      await reject(()=>call('saveCodSchedule',seller,{...revised,penjualSetuju:true,revisiCod:2}));
      await reject(()=>call('saveCodSchedule',seller,{...revised,lokasi:'Tempat lain',penjualSetuju:true,revisiCod:3}),403);
      await call('saveCodSchedule',seller,{...revised,penjualSetuju:true,revisiCod:3});
      order=await get();assert.equal(order.status,'Menunggu Pembayaran');assert.equal(order.penjualSetuju,true);assert.equal(order.bolehBayar,true);
      assert.ok(Date.parse(order.batasWaktu)>Date.now());assert.ok(Date.parse(order.batasWaktu)<=Date.now()+24*3600000);
      await reject(()=>call('completeOrder'));
      await reject(()=>payment(seller),404);
      await reject(()=>call('saveCodSchedule',buyer,{...revised,revisiCod:4}));
      await payment(buyer,kind==='edge'?'Transfer Bank':'QRIS');
      order=await get();assert.equal(order.status,'COD Disetujui');assert.equal(order.pembayaranStatus,'Terkonfirmasi');assert.equal(order.bolehBayar,false);assert.equal(order.bolehBatalkan,false);
      await reject(()=>payment());await reject(()=>call('cancelOrder'));await reject(()=>call('completeOrder',seller),404);
      await call('completeOrder');
      assert.equal((await get()).status,'Selesai');
      assert.equal(sql.prepare("SELECT status FROM products WHERE id='p1'").get().status,'Terjual');
      assert.ok(sql.prepare("SELECT isi_pesan FROM notifications WHERE jenis='pembayaran' AND user_id=2").get().isi_pesan.includes('sesuai jadwal COD'));
      await reject(()=>call('completeOrder'));

      // The reservation can be cancelled before payment, including after a proposal.
      id=(await call('createOrder',buyer,{productId:'p2'})).data.id;
      await call('saveCodSchedule',buyer,first);
      await call('cancelOrder');
      assert.equal((await get()).status,'Dibatalkan');
      await reject(()=>payment());

      // An existing old unpaid checkout must also schedule before it can pay.
      id=(await call('createOrder',buyer,{productId:'p2'})).data.id;
      await db.query("UPDATE orders SET status='Menunggu Pembayaran' WHERE id=?",[id]);
      await reject(()=>payment());
      await call('saveCodSchedule',buyer,first);
      await call('saveCodSchedule',seller,{...first,penjualSetuju:true,revisiCod:1});
      await db.query("UPDATE orders SET batas_waktu=? WHERE id=?",[new Date(Date.now()-1000),id]);
      await reject(()=>payment());
      assert.equal((await get()).status,'Dibatalkan');

      // Legacy payment-first orders that were already confirmed may finish scheduling without paying twice.
      id=(await call('createOrder',buyer,{productId:'p2'})).data.id;
      await db.query("UPDATE orders SET status='Sudah Dibayar' WHERE id=?",[id]);
      await db.query("UPDATE pembayaran SET status='Terkonfirmasi' WHERE transaksi_id=?",[id]);
      await call('saveCodSchedule',buyer,first);
      await call('saveCodSchedule',seller,{...first,penjualSetuju:true,revisiCod:1});
      order=await get();assert.equal(order.status,'COD Disetujui');assert.equal(order.bolehBayar,false);
      await reject(()=>payment());await call('completeOrder');assert.equal((await get()).status,'Selesai');
    } finally {sql.close();}
  });
}
