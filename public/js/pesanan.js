const productId = new URLSearchParams(location.search).get('productId');
const el = id => document.getElementById(id);
const serahTerimaInput = el('input-serah-terima');
const nextButton = el('btn-lanjut-jadwal');
let quote = null, submitting = false;
const rupiah = n => 'Rp' + Number(n).toLocaleString('id-ID');

async function loadOrderProduct() {
  if (!productId) { location.replace('/beranda.html'); return; }
  try {
    const res = await fetch('/api/products/' + encodeURIComponent(productId));
    const result = await res.json();
    if (!res.ok || !result.success) { await MabarUI.alert(result.message || 'Produk tidak tersedia.'); location.replace('/beranda.html'); return; }
    const p = result.data;
    if (p.isMine || p.status !== 'Aktif') { await MabarUI.alert('Produk tidak tersedia untuk dibeli.'); location.replace('/beranda.html'); return; }
    const q = p.checkout;
    if (!q || ![q.subtotal,q.adminFee,q.total].every(Number.isSafeInteger) || q.total !== q.subtotal + q.adminFee) throw Error('Invalid checkout');
    quote = q;
    el('order-foto').src = p.foto;
    el('order-harga').textContent = rupiah(q.subtotal);
    el('order-desc').textContent = p.deskripsi.split('\n')[0] || 'Tidak ada deskripsi';
    el('summary-foto').src = p.foto;
    el('summary-nama').textContent = p.nama;
    el('summary-penjual').textContent = 'Penjual: ' + p.penjual;
    el('summary-item-price').textContent = rupiah(q.subtotal);
    el('summary-harga').textContent = rupiah(q.subtotal);
    el('summary-fee').textContent = rupiah(q.adminFee);
    el('summary-total').textContent = rupiah(q.total);
    nextButton.disabled = false;
  } catch (_) { el('summary-nama').textContent = 'Gagal memuat ringkasan. Muat ulang halaman.'; }
}
serahTerimaInput.addEventListener('input', () => { el('summary-serah-terima').textContent = serahTerimaInput.value.trim() || 'Area Kampus'; });
nextButton.addEventListener('click', async () => {
  if (!quote || submitting) return;
  submitting = true; nextButton.disabled = true;
  try {
    const res = await fetch('/api/orders', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId, serahTerima: serahTerimaInput.value })
    });
    const result = await res.json();
    if (!res.ok || !result.success) { await MabarUI.alert(result.message || 'Pesanan gagal dibuat.'); return; }
    if (Number(result.data.totalHarga) !== quote.total) await MabarUI.alert('Total pesanan yang tersimpan berbeda dari ringkasan awal. Periksa nominal pada halaman pembayaran sebelum mengirim bukti.');
    await MabarUI.success('Tentukan lokasi dan waktu COD. Pembayaran dilakukan setelah penjual menyetujui jadwal.','Pesanan Berhasil Dibuat','Atur Jadwal COD');
    location.href = '/jadwal-cod.html?orderId=' + encodeURIComponent(result.data.id);
  } catch (_) { await MabarUI.alert('Gagal terhubung ke server.'); } finally { submitting = false; nextButton.disabled = false; }
});
el('btn-batal-pesanan').addEventListener('click', () => { location.href = '/detail-produk.html?id=' + encodeURIComponent(productId || ''); });
loadOrderProduct();
