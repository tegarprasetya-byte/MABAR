// Real Chromium, actual MABAR Edge handler and PostgreSQL; isolated local fixtures.
import { chromium, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
const base='http://127.0.0.1:4173';
const password=process.env.MABAR_BROWSER_PASSWORD;
if(!password)throw Error('Missing ephemeral test password.');
const browser=await chromium.launch({headless:true});
await mkdir('browser-preview',{recursive:true});
const ctx=await browser.newContext({viewport:{width:1440,height:900}});
const page=await ctx.newPage();
let nativeDialogs=0;
const errors=[];
page.on('dialog',d=>{nativeDialogs++;d.dismiss();});
page.on('pageerror',e=>errors.push(e.message));
page.on('response',r=>{if(r.request().isNavigationRequest())console.log('NAV',r.status(),r.url());});
const check=async(name,fn)=>{await fn();console.log('PASS: '+name);};
const popup=page.locator('dialog.mabar-popup[open]');
const ok=async(title)=>{await expect(popup.locator('h2')).toHaveText(title);await popup.locator('.mabar-popup-ok').click();};
const go=async(path)=>{await page.goto(base+path);};
const nav=async(name)=>{await page.locator('.admin-nav-right').getByRole('link',{name,exact:true}).click();await expect(page.locator('.admin-nav-link.active')).toHaveText(name);};
const shot=async(name)=>{await page.screenshot({path:'browser-preview/'+name+'.png',fullPage:true});};
const row=(id,text)=>page.locator('#'+id+' tr').filter({hasText:text});
async function login(p,email){
 await p.goto(base+'/login.html');
 await p.locator('#login-username').fill(email);await p.locator('#login-password').fill(password);await p.locator('#login-form [type=submit]').click();
 await expect(p.locator('dialog.mabar-popup[open] h2')).toHaveText('Login berhasil',{timeout:15000});
 await p.locator('dialog.mabar-popup[open] .mabar-popup-ok').click();
 await p.waitForURL(/\/(?:admin-beranda|beranda)\.html/);
}
async function moderate(name,action,success){
 const r=row('product-rows',name);await r.getByRole('button',{name:action,exact:true}).click();
 await expect(popup.locator('.mabar-popup-cancel')).toBeVisible();
 await expect(popup.locator('.mabar-popup-ok')).toHaveText(action);
 await popup.locator('.mabar-popup-ok').click();await ok(success);
}
try{
 await check('Login admin and dashboard',async()=>{await login(page,'admin@example.test');await expect(page.locator('#stat-ktm')).toHaveText('2');await shot('01-dashboard');});
 await check('KTM approve and reject, without relogin',async()=>{
  await nav('Kelola Pengguna');await expect(page.locator('#ktm-detail-nama')).toHaveText('KTM Menunggu');await shot('02-verifikasi-ktm');
  await page.locator('#btn-ktm-approve').click();await expect(page.locator('#modal-ktm-approved')).toHaveClass(/active/);await page.locator('#modal-ktm-approved button').click();
  await expect(page.locator('#ktm-detail-nama')).toHaveText('KTM Ditolak Uji');await expect(page.locator('#btn-ktm-reject')).toBeDisabled();await page.locator('#ktm-reject-reason').fill('Bukti uji tidak sesuai');
  await page.locator('#btn-ktm-reject').click();await expect(page.locator('#modal-ktm-rejected')).toHaveClass(/active/);await page.locator('#modal-ktm-rejected button').click();
  await expect(page.locator('#ktm-preview-box')).toContainText('Tidak ada pengajuan');
 });
 await check('Users search, verification filter and detail',async()=>{
  await page.locator('#tab-users').click();await expect(row('users-rows','Penjual Uji')).toBeVisible();await shot('03-semua-pengguna');
  await page.locator('#user-search').fill('Penjual Uji');await expect(page.locator('#users-rows tr')).toHaveCount(1);
  await page.locator('#user-verification').selectOption('Ditolak');await expect(page.locator('#users-rows')).toContainText('Tidak ada pengguna');
  await page.locator('#user-verification').selectOption('Terverifikasi');const detailLink=row('users-rows','Penjual Uji').getByRole('link',{name:'Lihat'});await expect(detailLink).toHaveAttribute('href','/admin-detail-pengguna.html?id=903');await detailLink.click();await page.waitForURL(/admin-detail-pengguna\.html\?id=903/);await expect(page.locator('#user-detail')).toContainText('Penjual Uji');await expect(page.locator('#history-rows tr')).toHaveCount(2);
 });
 await check('Report filters, valid decision, evidence and disabled save',async()=>{
  await nav('Daftar Laporan');await expect(row('report-rows','r-valid')).toBeVisible();await shot('04-daftar-laporan');
  await page.locator('#report-status').selectOption('Valid');await expect(page.locator('#report-rows')).toContainText('Tidak ada laporan');
  await page.locator('#report-status').selectOption('Menunggu');await page.locator('#report-search').fill('r-valid');
  await row('report-rows','r-valid').getByRole('link',{name:'Tinjau'}).click();
  await expect(page.locator('#save-review')).toBeDisabled();await expect(page.locator('#sanction')).toBeDisabled();await expect(page.locator('[data-evidence]')).toHaveCount(1);
  await page.locator('input[value=valid]').check();await expect(page.locator('#save-review')).toBeDisabled();await page.locator('#sanction').selectOption('Peringatan');
  await page.locator('#admin-note').fill('Pemeriksaan uji valid');await expect(page.locator('#save-review')).toBeEnabled();await shot('05-tinjau-laporan');
  await page.locator('#save-review').click();await expect(popup.locator('h2')).toHaveText('Laporan Berhasil Disimpan');await shot('06-popup-laporan');await popup.locator('.mabar-popup-ok').click();
  await page.waitForURL(/admin-daftar-laporan/);await expect(row('report-rows','r-valid')).toContainText('Valid');
 });
 await check('Invalid decision, no sanction, read-only result and back navigation',async()=>{
  await row('report-rows','r-invalid').getByRole('link',{name:'Tinjau'}).click();await page.locator('input[value=invalid]').check();await expect(page.locator('#sanction')).toBeDisabled();await expect(page.locator('#sanction')).toHaveValue('Tidak Ada Sanksi');
  await page.locator('#admin-note').fill('Pemeriksaan uji tidak valid');await page.locator('#save-review').click();await ok('Laporan Berhasil Disimpan');
  await page.waitForURL(/admin-daftar-laporan/);await row('report-rows','r-invalid').getByRole('link',{name:'Lihat'}).click();
  await expect(page.locator('#report-view')).toContainText('Pemeriksaan uji tidak valid');await expect(page.locator('#save-review')).toHaveCount(0);await expect(page.locator('#report-view input,#report-view textarea,#report-view select')).toHaveCount(0);
  await page.locator('#report-back').click();await page.waitForURL(/admin-daftar-laporan/);
  await go('/admin-detail-pengguna.html?id=903');await expect(page.locator('#user-detail .av8-field').filter({hasText:'Pelanggaran terbukti'})).toContainText('1');await shot('07-detail-pengguna');
  await row('history-rows','r-valid').getByRole('link',{name:'Lihat'}).click();await expect(page.locator('#report-view')).toContainText('Pemeriksaan uji valid');await shot('08-hasil-laporan');await page.locator('#report-back').click();await page.waitForURL(/admin-detail-pengguna/);
  await page.reload();await expect(row('history-rows','r-valid')).toContainText('Valid');
 });
 await check('Moderation approval, cancel withdraw, withdraw flagged and reactivate',async()=>{
  await nav('Moderasi Produk');await expect(row('product-rows','Buku Aktif Uji')).toContainText('Dilaporkan');await shot('09-moderasi-produk');
  await moderate('Buku Baru Uji','Setujui','Produk Berhasil Disetujui');await expect(row('product-rows','Buku Baru Uji')).toContainText('Aktif');
  await row('product-rows','Buku Aktif Uji').getByRole('button',{name:'Tarik',exact:true}).click();await expect(popup.locator('.mabar-popup-ok')).toHaveText('Tarik');await shot('10-popup-tarik');await popup.locator('.mabar-popup-cancel').click();await expect(row('product-rows','Buku Aktif Uji')).toContainText('Dilaporkan');
  await moderate('Buku Aktif Uji','Tarik','Produk Berhasil Ditarik');await expect(row('product-rows','Buku Aktif Uji')).toContainText('Ditarik');await moderate('Buku Aktif Uji','Aktifkan','Produk Berhasil Diaktifkan');
  await row('product-rows','Buku Aktif Uji').getByRole('link',{name:'Lihat'}).click();await expect(page.locator('#product-detail')).toContainText('Kendala COD');await expect(page.locator('#product-detail')).toContainText('Ditarik → Aktif');await shot('11-detail-produk');
 });
 await check('Mobile responsive page widths and screenshot',async()=>{
  await page.setViewportSize({width:390,height:844});
  for(const path of ['/admin-kelola-pengguna.html?tab=semua','/admin-detail-pengguna.html?id=903','/admin-daftar-laporan.html','/admin-detail-laporan.html?id=r-valid','/admin-moderasi-produk.html','/admin-detail-produk.html?id=p-live']){
   await go(path);await expect(page.locator('h1')).toBeVisible();await page.waitForFunction(()=>!document.body.innerText.includes('Memuat informasi pengguna…')&&!document.body.innerText.includes('Memuat laporan…')&&!document.body.innerText.includes('Memuat produk…'));
   const fits=await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2);
   expect(fits,path+' page horizontal overflow').toBeTruthy();
  }
  await go('/admin-kelola-pengguna.html?tab=semua');await expect(row('users-rows','Penjual Uji')).toBeVisible();await shot('12-mobile-pengguna');
 });
 await check('New product photo stays private and accessible to its owner',async()=>{
  const seller=await browser.newContext({viewport:{width:1440,height:900}});const p=await seller.newPage();
  try{await login(p,'seller@example.test');
   const photo=await p.evaluate(async()=>{const f=new FormData();f.set('nama','Produk Baru Foto Uji');f.set('kategori','Buku');f.set('harga','10000');f.set('kondisi','Bekas');f.set('deskripsi','Produk khusus pengujian');const raw=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP/0AAAAASUVORK5CYII='),c=>c.charCodeAt(0));f.set('foto',new File([raw],'test.png',{type:'image/png'}));const r=await fetch('/api/products',{method:'POST',body:f});const j=await r.json();return {status:r.status,data:j.data};});
   expect(photo.status).toBe(201);expect(photo.data.status).toBe('Baru');
   const anonymous=await ctx.request.get(base+photo.data.foto);expect(anonymous.status()).toBe(401);
   await p.goto(base+'/produk-saya.html');const card=p.locator('.my-product-row').filter({hasText:'Produk Baru Foto Uji'});await expect(card).toBeVisible();
   await expect(card.locator('img')).toHaveAttribute('src',/^blob:/);
   expect(await card.locator('img').evaluate(img=>img.complete&&img.naturalWidth>0)).toBeTruthy();
  }finally{await seller.close();}
 });
 await check('Student cannot access admin endpoint, sees actual product catalogue',async()=>{
  const student=await browser.newContext({viewport:{width:1440,height:900}});const p=await student.newPage();
  try{await login(p,'reporter@example.test');await expect(p.locator('#catalog-grid')).toContainText('Buku Aktif Uji');
   const response=await p.evaluate(async()=>{const r=await fetch('/api/admin/users');return r.status;});expect(response).toBe(403);
   await p.goto(base+'/admin-daftar-laporan.html');await p.waitForURL(/\/beranda\.html/);
  }finally{await student.close();}
 });
 await check('Profile photo default, upload, persistence, access control and reset',async()=>{
  const student=await browser.newContext({viewport:{width:390,height:844}});const p=await student.newPage();
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP/0AAAAASUVORK5CYII=','base64');
  const profile=()=>p.evaluate(async()=> (await (await fetch('/api/profile')).json()).user);
  const open=()=>p.locator('#btn-open-edit-profile').click();
  const submit=async()=>{await p.locator('#edit-profile-form [type=submit]').click();await expect(p.locator('dialog.mabar-popup[open] h2')).toHaveText('Berhasil');await p.locator('dialog.mabar-popup[open] .mabar-popup-ok').click();};
  try{
   await login(p,'reporter@example.test');await p.goto(base+'/profil.html');await expect(p.locator('#profile-name')).toHaveText('Pelapor Uji');
   expect((await profile()).foto_profil).toBe('/images/default-avatar.svg');
   await open();await expect(p.locator('#edit-avatar-preview')).toHaveAttribute('src','/images/default-avatar.svg');
   await p.locator('#input-edit-foto').setInputFiles({name:'bad.txt',mimeType:'text/plain',buffer:Buffer.from('invalid')});
   await expect(p.locator('dialog.mabar-popup[open] h2')).toHaveText('Perhatian');await p.locator('dialog.mabar-popup[open] .mabar-popup-ok').click();
   await p.locator('#input-edit-foto').setInputFiles({name:'avatar.png',mimeType:'image/png',buffer:png});await expect(p.locator('#edit-avatar-preview')).toHaveAttribute('src',/^blob:/);
   await p.screenshot({path:'browser-preview/13-edit-foto-profil.png',fullPage:true});
   await submit();const saved=(await profile()).foto_profil;expect(saved).toMatch(/^\/uploads\/profile-.*\.png$/);
   await expect(p.locator('#profile-avatar')).toHaveAttribute('src',/^blob:/);await expect(p.locator('.user-avatar-sm img')).toHaveAttribute('src',/^blob:/);
   expect((await ctx.request.get(base+saved)).status()).toBe(401);
   const other=await browser.newContext();const q=await other.newPage();try{await login(q,'seller@example.test');expect(await q.evaluate(async url=>(await fetch(url,{headers:{Authorization:'Bearer '+window.mabarSession.token}})).status,saved)).toBe(404);}finally{await other.close();}
   expect(await page.evaluate(async url=>(await fetch(url,{headers:{Authorization:'Bearer '+window.mabarSession.token}})).status,saved)).toBe(200);
   await p.reload();await expect(p.locator('#profile-avatar')).toHaveAttribute('src',/^blob:/);await expect.poll(()=>p.locator('#profile-avatar').evaluate(img=>img.complete&&img.naturalWidth>0)).toBeTruthy();
   await p.goto(base+'/login.html?logout=1');await login(p,'reporter@example.test');await p.goto(base+'/profil.html');await expect(p.locator('#profile-avatar')).toHaveAttribute('src',/^blob:/);
   await open();await submit();expect((await profile()).foto_profil).toBe(saved);
   await open();await p.locator('#btn-default-avatar').click();await submit();expect((await profile()).foto_profil).toBe('/images/default-avatar.svg');await expect(p.locator('#profile-avatar')).toHaveAttribute('src','/images/default-avatar.svg');
   expect(await p.evaluate(async url=>(await fetch(url,{headers:{Authorization:'Bearer '+window.mabarSession.token}})).status,saved)).toBe(404);
   await p.screenshot({path:'browser-preview/14-foto-profil-default.png',fullPage:true});
  }finally{await student.close();}
 });
 await check('No native browser dialogs or uncaught JS errors',async()=>{expect(nativeDialogs).toBe(0);expect(errors).toEqual([]);});
}catch(err){console.log('FAILED PAGE',page.url());console.log('PAGE TEXT',(await page.locator('body').innerText().catch(()=>'' )).slice(0,1000));console.log('JS ERRORS',errors);await shot('failure').catch(()=>{});throw err;}finally{await browser.close();}
