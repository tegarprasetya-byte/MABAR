const params = new URLSearchParams(window.location.search);
const orderId = params.get('orderId');
if (!orderId) window.location.href = '/beranda.html';

const tabButtons = document.querySelectorAll('.payment-tab-btn');
const panelQris = document.getElementById('panel-qris');
const panelBank = document.getElementById('panel-bank');
const bankCards = document.querySelectorAll('.bank-option-card');
const displayRekening = document.getElementById('display-rekening');
const buktiInput = document.getElementById('bukti-bayar-input');

let activeMethod = 'QRIS';
let selectedRek = '';
let options = {};
let submitting = false;

async function loadOrder() {
  const res = await fetch(`/api/orders/${orderId}`);
  const result = await res.json();
  if (!result.success) {
    alert(result.message);
    window.location.href = '/beranda.html';
    return;
  }

  const o = result.data;
  options = o.paymentOptions || {};
  document.getElementById('bank-name').textContent = options.bankName || 'Bank belum tersedia';
  displayRekening.textContent = options.bankAccount || 'Belum dikonfigurasi';
  const qr = document.getElementById('qris-image');
  if (options.qrisImage) { qr.src = options.qrisImage; qr.hidden = false; document.getElementById('qris-unavailable').hidden = true; }
  document.getElementById('btn-submit-qris').disabled = !options.qrisImage;
  document.getElementById('btn-submit-bank').disabled = !(options.bankName && options.bankAccount);
  if (o.pembayaranStatus === 'Terkonfirmasi' || o.status !== 'Menunggu Pembayaran') { window.location.replace('/jadwal-cod.html?orderId=' + encodeURIComponent(orderId)); return; }
  const formattedPrice = 'Rp' + Number(o.totalHarga).toLocaleString('id-ID');
  document.getElementById('pay-foto').src = o.fotoProduk;
  document.getElementById('pay-nama').textContent = o.namaProduk;
  document.getElementById('pay-penjual').textContent = `Penjual : ${o.penjual}`;
  document.getElementById('pay-harga').textContent = formattedPrice;
  document.getElementById('pay-serah-terima').textContent = o.serahTerima;
  document.getElementById('pay-total').textContent = formattedPrice;
}

// Switch tab QRIS / Transfer Bank
tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    tabButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeMethod = btn.dataset.method;

    if (activeMethod === 'QRIS') {
      panelQris.classList.remove('hidden');
      panelBank.classList.add('hidden');
    } else {
      panelQris.classList.add('hidden');
      panelBank.classList.remove('hidden');
    }
  });
});

// Pilih nomor rekening BCA
bankCards.forEach((card) => {
  card.addEventListener('click', () => {
    bankCards.forEach((c) => {
      c.classList.remove('selected');
      c.querySelector('input[type="radio"]').checked = false;
      c.querySelector('.bank-pill-status').textContent = 'Pilih';
    });

    card.classList.add('selected');
    card.querySelector('input[type="radio"]').checked = true;
    card.querySelector('.bank-pill-status').textContent = 'Dipilih';
    selectedRek = card.dataset.rek;
    displayRekening.textContent = selectedRek;
  });
});

// Upload bukti bayar
document.getElementById('btn-proof-qris').addEventListener('click', () => buktiInput.click());
document.getElementById('btn-proof-bank').addEventListener('click', () => buktiInput.click());

buktiInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  document.querySelectorAll('.proof-label').forEach((lbl) => {
    lbl.textContent = file.name;
  });
});

// Submit pembayaran & lanjut ke Langkah 3 (Jadwal COD)
async function submitPaymentAndContinue() {
  if (submitting) return;
  if (!buktiInput.files[0]) { alert('Unggah bukti pembayaran terlebih dahulu.'); return; }
  submitting = true;
  try {
  const formData = new FormData();
  formData.append('metode', activeMethod);
  if (buktiInput.files[0]) {
    formData.append('buktiBayar', buktiInput.files[0]);
  }

  const res = await fetch(`/api/orders/${orderId}/payment`, {
    method: 'PUT',
    body: formData
  });

  const result = await res.json();
  if (!res.ok) {
    alert(result.message);
    return;
  }

  alert('Bukti tersimpan. Tunggu penjual mengonfirmasi pembayaran.');
  window.location.href = `/jadwal-cod.html?orderId=${orderId}`;
  } catch (_) { alert('Gagal terhubung ke server.'); } finally { submitting = false; }
}

document.getElementById('btn-submit-qris').addEventListener('click', submitPaymentAndContinue);
document.getElementById('btn-submit-bank').addEventListener('click', submitPaymentAndContinue);

loadOrder();