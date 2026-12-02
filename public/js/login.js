const appWrapper = document.getElementById('app-wrapper');
const loginForm = document.getElementById('login-form');
const usernameInput = document.getElementById('login-username');
const passwordInput = document.getElementById('login-password');
const rememberCheckbox = document.getElementById('remember-me');
const loginError = document.getElementById('login-error');
const loginErrorText = document.getElementById('login-error-text');

const modalForgot = document.getElementById('modal-forgot-password');
const openForgotBtn = document.getElementById('open-forgot-modal');
const resetForm = document.getElementById('reset-password-form');

// Isi username tersimpan kalau fitur "Ingat saya" aktif sebelumnya
const savedUsername = localStorage.getItem('mabar_remembered_user');
if (savedUsername) {
  usernameInput.value = savedUsername;
  rememberCheckbox.checked = true;
}

// Sembunyikan pesan error saat user mengetik ulang
[usernameInput, passwordInput].forEach((input) => {
  input.addEventListener('input', () => {
    loginError.classList.remove('show');
  });
});

// Submit Login ke Express API
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();

  const username = usernameInput.value.trim();
  const password = passwordInput.value;

  if (rememberCheckbox.checked && username) {
    localStorage.setItem('mabar_remembered_user', username);
  } else {
    localStorage.removeItem('mabar_remembered_user');
  }

  try {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });

    const result = await response.json();

    if (!response.ok) {
      loginErrorText.textContent = result.message;
      loginError.classList.add('show');
      return;
    }

    loginError.classList.remove('show');
    window.mabarSession.save(result.token, result.user);
    window.location.href = result.user.role === 'admin' ? '/admin-beranda.html' : '/beranda.html';
  } catch (err) {
    loginErrorText.textContent = 'Gagal terhubung ke server.';
    loginError.classList.add('show');
  }
});

// Kontrol Modal Lupa Kata Sandi
openForgotBtn.addEventListener('click', () => {
  resetForm.reset();
  appWrapper.classList.add('blurred');
  modalForgot.classList.add('active');
});

modalForgot.addEventListener('click', (e) => {
  if (e.target === modalForgot) {
    appWrapper.classList.remove('blurred');
    modalForgot.classList.remove('active');
  }
});

resetForm.addEventListener('submit', async (e) => {
  e.preventDefault();

  const username = usernameInput.value.trim();
  const newPassword = document.getElementById('new-password').value;
  const confirmPassword = document.getElementById('confirm-password').value;

  try {
    const response = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username,
        verify: document.getElementById('reset-verify').value.trim(),
        newPassword,
        confirmPassword
      })
    });

    const result = await response.json();

    if (!response.ok) {
      alert(result.message);
      return;
    }

    appWrapper.classList.remove('blurred');
    modalForgot.classList.remove('active');
    alert(result.message);
  } catch (err) {
    alert('Gagal terhubung ke server.');
  }
});