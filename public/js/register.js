const appWrapper = document.getElementById('app-wrapper');
const registerForm = document.getElementById('register-form');
const ktmInput = document.getElementById('ktm-file-input');
const ktmPreviewBox = document.getElementById('ktm-preview-box');
const btnTriggerKtm = document.getElementById('btn-trigger-ktm');

const modalEmailExists = document.getElementById('modal-email-exists');
const modalRegisterSuccess = document.getElementById('modal-register-success');

function showModal(modalEl) {
  appWrapper.classList.add('blurred');
  modalEl.classList.add('active');
}

// Trigger input file KTM & tampilkan preview gambar
btnTriggerKtm.addEventListener('click', () => {
  ktmInput.click();
});

ktmInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (ev) => {
    ktmPreviewBox.innerHTML = `<img src="${ev.target.result}" alt="Preview KTM" />`;
  };
  reader.readAsDataURL(file);
});

// Submit Registrasi (multipart/form-data) ke Express API
registerForm.addEventListener('submit', async (e) => {
  e.preventDefault();

  const formData = new FormData(registerForm);

  try {
    const response = await fetch('/api/auth/register', {
      method: 'POST',
      body: formData
    });

    const result = await response.json();

    if (response.status === 409 && result.code === 'EMAIL_EXISTS') {
      showModal(modalEmailExists);
      return;
    }

    if (!response.ok) {
      await MabarUI.alert(result.message);
      return;
    }

    showModal(modalRegisterSuccess);
  } catch (err) {
    await MabarUI.alert('Gagal mengirim data pendaftaran ke server.');
  }
});