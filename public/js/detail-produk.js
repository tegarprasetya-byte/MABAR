const params = new URLSearchParams(window.location.search);
const productId = params.get('id');
let sellerId = null;
if (!productId) window.location.href = '/beranda.html';

async function loadDetail() {
  const res = await fetch(`/api/products/${productId}`);
  const result = await res.json();

  if (!result.success) {
    await MabarUI.alert(result.message);
    window.location.href = '/beranda.html';
    return;
  }

  const p = result.data;
  sellerId = p.sellerId;
  ['btn-beli','btn-barter'].forEach(id => { document.getElementById(id).hidden = p.isMine || p.status !== 'Aktif'; });
  ['btn-chat','btn-lapor'].forEach(id => { document.getElementById(id).hidden = p.isMine; });
  mabarProductImage(document.getElementById('detail-foto'),p.foto);
  document.getElementById('detail-nama').textContent = p.nama;
  document.getElementById('detail-harga').textContent = 'Rp ' + Number(p.harga).toLocaleString('id-ID');
  document.getElementById('detail-kondisi').textContent = p.kondisi;
  document.getElementById('detail-kategori').textContent = p.kategori;
  if(p.status==='Dilaporkan'){const note=document.createElement('p');note.className='helper-note';note.textContent='Produk sedang dalam tinjauan admin. Pemesanan baru belum tersedia.';document.getElementById('detail-kategori').parentElement.after(note);}
  document.getElementById('detail-deskripsi').textContent = p.deskripsi || '-';
  document.getElementById('detail-seller-initial').textContent = p.penjual.charAt(0).toUpperCase();
  document.getElementById('detail-seller-name').textContent = p.penjual;
  document.getElementById('btn-barter').href = `/ajukan-barter.html?targetId=${p.id}`;
}

document.getElementById('btn-beli').addEventListener('click', () => {
  window.location.href = `/pesanan.html?productId=${productId}`;
});

document.getElementById('btn-chat').addEventListener('click', async () => {
  if (!sellerId) return;
  const res = await fetch('/api/chats', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: sellerId })
  });
  const result = await res.json();
  if (!res.ok) {
    await MabarUI.alert(result.message);
    return;
  }
  window.location.href = `/chat.html?open=${result.data.id}&produk=${encodeURIComponent(productId)}`;
});

document.getElementById('btn-lapor').addEventListener('click', () => {
  window.location.href = `/laporkan.html?productId=${encodeURIComponent(productId)}`;
});

loadDetail();