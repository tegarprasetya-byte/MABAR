const appWrapper = document.getElementById('app-wrapper');
const listContainer = document.getElementById('my-products-list');
const modalDelete = document.getElementById('modal-delete');

let activeTab = 'Semua';
let deleteTargetId = null;

async function loadMyProducts() {
  const res = await fetch(`/api/products?mine=true&status=${activeTab}`);
  const result = await res.json();
  const products = result.data || [];

  if (products.length === 0) {
    listContainer.innerHTML = '<p style="padding: 24px 0; font-weight: 600;">Belum ada produk pada kategori ini.</p>';
    return;
  }

  listContainer.innerHTML = products
    .map(
      (item) => `
      <div class="my-product-row">
        <div class="my-product-left">
          <img data-product-photo="${esc(item.foto)}" alt="${esc(item.nama)}" class="my-product-thumb" />
          <div class="my-product-meta">
            <h3>${esc(item.nama)}</h3>
            <div class="price">Rp ${Number(item.harga).toLocaleString('id-ID')}</div>
            <div class="sub">${esc(item.kategori)} . ${esc(item.kondisi)}</div>
          </div>
        </div>

        <div class="my-product-right">
          <span class="status-badge" data-status="${esc(item.status)}">${esc(item.status)}</span>
          ${['Aktif','Baru'].includes(item.status) ? `<a href="/ubah-produk.html?id=${item.id}" class="btn-row-outline">✎ Ubah</a>` : ''}
          ${
            item.status === 'Aktif'
              ? `<button type="button" class="btn-row-outline" onclick="toggleStatus('${item.id}')">✓ Tandai Terjual</button>`
              : ''
          }
          <button type="button" class="btn-row-delete" onclick="openDeleteModal('${item.id}')">🗑 Hapus</button>
        </div>
      </div>
    `
    )
    .join('');
  listContainer.querySelectorAll('[data-product-photo]').forEach(img=>mabarProductImage(img,img.dataset.productPhoto));
}

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeTab = btn.dataset.tab;
    loadMyProducts();
  });
});

window.toggleStatus = async (id) => {
  const res = await fetch(`/api/products/${id}/status`, { method: 'PATCH' });
  await MabarUI.result(res,await res.json());
  loadMyProducts();
};

window.openDeleteModal = (id) => {
  deleteTargetId = id;
  appWrapper.classList.add('blurred');
  modalDelete.classList.add('active');
};

function closeDeleteModal() {
  deleteTargetId = null;
  appWrapper.classList.remove('blurred');
  modalDelete.classList.remove('active');
}

document.getElementById('btn-cancel-delete').addEventListener('click', closeDeleteModal);

document.getElementById('btn-confirm-delete').addEventListener('click', async () => {
  if (!deleteTargetId) return;
  const res = await fetch(`/api/products/${deleteTargetId}`, { method: 'DELETE' });
  const result = await res.json();
  await MabarUI.result(res,result);
  if (!res.ok) return;
  closeDeleteModal();
  loadMyProducts();
});

loadMyProducts();