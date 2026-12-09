const appWrapper = document.getElementById('app-wrapper');
const listContainer = document.getElementById('ktm-student-list');
const previewBox = document.getElementById('ktm-preview-box');
const detailNama = document.getElementById('ktm-detail-nama');
const detailNim = document.getElementById('ktm-detail-nim');
const rejectReasonInput = document.getElementById('ktm-reject-reason');

const modalApproved = document.getElementById('modal-ktm-approved');
const modalRejected = document.getElementById('modal-ktm-rejected');

let ktmList = [];
let selectedKtmId = null;
let ktmBusy=false;
const approveBtn=document.getElementById('btn-ktm-approve'),rejectBtn=document.getElementById('btn-ktm-reject');
function syncKtmButtons(){approveBtn.disabled=ktmBusy||!selectedKtmId;rejectBtn.disabled=ktmBusy||!selectedKtmId||!rejectReasonInput.value.trim();}
rejectReasonInput.addEventListener('input',syncKtmButtons);

async function loadKtmSubmissions() {
  const res = await fetch('/api/admin/ktm');
  const result = await res.json();
  if(!res.ok||!result.success)throw new Error(result.message||'Gagal memuat pengajuan KTM.');
  ktmList = result.data || [];

  if (!selectedKtmId && ktmList.length > 0) {
    selectedKtmId = ktmList[0].id;
  }

  renderStudentList();
  renderSelectedDetail();
}

function renderStudentList() {
  listContainer.innerHTML = ktmList
    .map(
      (item) => `
      <div class="ktm-student-card ${item.id === selectedKtmId ? 'active' : ''}" onclick="selectStudent('${item.id}')">
        <span class="ktm-radio-dot"></span>
        <span class="ktm-student-name">${esc(item.nama)}</span>
      </div>
    `
    )
    .join('');
}

function renderSelectedDetail() {
  const current = ktmList.find((k) => k.id === selectedKtmId) || ktmList[0];
  if (!current) {
    selectedKtmId = null;
    detailNama.textContent = '-';
    detailNim.textContent = '-';
    rejectReasonInput.value = '';
    previewBox.innerHTML = '<span style="font-weight: 600;">Tidak ada pengajuan KTM yang menunggu.</span>';
    syncKtmButtons();
    return;
  }

  selectedKtmId = current.id;
  detailNama.textContent = current.nama;
  detailNim.textContent = current.nim;
  rejectReasonInput.value = current.alasanPenolakan || '';
  syncKtmButtons();

  if (current.ktmUrl) {
    previewBox.textContent = "Memuat KTM…";
    window.privateImage(current.ktmUrl).then(url => { if (selectedKtmId !== current.id) { URL.revokeObjectURL(url); return; } const img = document.createElement("img"); img.alt = "KTM " + current.nama; img.src = url; img.onload = () => URL.revokeObjectURL(url); previewBox.replaceChildren(img); }).catch(() => { if (selectedKtmId === current.id) previewBox.textContent = "Foto KTM tidak dapat dimuat."; });
  } else {
    previewBox.innerHTML = `
      <svg width="74" height="62" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2">
        <rect x="3" y="3" width="18" height="18" rx="2"></rect>
        <circle cx="8.5" cy="8.5" r="1.5"></circle>
        <polyline points="21 15 16 10 5 21"></polyline>
      </svg>
      <span style="font-size: 24px; font-weight: 500; margin-top: 4px;">KTM</span>
    `;
  }
}

window.selectStudent = (id) => {
  if(ktmBusy)return;
  selectedKtmId = id;
  renderStudentList();
  renderSelectedDetail();
};

async function submitKtmDecision(action) {
  if (!selectedKtmId||ktmBusy||(action==='reject'&&!rejectReasonInput.value.trim())) return;
  ktmBusy=true;syncKtmButtons();
  try {
  const res = await fetch(`/api/admin/ktm/${selectedKtmId}/verify`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action,
      reason: rejectReasonInput.value
    })
  });

  const result = await res.json();
  if (!res.ok) {
    await MabarUI.alert(result.message);
    return;
  }

  appWrapper.classList.add('blurred');
  if (action === 'approve') {
    modalApproved.classList.add('active');
  } else {
    modalRejected.classList.add('active');
  }

  await loadKtmSubmissions();
  } catch(err){await MabarUI.alert(err.message||'Gagal memproses KTM.');} finally {ktmBusy=false;syncKtmButtons();}
}

document.getElementById('btn-ktm-approve').addEventListener('click', () => submitKtmDecision('approve'));
document.getElementById('btn-ktm-reject').addEventListener('click', () => submitKtmDecision('reject'));

window.closeKtmModal = () => {
  appWrapper.classList.remove('blurred');
  modalApproved.classList.remove('active');
  modalRejected.classList.remove('active');
};

loadKtmSubmissions().catch(err=>MabarUI.alert(err.message||'Gagal memuat pengajuan KTM.'));