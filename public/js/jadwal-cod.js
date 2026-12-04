const params = new URLSearchParams(window.location.search);
const orderId = params.get('orderId');
let otherUserId = null;
let orderProductId = null;
if (!orderId) window.location.href = '/beranda.html';

async function openChatWithOther() {
  if (!otherUserId) return;
  const res = await fetch('/api/chats', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: otherUserId })
  });
  const result = await res.json();
  if (!res.ok) {
    MabarUI.alert(result.message);
    return;
  }
  window.location.href = orderProductId
    ? `/chat.html?open=${result.data.id}&produk=${encodeURIComponent(orderProductId)}`
    : `/chat.html?open=${result.data.id}`;
}

const appWrapper = document.getElementById('app-wrapper');
const modalCodSent = document.getElementById('modal-cod-sent');
const lokasiInput = document.getElementById('cod-lokasi');
const waktuInput = document.getElementById('cod-waktu');
const catatanInput = document.getElementById('cod-catatan');
const chkSetuju = document.getElementById('chk-penjual-setuju');
const btnKirimJadwal = document.getElementById('btn-kirim-jadwal');

let isScheduleSent = false;
let order = null;
let isSeller = false;
let busy = false;

async function loadCodSummary() {
  const res = await fetch(`/api/orders/${orderId}`);
  const result = await res.json();
  if (!result.success) {
    await MabarUI.alert(result.message);
    window.location.href = '/beranda.html';
    return;
  }

  const o = result.data;
  order = o;
  if (o.paymentMode === 'simulation') {
    const note = document.createElement('p'); note.setAttribute('role','status'); note.className = 'helper-note';
    note.textContent = 'TRANSAKSI SIMULASI — tidak ada dana yang ditransfer. Validasi pembayaran dilakukan oleh sistem MABAR.';
    btnKirimJadwal.before(note);
  }
  const me = window.mabarSession.user;
  isSeller = me.id === o.penjualId;
  const amountNote = document.createElement('p'); amountNote.className = 'helper-note';
  const money = value => 'Rp' + Number(value || 0).toLocaleString('id-ID');
  amountNote.textContent = 'Harga barang: ' + money(o.subtotalHarga ?? o.harga) + ' • Biaya admin pembeli: ' + money(o.biayaAdmin) + ' • Total pembeli: ' + money(o.totalHarga) + ' • Penerimaan penjual: ' + money(o.penjualTerima) + (o.paymentMode === 'simulation' ? ' (simulasi)' : '');
  btnKirimJadwal.before(amountNote);
  chkSetuju.disabled = !isSeller || !o.jadwalTerkirim || o.penjualSetuju;
  if (o.pembayaranStatus !== 'Terkonfirmasi') {
    const retry = !isSeller && (o.status === 'Menunggu Pembayaran' || (o.status === 'Sudah Dibayar' && o.paymentMode === 'simulation'));
    btnKirimJadwal.textContent = retry ? 'Lanjut Pembayaran' : 'Menunggu Validasi Sistem';
    btnKirimJadwal.disabled = !retry;
  } else if (o.penjualSetuju) { btnKirimJadwal.textContent = isSeller ? 'Jadwal Disetujui' : 'Barang Sudah Diterima'; btnKirimJadwal.disabled = isSeller; }
  else if (isSeller) { btnKirimJadwal.textContent = o.jadwalTerkirim ? 'Setujui Jadwal' : 'Menunggu Pengajuan COD'; btnKirimJadwal.disabled = !o.jadwalTerkirim; }
  else { btnKirimJadwal.textContent = o.jadwalTerkirim ? 'Perbarui Jadwal' : 'Kirim Jadwal'; btnKirimJadwal.disabled = false; }
  if (o.status === 'Selesai' || o.status === 'Dibatalkan') { btnKirimJadwal.disabled = true; btnKirimJadwal.textContent = o.status; }
  if (o.pembayaranStatus === 'Terkonfirmasi') { const note = document.createElement('p'); note.className = 'helper-note'; note.textContent = 'Pembayaran terkonfirmasi oleh sistem. ' + (isSeller ? 'Tidak perlu memeriksa bukti bayar.' : 'Silakan atur jadwal COD.'); btnKirimJadwal.before(note); }
  if (!isSeller && o.status === 'Menunggu Pembayaran') { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Batalkan Pesanan'; b.className = 'btn-report-red'; b.onclick = () => changeOrder('cancel'); btnKirimJadwal.after(b); }
  otherUserId = me && me.id === o.pembeliId ? o.penjualId : o.pembeliId;
  orderProductId = o.productId;
  document.getElementById('cod-foto').src = o.fotoProduk;
  document.getElementById('cod-nama').textContent = o.namaProduk;
  document.getElementById('cod-penjual').textContent = `Penjual : ${esc(o.penjual)}`;
  lokasiInput.value = o.lokasiCod;
  waktuInput.value = o.tanggalJamCod;
  catatanInput.value = o.catatanPenjual || '';
  chkSetuju.checked = o.penjualSetuju;
  syncSummaryPreview();
  toggleEditLock();
}

function syncSummaryPreview() {
  document.getElementById('sum-cod-lokasi').textContent = lokasiInput.value || '-';

  const rawTime = waktuInput.value.trim();
  const match = rawTime.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/);
  if (match) {
    document.getElementById('sum-cod-tanggal').textContent = match[1];
    document.getElementById('sum-cod-jam').textContent = match[2];
  } else {
    document.getElementById('sum-cod-tanggal').textContent = rawTime;
    document.getElementById('sum-cod-jam').textContent = '-';
  }
}

