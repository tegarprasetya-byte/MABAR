const params = new URLSearchParams(window.location.search);
const targetId = params.get('targetId');
if (!targetId) window.location.href = '/beranda.html';
let selectedOfferedId = null;

async function initBarterPage() {
  // Muat produk target yang ingin dibarter
  const targetRes = await fetch(`/api/products/${targetId}`);
  const targetData = await targetRes.json();
  if (!targetData.success) {
    await MabarUI.alert(targetData.message);
    window.location.href = '/beranda.html';
    return;
  }
  if (targetData.success) {
    const t = targetData.data;
    document.getElementById('target-foto').src = t.foto;
    document.getElementById('target-nama').textContent = t.nama;
    document.getElementById('target-harga').textContent = 'Rp' + Number(t.harga).toLocaleString('id-ID');
    document.getElementById('target-kondisi').textContent = t.kondisi;
  }

  // Muat produk aktif milik user
  const mineRes = await fetch('/api/products?mine=true&status=Aktif');
  const mineData = await mineRes.json();
  const mineProducts = (mineData.data || []);

  const grid = document.getElementById('my-barter-products');
  if (mineProducts.length > 0) {
    selectedOfferedId = mineProducts[0].id;
  }

  grid.innerHTML =
    mineProducts
      .map(
        (item, idx) => `
      <div class="barter-item-card ${idx === 0 ? 'selected' : ''}" data-id="${item.id}">
        <img src="${item.foto}" alt="${esc(item.nama)}" />
        <div style="font-size: 13px; font-weight: 700;">${esc(item.nama)}</div>
        <div style="font-size: 13px; color: #374151;">Rp${Number(item.harga).toLocaleString('id-ID')}</div>
      </div>
    `
      )
      .join('') +
    `<a href="/tambah-produk.html" class="barter-add-card">Tambah Produk</a>`;

  document.querySelectorAll('.barter-item-card').forEach((card) => {
    card.addEventListener('click', () => {
      document.querySelectorAll('.barter-item-card').forEach((c) => c.classList.remove('selected'));
      card.classList.add('selected');
      selectedOfferedId = card.dataset.id;
    });
  });
}

document.getElementById('barter-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const tambahanUang = document.getElementById('tambahan-uang').value;
  const pesan = document.getElementById('pesan-pemilik').value;

  const res = await fetch('/api/barters', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      targetProductId: targetId,
      offeredProductId: selectedOfferedId,
      tambahanUang,
      pesan
    })
  });

  const result = await res.json();
  await MabarUI.result(res,result);
  if (result.success) {
    window.location.href = '/beranda.html';
  }
});

initBarterPage();