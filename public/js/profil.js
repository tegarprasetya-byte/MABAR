const appWrapper = document.getElementById('app-wrapper');
const trxListEl = document.getElementById('transaction-list');
const modalEditProfile = document.getElementById('modal-edit-profile');

let activeStatus = 'Semua';
let currentUser = {};

async function loadProfileData() {
  const res = await fetch(`/api/profile?status=${activeStatus}`);
  const result = await res.json();
  if (!result.success) return;

  currentUser = result.user;
  document.getElementById('profile-avatar').src = currentUser.avatar;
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
              ? `<span>${esc(trx.orderStatus)}${trx.paymentMode === 'simulation' ? ' • Simulasi' : ''}</span><a href="/${trx.isBuyer && trx.orderStatus === 'Menunggu Pembayaran' ? 'pembayaran' : 'jadwal-cod'}.html?orderId=${encodeURIComponent(trx.id)}" class="btn-trx-process">Lihat Pesanan</a>`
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
    loadProfileData();
  });
});

document.getElementById('btn-open-edit-profile').addEventListener('click', () => {
  document.getElementById('input-edit-nama').value = currentUser.nama || '';
  document.getElementById('input-edit-npm').value = currentUser.npm || '';
  document.getElementById('input-edit-email').value = currentUser.email || '';

  appWrapper.classList.add('blurred');
  modalEditProfile.classList.add('active');
});

modalEditProfile.addEventListener('click', (e) => {
  if (e.target === modalEditProfile) {
    appWrapper.classList.remove('blurred');
    modalEditProfile.classList.remove('active');
  }
});

document.getElementById('edit-profile-form').addEventListener('submit', async (e) => {
  e.preventDefault();

  const payload = {
    nama: document.getElementById('input-edit-nama').value,
    npm: document.getElementById('input-edit-npm').value,
    email: document.getElementById('input-edit-email').value
  };

  const res = await fetch('/api/profile', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  const result = await res.json();
  if (!res.ok) {
    await MabarUI.alert(result.message);
    return;
  }
    if (result.user) {
    window.mabarSession.save(
      window.mabarSession.token,
      Object.assign({}, window.mabarSession.user, {
        nama: result.user.nama, npm: result.user.npm, email: result.user.email
      })
    );
    const pillAvatar = document.querySelector('.user-pill .user-avatar-sm');
    const pillName = document.querySelector('.user-pill span:last-child');
    if (pillAvatar) pillAvatar.textContent = result.user.nama.charAt(0).toUpperCase();
    if (pillName && pillName !== pillAvatar) pillName.textContent = result.user.nama;
  }

  appWrapper.classList.remove('blurred');
  modalEditProfile.classList.remove('active');
  await MabarUI.success(result.message || 'Profil berhasil diperbarui.');
  loadProfileData();
});

loadProfileData();