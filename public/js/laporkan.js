const appWrapper = document.getElementById('app-wrapper');
const reportForm = document.getElementById('report-form');
const deskripsiInput = document.getElementById('deskripsi-laporan');
const charCounter = document.getElementById('char-counter');
const evidenceContainer = document.getElementById('evidence-container');
const buktiFileInput = document.getElementById('bukti-file-input');
const modalReportSent = document.getElementById('modal-report-sent');

// 2 slot placeholder bukti bawaan sesuai tampilan Form Report.png
let evidenceItems = [
  { label: 'Bukti 1', previewUrl: null, file: null },
  { label: 'Bukti 2', previewUrl: null, file: null }
];

deskripsiInput.addEventListener('input', () => {
  charCounter.textContent = `${deskripsiInput.value.length}/5000`;
});

function renderEvidenceSlots() {
  const slotsHtml = evidenceItems
    .map(
      (item, idx) => `
      <div class="evidence-slot">
        <button type="button" class="btn-remove-evidence" onclick="removeEvidence(${idx})">×</button>
        ${
          item.previewUrl
            ? `<img src="${item.previewUrl}" alt="${item.label}" />`
            : `
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#111827" stroke-width="1.8">
                <rect x="3" y="3" width="18" height="18" rx="2"></rect>
                <circle cx="8.5" cy="8.5" r="1.5"></circle>
                <polyline points="21 15 16 10 5 21"></polyline>
              </svg>
              <span>${item.label}</span>
            `
        }
      </div>
    `
    )
    .join('');

  evidenceContainer.innerHTML =
    slotsHtml +
    `
    <button type="button" class="evidence-upload-btn" onclick="triggerEvidenceUpload()">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#111827" stroke-width="1.8">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
        <polyline points="14 2 14 8 20 8"></polyline>
        <line x1="12" y1="18" x2="12" y2="12"></line>
        <polyline points="9 15 12 12 15 15"></polyline>
      </svg>
      <span>Upload</span>
    </button>
  `;
}

window.triggerEvidenceUpload = () => {
  buktiFileInput.click();
};

window.removeEvidence = (index) => {
  evidenceItems.splice(index, 1);
  renderEvidenceSlots();
};

buktiFileInput.addEventListener('change', (e) => {
  const files = Array.from(e.target.files);
  files.forEach((file) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      evidenceItems.push({
        label: file.name,
        previewUrl: ev.target.result,
        file
      });
      renderEvidenceSlots();
    };
    reader.readAsDataURL(file);
  });
  buktiFileInput.value = '';
});

reportForm.addEventListener('submit', async (e) => {
  e.preventDefault();

  const formData = new FormData();
  formData.append('jenisLaporan', document.getElementById('jenis-laporan').value);
  formData.append('deskripsi', deskripsiInput.value);

  const reportedProductId = new URLSearchParams(window.location.search).get('productId');
  if (reportedProductId) formData.append('productId', reportedProductId);
  const reportedOrderId = new URLSearchParams(window.location.search).get('orderId');
  if (reportedOrderId) formData.append('orderId', reportedOrderId);

  evidenceItems.forEach((item) => {
    if (item.file) {
      formData.append('bukti', item.file);
    }
  });

  const res = await fetch('/api/reports', {
    method: 'POST',
    body: formData
  });

  const result = await res.json();
  if (!res.ok) {
    await MabarUI.alert(result.message);
    return;
  }

  appWrapper.classList.add('blurred');
  modalReportSent.classList.add('active');
});

document.getElementById('btn-report-kembali').addEventListener('click', () => {
  appWrapper.classList.remove('blurred');
  modalReportSent.classList.remove('active');
  window.location.href = '/beranda.html';
});

renderEvidenceSlots();