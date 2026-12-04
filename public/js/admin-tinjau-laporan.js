const optValid = document.getElementById('opt-valid');
const optInvalid = document.getElementById('opt-invalid');
const sanctionSelect = document.getElementById('select-sanction');
const adminNoteInput = document.getElementById('input-admin-note');

const toastBanner = document.getElementById('report-toast-banner');
const toastIcon = document.getElementById('report-toast-icon');
const toastText = document.getElementById('report-toast-text');

const NO_EVIDENCE = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="140"><rect width="200" height="140" fill="#E5E7EB"/><text x="50%" y="50%" font-size="14" text-anchor="middle" fill="#6B7280">Tidak ada bukti</text></svg>');
let currentReportId = '';
let selectedDecision = '';
let toastTimer = null;

function setDecisionUI(decision) {
  selectedDecision = decision;
  optValid.classList.toggle('selected', decision === 'valid');
  optInvalid.classList.toggle('selected', decision === 'invalid');
}

optValid.addEventListener('click', () => setDecisionUI('valid'));
optInvalid.addEventListener('click', () => setDecisionUI('invalid'));

async function loadReportDetail() {
  const res = await fetch('/api/admin/reports');
  const result = await res.json();
  const wantedId = new URLSearchParams(window.location.search).get('id');
  const list = result.data || [];
  const report = list.find((r) => r.id === wantedId) || list.find((r) => !r.decision) || list[0];
  if (!report) {
    document.getElementById('rep-jenis').textContent = 'Belum ada laporan masuk.';
    return;
  }

  currentReportId = report.id;
  document.getElementById('rep-jenis').textContent = report.jenisLaporan;
  document.getElementById('rep-pelapor').textContent = report.pelapor;
  document.getElementById('rep-terlapor').textContent = report.terlapor;
  document.getElementById('rep-deskripsi').textContent = report.deskripsi;
  const evidenceImg = document.getElementById('rep-bukti-img');
  evidenceImg.src = NO_EVIDENCE;
  if (report.bukti) { try { const url = await window.privateImage(report.bukti); evidenceImg.onload = () => URL.revokeObjectURL(url); evidenceImg.src = url; } catch (_) { evidenceImg.alt = 'Bukti tidak tersedia'; } }

  sanctionSelect.value = report.sanction || 'Peringatan';
  adminNoteInput.value = report.adminNote || '';
  if (report.decision) {
    document.getElementById('btn-save-decision').disabled = true;
    setDecisionUI(report.decision);
  }
}

function showReportToast(decision, message) {
  if (decision === 'valid') {
    toastIcon.innerHTML = `
      <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
        <rect width="32" height="32" rx="7" fill="#FFFFFF"/>
        <path d="M9 16.5L14 21.5L23.5 11.5" stroke="#0F6B66" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `;
  } else {
    toastIcon.innerHTML = `
      <svg width="26" height="26" viewBox="0 0 28 28" fill="none">
        <path d="M5 5L23 23M23 5L5 23" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round"/>
      </svg>
    `;
  }

  toastText.textContent = message;
  toastBanner.classList.add('active');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastBanner.classList.remove('active');
  }, 3200);
}

document.getElementById('btn-save-decision').addEventListener('click', async () => {
  const res = await fetch(`/api/admin/reports/${currentReportId}/decision`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      decision: selectedDecision,
      sanction: sanctionSelect.value,
      adminNote: adminNoteInput.value
    })
  });

  const result = await res.json();
  if (!res.ok) {
    await MabarUI.alert(result.message);
    return;
  }

  await MabarUI.alert(result.message, selectedDecision === 'valid' ? 'success' : 'warning', 'Keputusan laporan tersimpan');
  await loadReportDetail();
});

loadReportDetail();