function toggleEditLock() {
  const locked = isSeller || chkSetuju.checked || order?.pembayaranStatus !== 'Terkonfirmasi';
  lokasiInput.disabled = locked;
  waktuInput.disabled = locked;
  catatanInput.disabled = locked;
}

lokasiInput.addEventListener('input', syncSummaryPreview);
waktuInput.addEventListener('input', syncSummaryPreview);
chkSetuju.addEventListener('change', toggleEditLock);

async function changeOrder(action) {
  if (busy) return;
  busy = true;
  if (!await MabarUI.confirm(action === 'cancel' ? 'Batalkan pesanan ini?' : 'Pastikan barang sudah diterima dan sesuai. Selesaikan transaksi?')) { busy = false; return; }
  try { const res = await fetch('/api/orders/' + encodeURIComponent(orderId) + '/' + action, {method:'PATCH'}); const data = await res.json(); await MabarUI.result(res,data); if (res.ok) location.reload(); } catch (_) { MabarUI.alert('Gagal terhubung ke server.'); } finally { busy = false; }
}
btnKirimJadwal.addEventListener('click', async () => {
  if (!order || busy) return;
  if (!isSeller && order.pembayaranStatus !== 'Terkonfirmasi' && (order.status === 'Menunggu Pembayaran' || order.paymentMode === 'simulation')) { location.href = '/pembayaran.html?orderId=' + encodeURIComponent(orderId); return; }
  if (!isSeller && order.status === 'COD Disetujui') return changeOrder('complete');
  if (isSeller && !chkSetuju.checked) { MabarUI.alert('Centang persetujuan jadwal terlebih dahulu.'); return; }
  if (isScheduleSent) {
    openChatWithOther();
    return;
  }

  busy = true;
  try {
  const res = await fetch(`/api/orders/${orderId}/schedule`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      lokasi: lokasiInput.value,
      tanggalJam: waktuInput.value,
      catatan: catatanInput.value,
      penjualSetuju: chkSetuju.checked
    })
  });

  const result = await res.json();
  if (!res.ok) {
    MabarUI.alert(result.message);
    return;
  }

  await MabarUI.success(result.message, isSeller ? 'Jadwal disetujui' : 'Jadwal dikirim');
  location.reload();
  } catch (_) { await MabarUI.alert('Gagal terhubung ke server.'); } finally { busy = false; }
});

document.getElementById('btn-close-cod-modal').addEventListener('click', () => {
  appWrapper.classList.remove('blurred');
  modalCodSent.classList.remove('active');
  isScheduleSent = true;
  btnKirimJadwal.textContent = 'Chat Penjual';
});

document.getElementById('btn-laporkan-masalah').addEventListener('click', () => {
  const q = new URLSearchParams({ orderId });
  if (orderProductId) q.set('productId', orderProductId);
  window.location.href = `/laporkan.html?${q.toString()}`;
});

loadCodSummary();