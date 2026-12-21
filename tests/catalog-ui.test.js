const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'../public');
const tick = () => new Promise(resolve => setImmediate(resolve));

test('Midnight Orange theme is loaded after legacy styles and preserves transaction page controls', () => {
  const pages = fs.readdirSync(root).filter(f=>f.endsWith('.html'));
  let checked = 0;
  for(const page of pages){
    const html = fs.readFileSync(path.join(root,page),'utf8');
    if(!html.includes('/css/style.css')) continue; // redirect-only page
    assert.ok(html.includes('family=Plus+Jakarta+Sans'),page);
    assert.ok(html.lastIndexOf('/css/modern-indigo.css') > html.lastIndexOf('/css/style.css'),page);
    for (const legacy of ['admin-v8.css','checkout-summary.css','cod-reschedule.css']) {
      if (html.includes(legacy)) assert.ok(html.indexOf(legacy)<html.indexOf('/css/modern-indigo.css'),page);
    }
    checked++;
  }
  assert.ok(checked >= 20);
  const cod=fs.readFileSync(path.join(root,'jadwal-cod.html'),'utf8');
  for(const id of ['btn-kirim-jadwal','btn-request-cod-change','cod-lokasi','cod-waktu','btn-cod-refresh']) assert.ok(cod.includes('id="'+id+'"'));
  assert.match(fs.readFileSync(path.join(root,'pesanan.html'),'utf8'),/id="btn-lanjut-jadwal"/);
  assert.match(fs.readFileSync(path.join(root,'pembayaran.html'),'utf8'),/id="payment-details" hidden/);
});

test('catalog renders actual items, preserves filter/pagination, and exposes an error retry', async () => {
  const elements=new Map(),requests=[],window={};
  function element(id){
    if(!elements.has(id))elements.set(id,{value:'',textContent:'',innerHTML:'',events:{},addEventListener(type,fn){this.events[type]=fn},querySelectorAll(){return[]},querySelector(){return element('retry')}});
    return elements.get(id);
  }
  let error=false;
  const products=Array.from({length:8},(_,i)=>({id:'p'+i,nama:i===0?'Laptop & Mouse':'Barang '+i,foto:'/uploads/photo.png',harga:10000+i,kondisi:'Bekas',kategori:'Elektronik',penjual:'Mahasiswa',status:'Aktif'}));
  const document={getElementById:element,querySelectorAll(selector){return selector==='input[name="kategori"]:checked'?[{value:'Elektronik'}]:[]}};
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const context=vm.createContext({document,window,URLSearchParams,encodeURIComponent,esc,mabarProductImage(){},fetch:async url=>{requests.push(url);return {ok:!error,json:async()=>error?{success:false}:{success:true,data:products}}}});
  vm.runInContext(fs.readFileSync(path.join(root,'js/beranda.js'),'utf8'),context);
  await tick();
  assert.match(element('catalog-grid').innerHTML,/Laptop &amp; Mouse/);
  assert.equal((element('catalog-grid').innerHTML.match(/class="product-card"/g)||[]).length,6);
  assert.equal(element('catalog-result-count').textContent,'8 barang');
  window.changePage(2);assert.equal((element('catalog-grid').innerHTML.match(/class="product-card"/g)||[]).length,2);
  element('search-keyword').value='laptop';
  await element('search-form').events.submit({preventDefault(){}});await tick();
  assert.match(requests.at(-1),/q=laptop&kategori=Elektronik/);
  error=true;await element('btn-apply-filter').events.click();await tick();
  assert.match(element('catalog-grid').innerHTML,/Coba lagi/);
  assert.equal(element('catalog-result-count').textContent,'Gagal memuat');
  error=false;await element('retry').events.click();await tick();
  assert.equal(element('catalog-result-count').textContent,'8 barang');
});
