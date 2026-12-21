const appWrapper = document.getElementById('app-wrapper');
const trxListEl = document.getElementById('transaction-list');
const modalEditProfile = document.getElementById('modal-edit-profile');

let activeStatus = 'Semua';
let currentUser = {};
let resetFoto=false, previewUrl=null, saving=false;
const photoInput=document.getElementById('input-edit-foto');
const photoPreview=document.getElementById('edit-avatar-preview');
const defaultPhoto='/images/default-avatar.svg';
function clearPreview(){if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;photoInput.value='';resetFoto=false;}
photoInput.addEventListener('change',async()=>{
  if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;
  const file=photoInput.files[0];
  if(!file){mabarAvatar(photoPreview,resetFoto?defaultPhoto:currentUser.foto_profil);return;}
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024||!file.size){photoInput.value='';mabarAvatar(photoPreview,resetFoto?defaultPhoto:currentUser.foto_profil);await MabarUI.alert('Pilih gambar JPG, PNG, atau WEBP maksimal 5 MB.','warning');return;}
  resetFoto=false;photoPreview.dataset.avatarRequest=String(Number(photoPreview.dataset.avatarRequest||0)+1);previewUrl=URL.createObjectURL(file);photoPreview.src=previewUrl;
});
document.getElementById('btn-default-avatar').addEventListener('click',()=>{clearPreview();resetFoto=true;mabarAvatar(photoPreview,defaultPhoto);});

async function loadProfileData() {
  const res = await fetch(`/api/profile?status=${activeStatus}`);
  const result = await res.json();
  if (!res.ok || !result.success) throw new Error(result.message || 'Profil tidak dapat dimuat.');

  currentUser = result.user;
  mabarAvatar(document.getElementById('profile-avatar'), currentUser.foto_profil);
  mabarRefreshNavAvatar(currentUser);
  document.getElementById('profile-name').textContent = currentUser.nama;
  document.getElementById('profile-email').textContent = currentUser.email;
  document.getElementById('profile-npm').textContent = currentUser.npm;

  renderTransactions(result.transactions || []);
}

function renderTransactions(list) {
  if (list.length === 0) {
    trxListEl.innerHTML = '<p style="font-weight: 600; margin-top: 12px;">Belum ada riwayat transaksi.</p>';
    return;
  }

  trxListEl.innerHTML = list
    .map(
      (trx) => `
      <article class="trx-card">
        <div class="trx-card-top">
          <div class="trx-item-left">
            <img data-product-photo="${esc(trx.foto)}" alt="${esc(trx.namaProduk)}" class="trx-thumb" />
            <div>
              <strong style="font-size: 16px; display: block;">${esc(trx.namaProduk)}</strong>
              <div class="trx-meta-line">
                <span>👤</span>
                <span>${trx.isBuyer ? 'Pembelian dari ' + esc(trx.penjual) : 'Penjualan produkmu'}</span>
              </div>
              <div class="trx-meta-line">
                <span>📅</span>
                <span>${esc(trx.tanggalCod)}</span>
              </div>
            </div>
          </div>

          <div class="trx-price-right">
            <div class="amount">Rp${Number(trx.isBuyer ? (trx.totalHarga ?? trx.harga) : (trx.penjualTerima ?? trx.harga)).toLocaleString('id-ID')}</div>
            <div class="bought-date">${trx.isBuyer ? "Total pembeli" : "Penerimaan penjual"}${trx.paymentMode === "simulation" ? " (simulasi)" : ""}</div>
            <div class="bought-date">${esc(trx.tanggalBeli)}</div>
          </div>
        </div>

        <div class="trx-card-bottom">
          ${
            trx.status === 'Berjalan'
              ? `<span>${esc(trx.orderStatus==='COD Disetujui' && trx.paymentStatus==='Terkonfirmasi' ? 'Siap COD / Menunggu Konfirmasi' : trx.orderStatus)}${trx.paymentMode === 'simulation' ? ' • Simulasi' : ''}</span><a href="/jadwal-cod.html?orderId=${encodeURIComponent(trx.id)}" class="btn-trx-process">Lihat Pesanan</a>`
              : `<span class="badge-trx-done">${esc(trx.status)}${trx.paymentMode === 'simulation' ? ' • Simulasi' : ''}</span>`
          }
        </div>
      </article>
    `
    )
    .join('');
  trxListEl.querySelectorAll('[data-product-photo]').forEach(img=>mabarProductImage(img,img.dataset.productPhoto));
}

document.querySelectorAll('.history-pill-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.history-pill-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeStatus = btn.dataset.status;
    loadProfileData().catch(err=>MabarUI.alert(err.message));
  });
});

document.getElementById('btn-open-edit-profile').addEventListener('click', () => {
  if(!currentUser.id||saving)return;
  clearPreview();mabarAvatar(photoPreview,currentUser.foto_profil);
  document.getElementById('input-edit-nama').value = currentUser.nama || '';
  document.getElementById('input-edit-npm').value = currentUser.npm || '';
  document.getElementById('input-edit-email').value = currentUser.email || '';

  appWrapper.classList.add('blurred');
  modalEditProfile.classList.add('active');
});

modalEditProfile.addEventListener('click', (e) => {
  if (e.target === modalEditProfile && !saving) {
    clearPreview();
    appWrapper.classList.remove('blurred');
    modalEditProfile.classList.remove('active');
  }
});

document.getElementById('edit-profile-form').addEventListener('submit', async (e) => {
  e.preventDefault();if(saving)return;
  const form=e.currentTarget;
  const payload=new FormData();
  payload.set('nama',document.getElementById('input-edit-nama').value);
  payload.set('npm',document.getElementById('input-edit-npm').value);
  payload.set('email',document.getElementById('input-edit-email').value);
  if(photoInput.files[0])payload.set('fotoProfil',photoInput.files[0]);
  else if(resetFoto)payload.set('resetFoto','true');
  saving=true;form.querySelectorAll('input,button').forEach(el=>el.disabled=true);
  try{
    const res=await fetch('/api/profile',{method:'PUT',body:payload});
    const result=await res.json();
    if(!res.ok||!result.success)throw new Error(result.message||'Gagal menyimpan profil.');
    currentUser=result.user;
    window.mabarSession.save(window.mabarSession.token,{...window.mabarSession.user,...result.user});
    mabarRefreshNavAvatar(currentUser);
    const pillName=document.querySelector('.user-pill span:last-child');
    if(pillName)pillName.textContent=currentUser.nama;
    mabarAvatar(document.getElementById('profile-avatar'),currentUser.foto_profil);
    document.getElementById('profile-name').textContent=currentUser.nama;
    clearPreview();appWrapper.classList.remove('blurred');modalEditProfile.classList.remove('active');
    await MabarUI.success(result.message||'Profil berhasil diperbarui.');
  }catch(err){await MabarUI.alert(err.message||'Gagal menyimpan profil.');}
  finally{saving=false;form.querySelectorAll('input,button').forEach(el=>el.disabled=false);}
});
loadProfileData().catch(err=>MabarUI.alert(err.message));
