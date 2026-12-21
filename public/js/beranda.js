const catalogGrid = document.getElementById('catalog-grid');
const paginationRow = document.getElementById('pagination-row');
const searchForm = document.getElementById('search-form');
const searchInput = document.getElementById('search-keyword');
const resultCount = document.getElementById('catalog-result-count');

let allProducts = [];
let currentPage = 1;
let requestVersion = 0;
const itemsPerPage = 6;

function formatRupiah(num) {
  return 'Rp ' + Number(num).toLocaleString('id-ID');
}

async function fetchProducts() {
  const version = ++requestVersion;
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

  resultCount.textContent = 'Memuat barang…';
  try {
    const res = await fetch(`/api/products?${params.toString()}`);
    const result = await res.json();
    if (version !== requestVersion) return;
    if (!res.ok || !result.success || !Array.isArray(result.data)) throw new Error('Tidak dapat memuat katalog.');
    allProducts = result.data.filter((p) => ['Aktif','Dilaporkan'].includes(p.status));
    currentPage = 1;
    renderCatalog();
  } catch (_) {
    if (version !== requestVersion) return;
    resultCount.textContent = 'Gagal memuat';
    catalogGrid.innerHTML = '<div class="catalog-empty"><h3>Katalog belum dapat dimuat.</h3><p>Periksa koneksi lalu coba lagi.</p><button type="button" class="catalog-retry">Coba lagi</button></div>';
    catalogGrid.querySelector('.catalog-retry').addEventListener('click', fetchProducts);
    paginationRow.innerHTML = '';
  }
}

function renderCatalog() {
  const start = (currentPage - 1) * itemsPerPage;
  const paginated = allProducts.slice(start, start + itemsPerPage);
  resultCount.textContent = allProducts.length + ' barang';

  if (paginated.length === 0) {
    catalogGrid.innerHTML = '<div class="catalog-empty"><h3>Barang tidak ditemukan.</h3><p>Coba kata kunci atau filter yang berbeda.</p></div>';
    paginationRow.innerHTML = '';
    return;
  }

  catalogGrid.innerHTML = paginated
    .map(
      (item) => `
      <a href="/detail-produk.html?id=${encodeURIComponent(item.id)}" class="product-card">
        <div class="product-card-photo">
          <img data-product-photo="${esc(item.foto)}" alt="${esc(item.nama)}" class="product-card-img" loading="lazy" />
          <span class="product-condition" data-condition="${esc(item.kondisi)}">${esc(item.kondisi)}</span>
        </div>
        <div class="product-card-info">
          <div class="product-card-category">${esc(item.kategori)}</div>
          <div class="product-card-title">${esc(item.nama)}</div>
          <div class="product-card-price">${formatRupiah(item.harga)}</div>
          ${item.status==='Dilaporkan'?'<span class="product-review-status">Sedang ditinjau</span>':''}
          <div class="product-card-seller">${esc(item.penjual)}</div>
        </div>
      </a>
    `
    )
    .join('');
  catalogGrid.querySelectorAll('[data-product-photo]').forEach(img => mabarProductImage(img, img.dataset.productPhoto));

  const totalPages = Math.max(1, Math.ceil(allProducts.length / itemsPerPage));
  let buttonsHtml = `<button class="page-btn" aria-label="Halaman sebelumnya" ${currentPage===1?'disabled':''} onclick="changePage(${Math.max(1, currentPage - 1)})">&lt;</button>`;
  for (let i = 1; i <= totalPages; i++) {
    buttonsHtml += `<button class="page-btn ${i === currentPage ? 'active' : ''}" ${i === currentPage ? 'aria-current="page"' : ''} onclick="changePage(${i})">${i}</button>`;
  }
  buttonsHtml += `<button class="page-btn" aria-label="Halaman berikutnya" ${currentPage===totalPages?'disabled':''} onclick="changePage(${Math.min(totalPages, currentPage + 1)})">&gt;</button>`;
  paginationRow.innerHTML = buttonsHtml;
}

window.changePage = (page) => {
  currentPage = Math.min(Math.max(1, page), Math.max(1, Math.ceil(allProducts.length / itemsPerPage)));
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