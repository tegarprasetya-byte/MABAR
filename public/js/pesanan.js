const params = new URLSearchParams(window.location.search);
const productId = params.get('productId');
if (!productId) window.location.href = '/beranda.html';

const serahTerimaInput = document.getElementById('input-serah-terima');
const summarySerahTerima = document.getElementById('summary-serah-terima');

async function loadOrderProduct() {
  const res = await fetch(`/api/products/${productId}`);
  const result = await res.json();
  if (!result.success) {
    alert(result.message);
    window.location.href = '/beranda.html';
    return;
  }

  const p = result.data;
  if (p.isMine || p.status !== 'Aktif') { alert('Produk tidak tersedia untuk dibeli.'); location.replace('/beranda.html'); return; }
  const formattedPrice = 'Rp' + Number(p.harga).toLocaleString('id-ID');
  document.getElementById('order-foto').src = p.foto;
  document.getElementById('order-harga').textContent = formattedPrice;
  document.getElementById('order-desc').textContent = p.deskripsi.split('\n')[0] || 'Tidak ada deskripsi';
  document.getElementById('summary-harga').textContent = formattedPrice;
  document.getElementById('summary-total').textContent = formattedPrice;
}

serahTerimaInput.addEventListener('input', () => {
  summarySerahTerima.textContent = serahTerimaInput.value.trim() || 'Area Kampus';
});

document.getElementById('btn-lanjut-bayar').addEventListener('click', async () => {
  const res = await fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      productId,
      serahTerima: serahTerimaInput.value
    })
  });

  const result = await res.json();
  if (!res.ok) {
    alert(result.message);
    return;
  }

  window.location.href = `/pembayaran.html?orderId=${result.data.id}`;
});

document.getElementById('btn-batal-pesanan').addEventListener('click', () => {
  window.location.href = `/detail-produk.html?id=${productId}`;
});

loadOrderProduct();