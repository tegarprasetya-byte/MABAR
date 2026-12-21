const orderId = new URLSearchParams(location.search).get('orderId');
const el = id => document.getElementById(id);
const lokasiInput=el('cod-lokasi'), waktuInput=el('cod-waktu'), catatanInput=el('cod-catatan'), chkSetuju=el('chk-penjual-setuju');
const primary=el('btn-kirim-jadwal'), requestButton=el('btn-request-cod-change'), chatButton=el('btn-cod-chat');
const dialog=el('modal-cod-change'), reason=el('cod-change-input'), reasonError=el('cod-change-error');
let order=null,isSeller=false,busy=false,action='',otherUserId=null;
const money=n=>'Rp'+Number(n||0).toLocaleString('id-ID');
function syncSummary(){
 el('sum-cod-lokasi').textContent=lokasiInput.value||'—';
 const t=waktuInput.value.split('T');el('sum-cod-tanggal').textContent=t[0]?t[0].split('-').reverse().join('-'):'—';el('sum-cod-jam').textContent=t[1]?t[1]+' WIB':'—';
}
function state(message,warning=false){el('cod-state').textContent=message;el('cod-state').dataset.state=warning?'warning':'normal';}
function render(){
 const o=order;
 const terminal=['Selesai','Dibatalkan'].includes(o.status);
 const paid=o.pembayaranStatus==='Terkonfirmasi';
 const change=o.status==='Menunggu Pembaruan Jadwal';
 const approved=o.penjualSetuju&&o.statusCod==='Disetujui';
 const pending=o.status==='Menunggu Persetujuan COD'&&o.statusCod==='Menunggu Persetujuan';
 const ready=approved&&paid&&o.status==='COD Disetujui';
 action='';primary.disabled=true;requestButton.hidden=true;
 chatButton.hidden=!otherUserId;chatButton.textContent=isSeller?'Chat Pembeli':'Chat Penjual';
 lokasiInput.disabled=waktuInput.disabled=catatanInput.disabled=terminal||isSeller||approved||busy;
 chkSetuju.checked=approved;chkSetuju.disabled=true;
 el('cod-change-note').hidden=!change;el('cod-change-reason').textContent=change?o.alasanPerubahan:'';
 el('cod-step').textContent=o.status==='Selesai'?'Transaksi selesai':o.status==='Dibatalkan'?'Pesanan dibatalkan':ready?'Langkah 4 dari 4: Pertemuan & konfirmasi':approved?'Langkah 3 dari 4: Pembayaran':'Langkah 2 dari 4: Jadwal COD';
 el('cod-payment-status').textContent=paid?'Pembayaran: Terkonfirmasi'+(o.paymentMode==='simulation'?' (simulasi)':''):terminal?'Pembayaran: Belum terkonfirmasi':approved?'Pembayaran: Menunggu pembayaran ke sistem':'Pembayaran: Menunggu persetujuan jadwal COD';
 const cancel=el('btn-cod-cancel-order');
 if(cancel){cancel.style.display=!isSeller&&o.bolehBatalkan&&!terminal?'':'none';cancel.disabled=busy;}
 if(terminal){
   state(o.status==='Selesai'?'Transaksi selesai.':'Pesanan dibatalkan.',o.status==='Dibatalkan');primary.textContent=o.status;
 }else if(ready){
   state(isSeller?'Pembayaran terkonfirmasi. Serahkan barang sesuai jadwal, lalu tunggu konfirmasi pembeli.':'Pembayaran terkonfirmasi. Temui penjual sesuai jadwal COD, lalu konfirmasi setelah barang diterima.');
   primary.textContent=isSeller?'Menunggu Konfirmasi Pembeli':'Barang Sudah Diterima';
   if(!isSeller){action='complete';primary.disabled=false;}
 }else if(approved){
   if(o.bolehBayar){
     const deadline=o.batasWaktu?' Batas pembayaran: '+new Date(o.batasWaktu).toLocaleString('id-ID',{timeZone:'Asia/Jakarta',dateStyle:'medium',timeStyle:'short'})+' WIB.':'';
     state((isSeller?'Jadwal disetujui. Tunggu pembayaran pembeli sebelum menyerahkan barang.':'Jadwal disetujui. Silakan bayar ke sistem sebelum melakukan COD.')+deadline);
     primary.textContent=isSeller?'Menunggu Pembayaran':'Lanjut ke Pembayaran';
     if(!isSeller){action='pay';primary.disabled=false;}
   }else{
     state('Jadwal disetujui, tetapi pembayaran belum dapat dilanjutkan. Hubungi Admin jika diperlukan.',true);primary.textContent='Pembayaran Tidak Tersedia';
   }
 }else if(change){
   state(isSeller?'Permintaan dikirim. Menunggu pembeli memperbarui jadwal.':'Penjual meminta perubahan. Baca alasan, lalu perbarui lokasi atau waktu.',true);
   primary.textContent=isSeller?'Menunggu Pembaruan Jadwal':'Perbarui Jadwal';
   if(!isSeller){action='schedule';primary.disabled=false;}
 }else if(isSeller){
   state(pending?'Pembeli mengajukan jadwal. Setujui atau ajukan perubahan sebelum pembayaran.':'Menunggu pembeli menentukan lokasi dan waktu COD.');
   primary.textContent=pending?'Setujui Jadwal':'Menunggu Pengajuan COD';
   if(pending){action='approve';primary.disabled=false;requestButton.hidden=false;}
 }else{
   state(pending?'Menunggu persetujuan penjual. Jadwal masih bisa diperbarui.':paid?'Pembayaran lama terkonfirmasi. Silakan ajukan jadwal COD.':'Tentukan lokasi dan waktu COD, lalu kirim ke penjual. Pembayaran belum dapat dilakukan.');
   primary.textContent=o.jadwalTerkirim?'Perbarui Jadwal':'Kirim Jadwal ke Penjual';action='schedule';primary.disabled=false;
 }
 primary.disabled=primary.disabled||busy;requestButton.disabled=busy;chatButton.disabled=busy;el('btn-cod-refresh').disabled=busy;
}
async function load(){
 if(!orderId){location.replace('/beranda.html');return;}
 try{
 const r=await fetch('/api/orders/'+encodeURIComponent(orderId)),d=await r.json();
 if(!r.ok||!d.success){await MabarUI.alert(d.message||'Pesanan tidak tersedia.');location.replace('/profil.html');return;}
 order=d.data;const me=window.mabarSession.user;
 if(!me||(me.id!==order.pembeliId&&me.id!==order.penjualId)){await MabarUI.alert('Pesanan ini tidak dapat diakses.');location.replace('/profil.html');return;}
 isSeller=me.id===order.penjualId;otherUserId=isSeller?order.pembeliId:order.penjualId;
 mabarProductImage(el('cod-foto'),order.fotoProduk);el('cod-nama').textContent=order.namaProduk;el('cod-penjual').textContent='Penjual: '+order.penjual;
 lokasiInput.value=order.lokasiCod||'';waktuInput.value=order.tanggalJamCod||'';catatanInput.value=order.catatanPenjual||'';
 let amounts=el('cod-amount-note');if(!amounts){amounts=document.createElement('p');amounts.id='cod-amount-note';amounts.className='helper-note';primary.before(amounts);}
 amounts.textContent='Harga barang: '+money(order.subtotalHarga??order.harga)+' • Biaya admin pembeli: '+money(order.biayaAdmin)+' • Total pembeli: '+money(order.totalHarga)+' • Penerimaan penjual: '+money(order.penjualTerima)+(order.paymentMode==='simulation'?' (simulasi; tidak ada dana yang ditransfer)':'');
 let cancel=el('btn-cod-cancel-order');if(!cancel){cancel=document.createElement('button');cancel.id='btn-cod-cancel-order';cancel.type='button';cancel.className='btn-report-red';cancel.textContent='Batalkan Pesanan';cancel.onclick=()=>changeOrder('cancel');primary.after(cancel);}
 syncSummary();render();
 }catch(_){state('Gagal memuat jadwal. Muat ulang halaman.',true);await MabarUI.alert('Gagal terhubung ke server.');}
}
async function submit(path,method,body,title){
 if(busy)return;busy=true;render();
 try{const r=await fetch('/api/orders/'+encodeURIComponent(orderId)+'/'+path,{method,...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});const d=await r.json();
 if(!r.ok||!d.success){await MabarUI.alert(d.message||'Tindakan gagal.');if(r.status===409)await load();return;}
 await MabarUI.success(path==='complete'?'Barang telah dikonfirmasi diterima. Transaksi selesai.':d.message||'Berhasil.',title);await load();
 }catch(_){await MabarUI.alert('Gagal terhubung ke server. Coba kembali.');}finally{busy=false;if(order)render();}
}
async function changeOrder(kind){
 if(busy)return;
 if(!await MabarUI.confirm(kind==='cancel'?'Batalkan pesanan ini?':'Pastikan barang sudah diterima dan sesuai. Selesaikan transaksi?'))return;
 await submit(kind,'PATCH',null,kind==='cancel'?'Pesanan dibatalkan':'Berhasil');
}
primary.addEventListener('click',async()=>{
 if(!order||busy||primary.disabled)return;
 if(action==='pay'){location.href='/pembayaran.html?orderId='+encodeURIComponent(orderId);return;}
 if(action==='complete'){await changeOrder('complete');return;}
 const approve=action==='approve';
 if(!approve&&action!=='schedule')return;
 if(!lokasiInput.value.trim()||!waktuInput.value){await MabarUI.alert('Lengkapi Jadwal Sebelum Kirim ke penjual.','warning','Jadwal Belum Lengkap');return;}
 if(approve&&!await MabarUI.confirm('Setujui lokasi dan waktu pertemuan yang diajukan pembeli?','Setujui Jadwal COD'))return;
 await submit('schedule','PUT',{lokasi:lokasiInput.value,tanggalJam:waktuInput.value,catatan:catatanInput.value,penjualSetuju:approve,revisiCod:order.revisiCod},approve?'Jadwal Disetujui':'Jadwal Berhasil Dikirim');
});
requestButton.onclick=()=>{if(busy||requestButton.hidden||!order)return;reason.value='';reasonError.textContent='';dialog.showModal();reason.focus();};
el('btn-cod-change-cancel').onclick=()=>dialog.close();
reason.oninput=()=>{reasonError.textContent='';};
el('btn-cod-change-send').onclick=async()=>{const value=reason.value.trim();if(!value||value.length>500){reasonError.textContent='Isi alasan perubahan (1–500 karakter).';reason.focus();return;}dialog.close();await submit('schedule/change-request','PATCH',{alasan:value,revisiCod:order.revisiCod},'Permintaan Berhasil dikirim');};
chatButton.onclick=async()=>{if(!otherUserId||busy)return;busy=true;render();try{const r=await fetch('/api/chats',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId:otherUserId})});const d=await r.json();if(!r.ok||!d.success){await MabarUI.alert(d.message);return;}location.href='/chat.html?open='+encodeURIComponent(d.data.id)+(order.productId?'&produk='+encodeURIComponent(order.productId):'');}catch(_){await MabarUI.alert('Gagal membuka chat.');}finally{busy=false;render();}};
el('btn-laporkan-masalah').onclick=()=>{if(!order)return;const q=new URLSearchParams({orderId});if(order.productId)q.set('productId',order.productId);location.href='/laporkan.html?'+q;};
el('btn-cod-refresh').onclick=async()=>{if(busy)return;busy=true;render();try{await load();}finally{busy=false;if(order)render();}};
lokasiInput.addEventListener('input',syncSummary);waktuInput.addEventListener('input',syncSummary);load();
