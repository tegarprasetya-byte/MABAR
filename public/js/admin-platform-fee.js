const percentInput = document.getElementById('input-fee-percent');
const dateSelect = document.getElementById('select-fee-date');
const simFeeLabel = document.getElementById('sim-fee-label');
const simFeeAmount = document.getElementById('sim-fee-amount');
const simSellerAmount = document.getElementById('sim-seller-amount');
const historyListEl = document.getElementById('fee-history-list');

const toastBanner = document.getElementById('fee-toast-banner');
const toastText = document.getElementById('fee-toast-text');

let savedState = { percentage: 5, effectiveDate: '19-11-2026' };
let toastTimer = null;

function updateSimulation() {
  const pct = Math.max(0, Math.min(100, Number(percentInput.value) || 0));
  const samplePrice = 100000;
  const feeRupiah = Math.round((samplePrice * pct) / 100);
  const sellerRupiah = samplePrice - feeRupiah;

  simFeeLabel.textContent = `Platform Fee (${pct}%)`;
  simFeeAmount.textContent = 'Rp' + feeRupiah.toLocaleString('id-ID');
  simSellerAmount.textContent = 'Rp' + sellerRupiah.toLocaleString('id-ID');
}

function renderHistory(history) {
  historyListEl.innerHTML = (history || [])
    .map(
      (item) => `
      <div class="fee-history-item">
        <span>${item.date}</span>
        <span class="fee-pill-badge ${item.active ? 'active' : ''}">${item.percentage}%</span>
      </div>
    `
    )
    .join('');
}

async function loadPlatformFee() {
  const res = await fetch('/api/admin/platform-fee');
  const result = await res.json();
  if (!result.success) return;

  const d = result.data;
  savedState = { percentage: d.percentage, effectiveDate: d.effectiveDate };
  percentInput.value = d.percentage;
    dateSelect.value = d.effectiveDate || dateSelect.options[0].value;
  updateSimulation();
  renderHistory(d.history);
}

percentInput.addEventListener('input', updateSimulation);

document.getElementById('btn-fee-cancel').addEventListener('click', () => {
  percentInput.value = savedState.percentage;
  dateSelect.value = savedState.effectiveDate;
  updateSimulation();
});

document.getElementById('btn-fee-save').addEventListener('click', async () => {
  const res = await fetch('/api/admin/platform-fee', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      percentage: percentInput.value,
      effectiveDate: dateSelect.value
    })
  });

  const result = await res.json();
  if (!res.ok) {
    alert(result.message);
    return;
  }

  savedState = {
    percentage: result.data.percentage,
    effectiveDate: result.data.effectiveDate
  };
  renderHistory(result.data.history);

  toastText.textContent = result.message;
  toastBanner.classList.add('active');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastBanner.classList.remove('active');
  }, 3200);
});

loadPlatformFee();