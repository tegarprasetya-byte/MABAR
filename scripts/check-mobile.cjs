const { chromium } = require('playwright');
const fs = require('fs');
const assert = require('node:assert/strict');
const root = require('path').resolve(__dirname, '..');
const avatar = 'data:image/svg+xml;base64,'+Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60"><rect width="60" height="60" fill="#0f6b66"/></svg>').toString('base64');
const products = Array.from({length:8}, (_,i) => ({id:String(i+1),nama:'Buku pemrograman dengan judul panjang '+i,harga:125000,kategori:'Buku & Diktat',kondisi:'Bekas',foto:avatar,penjual:'Pengguna uji',prodi:'Sistem Informasi',status:'Aktif'}));
const chats = [{id:'1',name:'Kontak pengujian dengan nama panjang',avatar,lastMessage:'Pesan terakhir',unread:0,messages:[{sender:'them',text:'Pesanpanjangtanpaspasi'.repeat(20)},{sender:'me',text:'Balasan untuk pengujian layout'}]}];
(async () => {
 const server = require('http').createServer((req,res)=>{
  const file=root+'/public'+new URL(req.url,'http://localhost').pathname;
  try { res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(file)); } catch { res.statusCode=404;res.end(); }
 });
 await new Promise(resolve=>server.listen(4173,'127.0.0.1',resolve));
 const browser = await chromium.launch({executablePath:process.env.MABAR_BROWSER_PATH || undefined,args:['--no-sandbox']});
 const context = await browser.newContext();
 await context.addInitScript(() => {
  if (!/login|register/.test(location.pathname)) {
   localStorage.setItem('mabar_token','layout-test');
   localStorage.setItem('mabar_user',JSON.stringify({id:1,nama:'Nama pengguna panjang untuk pengujian',role:'admin'}));
  }
 });
 await context.route('**/api/**',async route => {
  const url = new URL(route.request().url());
  let body={success:true,data:[],unread:0};
  if(url.pathname==='/api/products') body.data=products;
  if(url.pathname==='/api/products/1') body.data={...products[0],deskripsi:'Deskripsi barang pengujian',metodeTransaksi:'Jual & Barter'};
  if(url.pathname==='/api/orders/1') body.data={id:'1',status:'Menunggu Pembayaran',pembayaranStatus:'Menunggu',pembeliId:1,penjualId:2,penjualSetuju:true,statusCod:'Disetujui',bolehBayar:true,bolehBatalkan:true,paymentMode:'simulation',paymentOptions:{simulation:true},namaProduk:products[0].nama,fotoProduk:avatar,harga:125000,penjual:'Pengguna uji',serahTerima:'COD',lokasiCod:'Perpustakaan kampus',tanggalJamCod:'2027-12-04T10:00'};
  if(url.pathname==='/api/admin/dashboard') body={success:true,stats:{ktmMenunggu:0,produkDilaporkan:0,laporanBaru:0},reviewQueue:[]};
  if(url.pathname==='/api/chats') body.data=chats;
  if(url.pathname==='/api/profile') body={success:true,user:{nama:'Nama pengguna panjang',email:'emailpanjang'.repeat(8)+'@example.test',npm:'123',prodi:'Sistem Informasi',avatar},transactions:[]};
  await route.fulfill({json:body});
 });
 await context.route('https://**',route=>route.abort());
 const page=await context.newPage();
 const failures=[]; const errors=[];
 page.on('pageerror',e=>errors.push({url:page.url(),error:e.message}));
 const pages=fs.readdirSync(root+'/public').filter(f=>f.endsWith('.html'));
 for(const width of [320,375,430,600,768,860,960,1100,1280,1440]) {
  await page.setViewportSize({width,height:900});
  for(const file of pages) {
   await page.goto('http://127.0.0.1:4173/'+file+'?id=1&productId=1&orderId=1&targetId=1'); await page.waitForTimeout(40);
   const overflow=await page.evaluate(()=>({width:document.documentElement.scrollWidth, offenders:[...document.querySelectorAll('body *')].filter(el=>{const r=el.getBoundingClientRect();return r.width && (r.right>innerWidth+1||r.left < -1)}).slice(0,8).map(el=>el.className)}));
   if(overflow.width>width+1) failures.push({file,width,...overflow});
  }
 }
 console.log(JSON.stringify({checks:pages.length*10,failures,errors:[...new Map(errors.map(e=>[e.url+e.error,e])).values()]},null,2));
 assert.equal(errors.length,0,'Unexpected page errors');
 await page.setViewportSize({width:375,height:812});
 await page.goto('http://127.0.0.1:4173/beranda.html');
 await page.locator('.mobile-menu-toggle').click();
 assert.equal(await page.locator('.mobile-menu-toggle').getAttribute('aria-expanded'),'true');
 await page.keyboard.press('Escape');
 assert.equal(await page.locator('.mobile-menu-toggle').getAttribute('aria-expanded'),'false');
 await page.locator('.mobile-filter-toggle').click();
 assert(await page.locator('.filter-card').isVisible());
 await page.locator('#btn-apply-filter').click();
 await page.locator('.mobile-filter-toggle').click();
 await page.goto('http://127.0.0.1:4173/chat.html');
 await page.locator('.chat-contact-card').click();
 assert(await page.locator('.chat-main-panel').isVisible());
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),375);
 await page.locator('#chat-back').click();
 assert(await page.locator('.chat-sidebar-panel').isVisible());
 await page.goto('http://127.0.0.1:4173/admin-beranda.html');
 await page.locator('.mobile-menu-toggle').click();
 assert(await page.getByText('Keluar (Nama pengguna panjang untuk pengujian)',{exact:true}).isVisible());
 for (const file of pages) {
  await page.goto('http://127.0.0.1:4173/'+file+'?id=1&productId=1&orderId=1&targetId=1');
  const modals=page.locator('.modal-backdrop');
  for(let i=0;i<await modals.count();i++) {
   await modals.nth(i).evaluate(el=>el.classList.add('active'));
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),375,'modal width '+file);
   await modals.nth(i).evaluate(el=>el.classList.remove('active'));
  }
 }
 await page.goto('http://127.0.0.1:4173/pembayaran.html?orderId=1');
 await page.locator('.payment-tab-btn').last().click();
 assert(await page.locator('#panel-bank').isVisible());
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),375);
 await page.goto('http://127.0.0.1:4173/chat.html?open=1');
 assert(await page.locator('.chat-main-panel').isVisible());
 await page.setViewportSize({width:667,height:375});
 assert(await page.locator('#chat-message-input').isVisible());
 await page.route('**/api/chats',route=>route.fulfill({status:500,json:{success:false}}));
 await page.goto('http://127.0.0.1:4173/chat.html');
 await page.getByRole('button',{name:'Coba lagi'}).waitFor();
 await page.unroute('**/api/chats');
 await page.getByRole('button',{name:'Coba lagi'}).click();
 await page.locator('.chat-contact-card').waitFor();
 await page.route('**/api/chats',route=>route.fulfill({json:{success:true,data:[]}}));
 await page.reload();
 await page.getByText('Belum ada percakapan. Mulai chat dari halaman barang.').waitFor();
 console.log('PASS menu open/close/Escape, filter toggle/apply, chat select/back, admin navigation');
 console.log('PASS modal widths, payment bank tab, chat deep link, landscape composer, chat error/retry and empty state');
 await browser.close();
 server.close();
 if(failures.length)process.exitCode=1;
})();

