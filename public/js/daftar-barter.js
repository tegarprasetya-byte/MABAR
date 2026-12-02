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
    listContainer.innerHTML = '';
    return;
  }

  listContainer.innerHTML = currentList
    .map((item) => {
      let actionColumnHtml = '';

      if (item.status === 'accepted') {
        actionColumnHtml = `
          ${
            activeTab === 'terkirim'
              ? `<a href="/pesanan.html?productId=${item.targetProductId}" class="btn-barter-accept" style="display:flex; align-items:center; justify-content:center; text-decoration:none;">Pesanan</a>`
              : `<div style="font-size:13px; font-weight:700; color:#0F6B66; text-align:center;">Barter Diterima</div>`
          }
          <button type="button" class="btn-barter-chat" onclick="openChat(${item.penawarId})">Chat</button>
        `;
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
            <div class="barter-proposer-prodi">${esc(item.prodi)}</div>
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
    alert(result.message);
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
    alert(result.message);
    return;
  }
  window.location.href = `/chat.html?open=${result.data.id}`;
};

loadBarters();