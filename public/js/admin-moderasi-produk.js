const appWrapper = document.getElementById('app-wrapper');
const tbody = document.getElementById('mod-products-body');
const searchInput = document.getElementById('mod-search-input');
const statusSelect = document.getElementById('mod-status-select');

const toastBanner = document.getElementById('mod-toast-banner');
const toastIcon = document.getElementById('mod-toast-icon');
const toastText = document.getElementById('mod-toast-text');

const modalView = document.getElementById('modal-view-product');
let productsCache = [];
let toastTimer = null;

async function loadModerationProducts() {
  const search = encodeURIComponent(searchInput.value);
  const status = encodeURIComponent(statusSelect.value);

  const res = await fetch(`/api/admin/products?search=${search}&status=${status}`);
  const result = await res.json();
  productsCache = result.data || [];

  tbody.innerHTML = productsCache
    .map((p) => {
      const statusBadgeClass =
        p.status === 'Dilaporkan' ? 'status-pill-orange' : 'status-pill-mint';
      const isSetujui = p.buttonMode === 'Setujui';

      return `
        <tr>
          <td>
            <div class="mod-product-cell">
              <img src="${p.foto}" alt="${esc(p.nama)}" class="mod-product-thumb" />
              <div>
                <div style="font-weight: 700; font-size: 16px;">${esc(p.nama)}</div>
                <div style="font-size: 14px; color: #374151; margin-top: 2px;">${esc(p.kategori)}</div>
              </div>
            </div>
          </td>
          <td style="font-weight: 700;">${esc(p.penjual)}</td>
          <td><span class="${statusBadgeClass}">${p.status}</span></td>
          <td>
            <div class="mod-action-group">
              <button type="button" class="btn-mod-view" onclick="openProductPreview('${p.id}')">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                  <circle cx="12" cy="12" r="3"></circle>
                </svg>
                <span>Lihat</span>
              </button>

              ${
                isSetujui
                  ? `<button type="button" class="btn-mod-setujui" onclick="moderateItem('${p.id}', 'approve')">Setujui</button>`
                  : `<button type="button" class="btn-mod-tarik" onclick="moderateItem('${p.id}', 'takedown')">Tarik</button>`
              }
            </div>
          </td>
        </tr>
      `;
    })
    .join('');
}

function showAdminToast(type, message) {
  if (type === 'takedown') {
    toastIcon.innerHTML = `
      <svg width="28" height="28" viewBox="0 0 24 24" fill="#000000">
        <path d="M3 6h18v2H3V6zm2 3h14l-1.2 12.2c-.1.9-.9 1.8-1.8 1.8H8c-.9 0-1.7-.9-1.8-1.8L5 9zm4-6h6v2H9V3z"/>
      </svg>
    `;
  } else {
    toastIcon.innerHTML = `
      <svg width="30" height="30" viewBox="0 0 32 32" fill="none">
        <rect width="32" height="32" rx="6" fill="#FFFFFF"/>
        <path d="M9 16.5L14 21.5L23.5 11.5" stroke="#0F6B66" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `;
  }

  toastText.textContent = message;
  toastBanner.classList.add('active');

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastBanner.classList.remove('active');
  }, 3200);
}

window.moderateItem = async (id, action) => {
  const res = await fetch(`/api/admin/products/${id}/moderate`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action })
  });

  const result = await res.json();
  if (!res.ok) {
    await MabarUI.alert(result.message);
    return;
  }

  await MabarUI.alert(result.message, action === 'takedown' ? 'warning' : 'success', action === 'takedown' ? 'Produk ditarik' : 'Produk disetujui');
  await loadModerationProducts();
};

window.openProductPreview = (id) => {
  const prod = productsCache.find((p) => p.id === id);
  if (!prod) return;

  document.getElementById('view-prod-img').src = prod.foto;
  document.getElementById('view-prod-name').textContent = prod.nama;
  document.getElementById('view-prod-seller').textContent = `Penjual: ${esc(prod.penjual)} (${esc(prod.kategori)})`;
  document.getElementById('view-prod-price').textContent = 'Rp' + Number(prod.harga).toLocaleString('id-ID');
  document.getElementById('view-prod-desc').textContent = prod.deskripsi;

  appWrapper.classList.add('blurred');
  modalView.classList.add('active');
};

document.getElementById('btn-close-view-prod').addEventListener('click', () => {
  appWrapper.classList.remove('blurred');
  modalView.classList.remove('active');
});

searchInput.addEventListener('input', loadModerationProducts);
statusSelect.addEventListener('change', loadModerationProducts);

loadModerationProducts();