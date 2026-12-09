/* Admin prototype v8: all displayed records originate from authenticated MABAR API. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const page=document.body.dataset.adminPage;
const query=new URLSearchParams(location.search);
const id=query.get('id');
const e=v=>esc(v??'');
const date=v=>v?new Date(v).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'}):'Tidak tercatat';
const link=(path,key,value)=>'/'+path+'.html?'+new URLSearchParams({[key]:String(value)});
const money=v=>'Rp'+Number(v||0).toLocaleString('id-ID');
const badge=v=>'<span class="av8-badge" data-status="'+e(v)+'">'+e(v||'Tidak tercatat')+'</span>';
const empty=(id,n,msg)=>{$(id).innerHTML='<tr><td colspan="'+n+'" class="av8-empty">'+e(msg)+'</td></tr>';};
const btn=(url,label)=>'<a class="av8-button" href="'+e(url)+'">'+e(label)+'</a>';
const field=(label,value)=>'<div class="av8-field"><strong>'+e(label)+'</strong><div>'+e(value??'Tidak tercatat')+'</div></div>';
const reportUrl=(r,fromUser)=>link(r.statusLabel==='Menunggu'?'admin-tinjau-laporan':'admin-detail-laporan','id',r.id)+(fromUser?'&fromUser='+encodeURIComponent(fromUser):'');
async function api(path,options){
 const response=await fetch('/api/admin'+path,options);
 let result;try{result=await response.json();}catch(_){throw new Error('Respons server tidak dapat dibaca.');}
 if(!response.ok||!result.success){throw Object.assign(new Error(result.message||'Permintaan gagal.'),{status:response.status});}
 return result;
}
function error(err){return MabarUI.alert(err.message||'Gagal terhubung ke server.','error','Gagal');}
function listen(id,fn){const control=$(id);control.addEventListener(control.tagName==='SELECT'?'change':'input',fn);}
function image(img,path){
 if(typeof path!=='string'||!path){img.remove();return;}
 if(path.startsWith('/uploads/')){
  privateImage(path).then(url=>{if(!img.isConnected){URL.revokeObjectURL(url);return;}img.addEventListener('load',()=>URL.revokeObjectURL(url),{once:true});img.addEventListener('error',()=>URL.revokeObjectURL(url),{once:true});img.src=url;}).catch(()=>{img.alt='Gambar tidak dapat dimuat';});
 }else if(/^data:image\/(?:png|jpeg|webp|svg\+xml)[;,]/i.test(path)){img.src=path;}
 else{img.alt='Gambar tidak tersedia';}
}
async function users(){
 let rows=[],loaded=false;
 const render=()=>{
  const s=$('user-search').value.trim().toLowerCase(),status=$('user-status').value,verification=$('user-verification').value;
  const list=rows.filter(u=>(!status||u.accountStatus===status)&&(!verification||u.verification===verification)&&[u.nama,u.npm,u.email].some(v=>String(v).toLowerCase().includes(s)));
  if(!list.length){empty('users-rows',5,'Tidak ada pengguna yang sesuai.');return;}
  $('users-rows').innerHTML=list.map(u=>'<tr><td><strong>'+e(u.nama)+'</strong><small>'+e(u.npm)+'</small><small>'+e(u.email)+'</small></td><td>'+badge(u.verification)+'</td><td>'+badge(u.accountStatus)+'</td><td class="av8-center">'+e(u.violations)+'</td><td>'+btn(link('admin-detail-pengguna','id',u.id),'Lihat')+'</td></tr>').join('');
 };
 async function select(all){
  $('ktm-panel').hidden=all;$('users-panel').hidden=!all;$('tab-ktm').setAttribute('aria-selected',String(!all));$('tab-users').setAttribute('aria-selected',String(all));
  history.replaceState(null,'',location.pathname+(all?'?tab=semua':''));
  if(all){if(!loaded)empty('users-rows',5,'Memuat pengguna…');try{rows=(await api('/users')).data;loaded=true;render();}catch(err){empty('users-rows',5,err.message);await error(err);}}
 }
 $('tab-ktm').onclick=()=>select(false);$('tab-users').onclick=()=>select(true);['user-search','user-status','user-verification'].forEach(k=>listen(k,render));await select(query.get('tab')==='semua');
}
async function userDetail(){
 const u=(await api('/users/'+encodeURIComponent(id||''))).data;
 $('user-detail').innerHTML='<div class="av8-profile"><img class="av8-avatar" id="admin-user-avatar" alt="Foto profil" style="object-fit:cover" src="/images/default-avatar.svg"><div class="av8-profile-main">'+badge(u.verification)+'<h2>'+e(u.nama)+'</h2><p>NPM: '+e(u.npm)+'</p><p>'+e(u.email)+'</p></div><div>'+badge(u.accountStatus)+'</div></div><div class="av8-info-grid">'+field('Pelanggaran terbukti',u.violations)+field('Peran',u.role==='admin'?'Admin':'Mahasiswa')+field('Terdaftar',date(u.created_at))+(u.reject_reason?field('Alasan penolakan',u.reject_reason):'')+(u.accountStatus==='Dibatasi'?field('Dibatasi hingga',date(u.suspended_until)):'')+'</div>';
 mabarAvatar($('admin-user-avatar'),u.foto_profil);
 $('history-rows').innerHTML=u.history.map(r=>'<tr><td><strong>'+e(r.jenis)+'</strong><small>'+e(r.id)+'</small></td><td>'+e(date(r.created_at))+'</td><td>'+badge(r.statusLabel)+'</td><td>'+e(r.statusLabel==='Menunggu'?'Belum diputuskan':r.sanction)+'</td><td>'+btn(reportUrl(r,u.id),r.statusLabel==='Menunggu'?'Tinjau':'Lihat')+'</td></tr>').join('');
 if(!u.history.length)empty('history-rows',5,'Belum ada riwayat laporan terhadap pengguna ini.');
}
async function reports(){
 let rows=[];
 const render=()=>{
  const s=$('report-search').value.trim().toLowerCase(),status=$('report-status').value;
  const list=rows.filter(r=>(!status||r.statusLabel===status)&&[r.id,r.jenis,r.pelapor,r.terlapor,r.pelapor_npm,r.terlapor_npm,r.terkait].some(v=>String(v||'').toLowerCase().includes(s)));
  if(!list.length){empty('report-rows',6,'Tidak ada laporan yang sesuai.');return;}
  $('report-rows').innerHTML=list.map(r=>'<tr><td><strong>'+e(r.jenis)+'</strong><small>'+e(r.id)+'</small><small>'+e(r.terkait||'')+'</small></td><td>'+e(r.sumber||'Tidak tercatat')+'</td><td><strong>'+e(r.pelapor)+'</strong><small>'+e(r.terlapor||'Tidak tercatat')+'</small></td><td>'+e(date(r.created_at))+'</td><td>'+badge(r.statusLabel)+'</td><td>'+btn(reportUrl(r),r.statusLabel==='Menunggu'?'Tinjau':'Lihat')+'</td></tr>').join('');
 };
 empty('report-rows',6,'Memuat laporan…');['report-search','report-status'].forEach(k=>listen(k,render));rows=(await api('/reports')).data;render();
}
async function reportDetail(){
 if(!id){location.replace('/admin-daftar-laporan.html');return;}
 const r=(await api('/reports/'+encodeURIComponent(id))).data;
 const origin=query.get('fromUser'),fromProduct=query.get('fromProduct');
 if(origin&&String(r.reported_user_id)===origin)$('report-back').href=link('admin-detail-pengguna','id',origin);
 else if(fromProduct&&String(r.product_id)===fromProduct)$('report-back').href=link('admin-detail-produk','id',fromProduct);
 const reviewing=page==='report-review'&&r.statusLabel==='Menunggu';
 if(page==='report-review'&&!reviewing){location.replace(reportUrl(r,origin));return;}
 if(page==='report-result'&&r.statusLabel==='Menunggu'){location.replace(reportUrl(r,origin));return;}
 const evidence=r.buktiList||[];
 const info='<section class="av8-card av8-report-card"><h2>Laporan</h2><div class="av8-info-grid">'+field('ID laporan',r.id)+field('Jenis laporan',r.jenis)+field('Sumber laporan',r.sumber)+field('Tanggal laporan',date(r.created_at))+field('Pelapor',r.pelapor)+field('Terlapor',r.terlapor)+field('Produk / transaksi terkait',r.terkait)+field('ID terkait',r.order_id||r.product_id)+(r.order_status?field('Status transaksi',r.order_status):'')+'</div>'+field('Deskripsi',r.deskripsi)+'<h3>Bukti</h3><div class="av8-evidence">'+(evidence.length?evidence.map((_,i)=>'<img data-evidence="'+i+'" alt="Bukti laporan '+(i+1)+'">').join(''):'<p>Tidak ada bukti terlampir.</p>')+'</div></section>';
 let decision='<section class="av8-card av8-decision"><h2>Keputusan</h2>';
 if(reviewing){
  decision+='<form id="review-form"><fieldset><legend class="av8-sr-only">Keputusan laporan</legend><label class="av8-radio"><input type="radio" name="decision" value="valid"> Laporan valid</label><label class="av8-radio"><input type="radio" name="decision" value="invalid"> Laporan tidak valid</label></fieldset><label for="sanction">Sanksi</label><select id="sanction" disabled required><option value="">Pilih Sanksi</option><option>Peringatan</option><option>Tangguhkan Akun Sementara</option><option value="Tidak Ada Sanksi">Tidak Ada</option></select><label for="admin-note">Catatan Admin</label><textarea id="admin-note" rows="5" maxlength="2000" placeholder="Alasan keputusan" required></textarea><div class="av8-actions"><button class="btn-orange-shadow" id="save-review" type="submit" disabled>Simpan Keputusan</button></div></form>';
 }else{
  decision+=badge(r.statusLabel)+field('Hasil keputusan',r.statusLabel)+field('Sanksi',r.sanction)+field('Catatan Admin',r.adminNote||'Tidak tercatat pada data lama')+field('Waktu pemeriksaan',date(r.reviewed_at))+field('Admin pemeriksa',r.reviewer||'Tidak tercatat pada data lama');
 }
 $('report-view').innerHTML=info+decision+'</section>';
 document.querySelectorAll('[data-evidence]').forEach(img=>image(img,evidence[Number(img.dataset.evidence)]));
 if(!reviewing)return;
 const form=$('review-form'),sanction=$('sanction'),note=$('admin-note'),save=$('save-review');let busy=false;
 const selected=()=>form.querySelector('input[name=decision]:checked')?.value;
 function sync(){
  const d=selected();
  sanction.disabled=busy||d!=='valid';
  if(d==='invalid')sanction.value='Tidak Ada Sanksi';
  save.disabled=busy||!d||!note.value.trim()||(d==='valid'&&!sanction.value);
  form.querySelectorAll('.av8-radio').forEach(l=>l.classList.toggle('selected',l.querySelector('input').checked));
 }
 form.addEventListener('change',ev=>{if(ev.target.name==='decision'&&selected()==='valid')sanction.value='';sync();});note.addEventListener('input',sync);
 form.onsubmit=async ev=>{
  ev.preventDefault();sync();if(save.disabled||busy)return;
  const body={decision:selected(),sanction:sanction.value,adminNote:note.value.trim()};
  busy=true;sync();form.querySelectorAll('input,textarea').forEach(el=>el.disabled=true);
  try{const result=await api('/reports/'+encodeURIComponent(id)+'/decision',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    await MabarUI.success('','Laporan Berhasil Disimpan','Ok');location.href=$('report-back').href;
  }catch(err){await error(err);if(err.status===409){location.replace(link('admin-detail-laporan','id',id)+(origin?'&fromUser='+encodeURIComponent(origin):''));return;}busy=false;form.querySelectorAll('input,textarea').forEach(el=>el.disabled=false);sync();}
 };
 sync();
}
async function products(){
 let rows=[],busy=false;
 const actionFor={Baru:['approve','Setujui'],Aktif:['takedown','Tarik'],Dilaporkan:['takedown','Tarik'],Ditarik:['activate','Aktifkan']};
 function render(){
  const s=$('product-search').value.trim().toLowerCase(),status=$('product-status').value;
  const list=rows.filter(p=>(status==='history'?['Terjual','Direservasi'].includes(p.status):status?p.status===status:!!actionFor[p.status])&&[p.nama,p.penjual,p.kategori].some(v=>String(v||'').toLowerCase().includes(s)));
  if(!list.length){empty('product-rows',4,'Tidak ada produk yang sesuai.');return;}
  $('product-rows').innerHTML=list.map((p,i)=>'<tr><td><div class="av8-product"><img data-product-index="'+i+'" alt="Foto produk"><div><strong>'+e(p.nama)+'</strong><small>'+e(p.kategori)+'</small></div></div></td><td>'+e(p.penjual)+'</td><td>'+badge(p.status)+'</td><td><div class="av8-inline">'+btn(link('admin-detail-produk','id',p.id),'Lihat')+(actionFor[p.status]?'<button class="av8-action '+(p.status==='Ditarik'?'av8-activate':'')+'" data-action="'+actionFor[p.status][0]+'" data-index="'+i+'" '+(busy?'disabled':'')+'>'+actionFor[p.status][1]+'</button>':'')+'</div></td></tr>').join('');
  document.querySelectorAll('[data-product-index]').forEach(img=>image(img,list[Number(img.dataset.productIndex)].foto));
  document.querySelectorAll('[data-action]').forEach(button=>button.onclick=()=>moderate(list[Number(button.dataset.index)],button.dataset.action));
 }
 async function load(){rows=(await api('/products')).data;render();}
 async function moderate(p,action){
  if(busy)return;busy=true;render();
  const label=action==='approve'?'Setujui':action==='takedown'?'Tarik':'Aktifkan';
  try{
   const message=action==='activate'?'Pastikan produk telah diperiksa dan dinyatakan layak. Aktifkan kembali "'+p.nama+'"?':action==='takedown'?'Tarik "'+p.nama+'" dari katalog mahasiswa? Riwayat laporan dan transaksi tetap tersimpan.':'Setujui "'+p.nama+'" agar ditampilkan di katalog?';
   if(!await MabarUI.confirm(message,label+' Produk',label))return;
   const result=await api('/products/'+encodeURIComponent(p.id)+'/moderate',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,eligible:action==='activate'})});
   // Refresh directly from the committed API result before showing success.
   rows=rows.map(x=>x.id===p.id?{...x,status:result.data.status}:x);render();
   await MabarUI.success('',result.message,'Ok');
   try{await load();}catch(err){await error(err);}
  }catch(err){await error(err);if(err.status===409){try{await load();}catch(_){}}}finally{busy=false;render();}
 }
 empty('product-rows',4,'Memuat produk…');['product-search','product-status'].forEach(k=>listen(k,render));await load();
}
async function productDetail(){
 const p=(await api('/products/'+encodeURIComponent(id||''))).data;
 $('product-detail').innerHTML='<div class="av8-image-card"><img id="product-image" alt="'+e(p.nama)+'"></div><div><h2>'+e(p.nama)+'</h2><h3 class="av8-price">'+e(money(p.harga))+'</h3><div class="av8-inline">'+badge(p.status)+badge(p.kondisi)+badge(p.kategori)+'</div><section class="av8-card">'+field('Deskripsi',p.deskripsi||'Tidak ada deskripsi')+'</section><section class="av8-card">'+field('Penjual',p.penjual)+badge(p.seller_verification==='verified'?'Terverifikasi':'Belum Terverifikasi')+'</section><section class="av8-card"><h3>Laporan valid terkait produk</h3>'+(p.reports.length?p.reports.map(r=>'<div class="av8-history-line"><div><strong>'+e(r.jenis)+'</strong><small>'+e(r.id)+' · '+e(date(r.created_at))+'</small></div>'+btn(link('admin-detail-laporan','id',r.id)+'&fromProduct='+encodeURIComponent(p.id),'Lihat')+'</div>').join(''):'<p>Tidak ada laporan valid terkait produk.</p>')+'</section><section class="av8-card"><h3>Riwayat moderasi</h3>'+(p.history.length?p.history.map(h=>'<div class="av8-history-line"><div>'+e(h.previous_status)+' → '+e(h.next_status)+'<small>'+e(h.admin||'Tidak tercatat')+' · '+e(date(h.created_at))+'</small></div></div>').join(''):'<p>Belum ada riwayat moderasi yang tercatat.</p>')+'</section></div>';
 image($('product-image'),p.foto);
}
const jobs={users,'user-detail':userDetail,reports,'report-review':reportDetail,'report-result':reportDetail,products,'product-detail':productDetail};
if(jobs[page])jobs[page]().catch(err=>{
 for(const k of ['user-detail','report-view','product-detail'])if($(k))$(k).textContent=err.message;
 if(page==='reports')empty('report-rows',6,err.message);
 if(page==='products')empty('product-rows',4,err.message);
 error(err);
});
})();
