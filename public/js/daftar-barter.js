const appWrapper = document.getElementById('app-wrapper');
const listContainer = document.getElementById('barter-list-container');
const tabMasukBtn = document.getElementById('tab-masuk');
const tabTerkirimBtn = document.getElementById('tab-terkirim');

const modalAccepted = document.getElementById('modal-barter-accepted');
const modalRejected = document.getElementById('modal-barter-rejected');

let allBarters = [];
let activeTab = 'masuk';

async function loadBarters() {
  const res = await fetch('/api/barters');
  const result = await res.json();
  allBarters = result.data || [];
  renderTabsAndList();
}

function renderTabsAndList() {
  const masukList = allBarters.filter((b) => b.direction === 'masuk');
  const terkirimList = allBarters.filter((b) => b.direction === 'terkirim');

  tabMasukBtn.textContent = `Masuk (${masukList.length})`;
  tabTerkirimBtn.textContent =
    activeTab === 'terkirim' ? `Terkirim(${terkirimList.length})` : 'Terkirim';

  const currentList = activeTab === 'masuk' ? masukList : terkirimList;

  if (currentList.length === 0) {
    listContainer.textContent = 'Belum ada tawaran barter.';
    return;
  }

  listContainer.innerHTML = currentList
    .map((item) => {
      let actionColumnHtml = '';

      if (item.status === 'accepted') {
        actionColumnHtml = `
          ${
            `<button type="button" class="btn-barter-accept" onclick="openBarterCod('${item.id}')">Jadwal COD</button>`
          }
          <button type="button" class="btn-barter-chat" onclick="openChat(${item.penawarId})">Chat</button>
        `;
        if (item.cod?.penjualSetuju) actionColumnHtml += item.myConfirmed ? '<span>Menunggu pihak lain</span>' : `<button type="button" class="btn-barter-accept" onclick="completeBarter('${item.id}')">Barang diterima</button>`;
      } else if (item.status === 'completed') {
        actionColumnHtml = '<span>Barter Selesai</span>';
      } else if (item.status === 'rejected') {
        actionColumnHtml = `<div class="barter-rejected-label">Barter Ditolak</div>`;
      } else if (activeTab === 'terkirim') {
        actionColumnHtml = `
          <div style="font-size:13px; font-weight:700; color:#0F6B66; text-align:center;">Menunggu</div>
          <button type="button" class="btn-barter-chat" onclick="openChat(${item.penawarId})">Chat</button>
        `;
      } else {
        actionColumnHtml = `
          <button type="button" class="btn-barter-accept" onclick="respondOffer('${item.id}', 'accept')">Terima</button>
          <button type="button" class="btn-barter-reject" onclick="respondOffer('${item.id}', 'reject')">Tolak</button>
          <button type="button" class="btn-barter-chat" onclick="openChat(${item.penawarId})">Chat</button>
        `;
      }

      return `
        <article class="barter-offer-card">
          <div class="barter-proposer-col">
            <div class="barter-proposer-label">${activeTab === 'masuk' ? 'Penawar' : 'Pemilik'}</div>
            <div class="barter-avatar-circle" style="background-color: ${item.avatarBg || '#0F6B66'};">
              ${esc(item.initials)}
            </div>
            <div class="barter-proposer-name">${esc(item.penawar)}</div>
          </div>

          <div>
            <div class="barter-exchange-grid">
              <div>
                <div class="barter-col-heading">BARANG YANG DIINCAR</div>
                <div class="barter-mini-box">
                  <img src="${item.barangDiincar.foto}" alt="${esc(item.barangDiincar.nama)}" />
                  <div>
                    <div class="barter-mini-title">${esc(item.barangDiincar.nama)}</div>
                    <div class="barter-mini-meta">${esc(item.barangDiincar.hargaText)} . ${esc(item.barangDiincar.kondisi)}</div>
                  </div>
                </div>
              </div>

              <div class="barter-swap-arrows">
                <svg width="36" height="36" viewBox="0 0 36 36" fill="none">
                  <path d="M28 11H8M8 11L13 6M8 11L13 16" stroke="#000000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
                  <path d="M8 25H28M28 25L23 20M28 25L23 30" stroke="#000000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </div>

              <div>
                <div class="barter-col-heading">BARANG TAWARAN</div>
                <div class="barter-mini-box">
                  <img src="${item.barangTawaran.foto}" alt="${esc(item.barangTawaran.nama)}" />
                  <div>
                    <div class="barter-mini-title">${esc(item.barangTawaran.nama)}</div>
                    <div class="barter-mini-meta">${esc(item.barangTawaran.hargaText)} . ${esc(item.barangTawaran.kondisi)}</div>
                    ${
                      item.barangTawaran.tambahanUang
                        ? `<div class="barter-extra-cash">${item.barangTawaran.tambahanUang}</div>`
                        : ''
                    }
                  </div>
                </div>
              </div>

              <div class="barter-actions-stack">
                ${actionColumnHtml}
              </div>
            </div>

            <div class="barter-message-section">
              <div class="barter-message-title">PESAN</div>
              <div class="barter-message-box">${esc(item.pesan)}</div>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
}

tabMasukBtn.addEventListener('click', () => {
  activeTab = 'masuk';
  tabMasukBtn.classList.add('active');
  tabTerkirimBtn.classList.remove('active');
  renderTabsAndList();
});

tabTerkirimBtn.addEventListener('click', () => {
  activeTab = 'terkirim';
  tabTerkirimBtn.classList.add('active');
  tabMasukBtn.classList.remove('active');
  renderTabsAndList();
});

window.respondOffer = async (id, action) => {
  const res = await fetch(`/api/barters/${id}/respond`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action })
  });

  const result = await res.json();
  if (!res.ok) {
    await MabarUI.alert(result.message);
    return;
  }

  appWrapper.classList.add('blurred');
  if (action === 'accept') {
    modalAccepted.classList.add('active');
  } else {
    modalRejected.classList.add('active');
  }

  await loadBarters();
};

window.closeBarterModals = () => {
  appWrapper.classList.remove('blurred');
  modalAccepted.classList.remove('active');
  modalRejected.classList.remove('active');
};

window.openChat = async (userId) => {
  const res = await fetch('/api/chats', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId })
  });
  const result = await res.json();
  if (!res.ok) {
    await MabarUI.alert(result.message);
    return;
  }
  window.location.href = `/chat.html?open=${result.data.id}`;
};

loadBarters();
window.openBarterCod = (id) => {
  const b = allBarters.find(x => x.id === id);
  if (!b) return;
  const existing = document.getElementById('barter-cod-form');
  if (existing) existing.remove();
  const form = document.createElement('form');
  form.id = 'barter-cod-form';
  form.className = 'barter-offer-card';
  form.innerHTML = '<div><h3>Jadwal COD Barter</h3><p>Tambahan uang: ' + esc(b.barangTawaran.tambahanUang || 'Rp0') + '</p><label>Lokasi <input class="form-input" name="lokasi" required maxlength="150"></label><label>Waktu (WIB) <input class="form-input" type="datetime-local" name="tanggalJam" required></label><p id="barter-cod-status"></p><button class="btn-barter-accept" type="submit"></button> <button type="button" id="close-barter-cod">Tutup</button></div>';
  const owner = b.direction === 'masuk';
  form.elements.lokasi.value = b.cod?.lokasi || '';
  form.elements.tanggalJam.value = b.cod?.tanggalJam || '';
  form.elements.lokasi.readOnly = owner || !!b.cod?.penjualSetuju;
  form.elements.tanggalJam.readOnly = owner || !!b.cod?.penjualSetuju;
  const submit = form.querySelector('[type=submit]');
  submit.textContent = owner ? 'Setujui Jadwal' : 'Kirim Jadwal';
  submit.disabled = !!b.cod?.penjualSetuju || (owner && !b.cod);
  form.querySelector('#barter-cod-status').textContent = b.cod?.statusCod || 'Belum ada jadwal';
  form.querySelector('#close-barter-cod').onclick = () => form.remove();
  form.onsubmit = async e => {
    e.preventDefault();
    submit.disabled = true;
    try {
      const res = await fetch('/api/barters/' + encodeURIComponent(id) + '/cod', {method:'PUT', headers:{'Content-Type':'application/json'},body:JSON.stringify({lokasi:form.elements.lokasi.value,tanggalJam:form.elements.tanggalJam.value,penjualSetuju:owner})});
      const data = await res.json();
      await MabarUI.result(res,data);
      if (res.ok) { form.remove(); await loadBarters(); }
    } catch (_) { await MabarUI.alert('Gagal terhubung ke server.'); } finally { submit.disabled = false; }
  };
  listContainer.before(form);
  form.scrollIntoView({behavior:'smooth'});
};

window.completeBarter = async id => {
  if (!await MabarUI.confirm('Pastikan barang dan tambahan uang (jika ada) sudah diterima. Konfirmasi barter?')) return;
  try { const res = await fetch('/api/barters/' + encodeURIComponent(id) + '/complete', {method:'PATCH'}); const data = await res.json(); await MabarUI.result(res,data); if (res.ok) await loadBarters(); } catch (_) { await MabarUI.alert('Gagal terhubung ke server.'); }
};
