const orderId = new URLSearchParams(location.search).get('orderId');
const byId = id => document.getElementById(id);
if (orderId) byId('payment-back').href = '/jadwal-cod.html?orderId=' + encodeURIComponent(orderId);
const tabButtons = document.querySelectorAll('.payment-tab-btn');
const buktiInput = byId('bukti-bayar-input');
const buttons = [byId('btn-submit-qris'),byId('btn-submit-bank')];
let activeMethod = 'QRIS', options = {}, order = null, proof = null, submitting = false;
const rupiah = n => 'Rp' + Number(n || 0).toLocaleString('id-ID');
function available(method) {
  return Boolean(order && order.bolehBayar && order.penjualSetuju && order.statusCod === 'Disetujui' &&
    order.status === 'Menunggu Pembayaran' && order.pembayaranStatus !== 'Terkonfirmasi' &&
    order.pembeliId === window.mabarSession.user?.id && options.simulation && ['QRIS','Transfer Bank'].includes(method));
}
function syncButtons() {
  buttons[0].disabled = submitting || !available('QRIS');
  buttons[1].disabled = submitting || !available('Transfer Bank');
  byId('btn-generate-proof').hidden = !options.simulation || !available(activeMethod);
  byId('btn-generate-proof').disabled = submitting;
  buktiInput.disabled = submitting;
  buttons.forEach(b => b.textContent = submitting ? 'Mengirim…' : 'Kirim Bukti');
}
function setProof(file) {
  proof = file;
  document.querySelectorAll('.proof-label').forEach(el => el.textContent = file ? file.name : 'Unggah Bukti Bayar');
  byId('proof-status').textContent = file ? 'Bukti siap dikirim: ' + file.name : 'Bukti gambar JPG, PNG, atau WEBP, maksimal 5 MB.';
}
async function loadOrder() {
  if (!orderId) { location.replace('/beranda.html'); return; }
  try {
    const res = await fetch('/api/orders/' + encodeURIComponent(orderId));
    const result = await res.json();
    if (!res.ok || !result.success) { byId('payment-mode-note').textContent = result.message || 'Pesanan tidak tersedia.'; return; }
    const o = result.data; order = o;
    options = o.paymentOptions || {};
    if (!o.bolehBayar || !o.penjualSetuju || o.statusCod !== 'Disetujui' || o.pembeliId !== window.mabarSession.user?.id) {
      location.replace('/jadwal-cod.html?orderId=' + encodeURIComponent(orderId)); return;
    }
    byId('payment-details').hidden = !options.simulation;
    byId('payment-mode-note').textContent = options.simulation ? 'MODE SIMULASI — tidak ada transfer uang. Buat atau unggah gambar bukti uji, lalu kirim untuk divalidasi otomatis oleh sistem.' : 'Pembayaran nyata belum tersedia. Jangan transfer dana. Hubungi Admin jika diperlukan.';
    byId('bank-name').textContent = options.bankName || 'Bank belum tersedia';
    byId('display-rekening').textContent = options.simulation ? 'DEMO — bukan rekening' : options.bankAccount || 'Belum dikonfigurasi';
    byId('qris-owner').textContent = options.simulation ? 'MABAR • Simulasi' : 'MABAR Official';
    byId('bank-owner').textContent = options.simulation ? 'MABAR • Simulasi' : 'MABAR Official';
    const qr = byId('qris-image');
    if (options.simulation) { qr.hidden = true; byId('qris-unavailable').hidden=false; byId('qris-unavailable').innerHTML='<svg viewBox="0 0 100 100" fill="none" aria-hidden="true"><rect x="9" y="9" width="30" height="30" rx="2" stroke-width="5"/><rect x="61" y="9" width="30" height="30" rx="2" stroke-width="5"/><rect x="9" y="61" width="30" height="30" rx="2" stroke-width="5"/><path d="M20 20H28V28H20Z M72 20H80V28H72Z M20 72H28V80H20Z" stroke-width="5"/><path d="M50 48h40M50 61h40M50 74h40M50 87h40" stroke-width="5"/><path d="M6 94L94 6" stroke="#B91C1C" stroke-width="8"/></svg><span>QRIS SIMULASI<br>Tidak dapat dipindai</span>'; }
    mabarProductImage(byId('pay-foto'),o.fotoProduk);
    byId('pay-nama').textContent = o.namaProduk;
    byId('pay-penjual').textContent = 'Penjual : ' + o.penjual;
    byId('pay-harga').textContent = rupiah(o.subtotalHarga ?? o.harga);
    byId('pay-admin-fee').textContent = rupiah(o.biayaAdmin);
    byId('pay-serah-terima').textContent = o.lokasiCod;
    byId('pay-cod-time').textContent = (o.tanggalJamCod || '').replace('T',' ') + ' WIB';
    byId('pay-total').textContent = rupiah(o.totalHarga);
    byId('pay-fee').textContent = o.biayaPenjualLama > 0 ? 'Pesanan lama: nominal dan potongan sebelumnya tetap berlaku.' : 'Biaya admin ditambahkan ke total pembeli. Penjual menerima ' + rupiah(o.penjualTerima) + (options.simulation ? ' (simulasi).' : '.');
    syncButtons();
  } catch (_) { byId('payment-mode-note').textContent = 'Gagal memuat pesanan. Muat ulang halaman.'; }
}
tabButtons.forEach(btn => btn.addEventListener('click', () => {
  if (submitting) return;
  tabButtons.forEach(b => b.classList.remove('active'));
  btn.classList.add('active'); activeMethod = btn.dataset.method;
  byId('panel-qris').classList.toggle('hidden',activeMethod !== 'QRIS');
  byId('panel-bank').classList.toggle('hidden',activeMethod === 'QRIS');
  buktiInput.value = ''; setProof(null); syncButtons();
}));
for(const id of ['btn-proof-qris','btn-proof-bank']) byId(id).addEventListener('click',()=>{ if(available(activeMethod)&&!submitting)buktiInput.click(); });
buktiInput.addEventListener('change',()=>{
  const f=buktiInput.files[0]; if(!f)return;
  if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>5*1024*1024||!f.size){buktiInput.value='';setProof(null);MabarUI.alert('Pilih JPG, PNG, atau WEBP maksimal 5 MB.');return;}
  setProof(f);
});
byId('btn-generate-proof').addEventListener('click',()=>{
  if(!options.simulation||!available(activeMethod)||submitting)return;
  const method=activeMethod;
  const canvas=document.createElement('canvas');canvas.width=800;canvas.height=440;
  const ctx=canvas.getContext('2d'); if(!ctx){MabarUI.alert('Tidak dapat membuat gambar. Unggah gambar uji.');return;}
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,800,440);
  ctx.fillStyle='#5BC0BE';ctx.fillRect(0,0,800,88);
  ctx.fillStyle='#ffffff';ctx.font='bold 32px sans-serif';ctx.fillText('MABAR — BUKTI SIMULASI',32,55);
  ctx.fillStyle='#0B132B';ctx.font='24px sans-serif';
  ctx.fillText('Metode: '+method,32,145);
  ctx.fillText('Pesanan: '+order.id,32,195,736);
  ctx.fillText('Nominal uji: '+rupiah(order.totalHarga),32,245);
  ctx.fillText('TIDAK ADA DANA YANG DITRANSFER',32,330,736);
  ctx.fillText('Hanya untuk pengujian alur MABAR',32,380);
  canvas.toBlob(blob=>{if(blob&&method===activeMethod&&!submitting){buktiInput.value='';setProof(new File([blob],'bukti-simulasi.png',{type:'image/png'}));}},'image/png');
});
async function submitPaymentAndContinue(){
 if(submitting||!available(activeMethod))return;
 if(!proof){MabarUI.alert('Unggah Bukti Terlebih Dahulu','error','Gagal');return;}
 submitting=true;syncButtons();
 try{
  const data=new FormData();data.append('metode',activeMethod);data.append('buktiBayar',proof);
  const res=await fetch('/api/orders/'+encodeURIComponent(orderId)+'/payment',{method:'PUT',body:data});
  const result=await res.json();
  if(!res.ok||!result.success){await MabarUI.alert(result.message||'Bukti gagal dikirim.');if(res.status===409)await loadOrder();return;}
  await MabarUI.success('Pembayaran simulasi berhasil. Lakukan COD sesuai jadwal yang disepakati.','Pembayaran Berhasil','Lihat Jadwal COD');
  location.href='/jadwal-cod.html?orderId='+encodeURIComponent(orderId);
 }catch(_){MabarUI.alert('Gagal terhubung ke server. Coba kembali.');}finally{submitting=false;syncButtons();}
}
buttons.forEach(b=>b.addEventListener('click',submitPaymentAndContinue));
loadOrder();
