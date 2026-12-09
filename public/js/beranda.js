const catalogGrid = document.getElementById('catalog-grid');
const paginationRow = document.getElementById('pagination-row');
const searchForm = document.getElementById('search-form');
const searchInput = document.getElementById('search-keyword');

let allProducts = [];
let currentPage = 1;
const itemsPerPage = 6;

function formatRupiah(num) {
  return 'Rp ' + Number(num).toLocaleString('id-ID');
}

async function fetchProducts() {
  const params = new URLSearchParams();
  const q = searchInput.value.trim();
  if (q) params.set('q', q);

  const selectedCats = Array.from(document.querySelectorAll('input[name="kategori"]:checked')).map((el) => el.value);
  if (selectedCats.length) params.set('kategori', selectedCats.join(','));

  const selectedConds = Array.from(document.querySelectorAll('input[name="kondisi"]:checked')).map((el) => el.value);
  if (selectedConds.length) params.set('kondisi', selectedConds.join(','));

  const minHarga = document.getElementById('min-harga').value;
  const maxHarga = document.getElementById('max-harga').value;
  if (minHarga) params.set('minHarga', minHarga);
  if (maxHarga) params.set('maxHarga', maxHarga);

  const res = await fetch(`/api/products?${params.toString()}`);
  const result = await res.json();
  allProducts = (result.data || []).filter((p) => ['Aktif','Dilaporkan'].includes(p.status));
  currentPage = 1;
  renderCatalog();
}

function renderCatalog() {
  const start = (currentPage - 1) * itemsPerPage;
  const paginated = allProducts.slice(start, start + itemsPerPage);

  if (paginated.length === 0) {
    catalogGrid.innerHTML = '<p style="grid-column: 1/-1; font-weight: 600;">Barang tidak ditemukan.</p>';
    paginationRow.innerHTML = '';
    return;
  }

  catalogGrid.innerHTML = paginated
    .map(
      (item) => `
      <a href="/detail-produk.html?id=${item.id}" class="product-card">
        <img src="${item.foto}" alt="${esc(item.nama)}" class="product-card-img" />
        <div class="product-card-title">${esc(item.nama)}</div>
        <div class="product-card-price">${formatRupiah(item.harga)}</div>
        <div class="badge-row">
          <span class="tag-pill">${esc(item.kondisi)}</span>
          <span class="tag-pill">${esc(item.kategori)}</span>
          ${item.status==='Dilaporkan'?'<span class="tag-pill">Sedang ditinjau</span>':''}
        </div>
        <div class="product-card-seller">${esc(item.penjual)}</div>
      </a>
    `
    )
    .join('');

  const totalPages = Math.max(1, Math.ceil(allProducts.length / itemsPerPage));
  let buttonsHtml = `<button class="page-btn" onclick="changePage(${Math.max(1, currentPage - 1)})">&lt;</button>`;
  for (let i = 1; i <= totalPages; i++) {
    buttonsHtml += `<button class="page-btn ${i === currentPage ? 'active' : ''}" onclick="changePage(${i})">${i}</button>`;
  }
  buttonsHtml += `<button class="page-btn" onclick="changePage(${Math.min(totalPages, currentPage + 1)})">&gt;</button>`;
  paginationRow.innerHTML = buttonsHtml;
}

window.changePage = (page) => {
  currentPage = page;
  renderCatalog();
};

searchForm.addEventListener('submit', (e) => {
  e.preventDefault();
  fetchProducts();
});

document.getElementById('btn-apply-filter').addEventListener('click', fetchProducts);

document.getElementById('btn-reset-filter').addEventListener('click', () => {
  searchInput.value = '';
  document.getElementById('min-harga').value = '';
  document.getElementById('max-harga').value = '';
  document.querySelectorAll('.filter-card input[type="checkbox"]').forEach((cb) => (cb.checked = false));
  fetchProducts();
});

fetchProducts();