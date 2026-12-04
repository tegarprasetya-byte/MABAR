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

  if (!username || !password) {
    loginErrorText.textContent = 'Email/NPM dan kata sandi wajib diisi.';
    loginError.classList.add('show');
    await MabarUI.alert(loginErrorText.textContent,'warning','Periksa data');
    return;
  }
  const submit = loginForm.querySelector('[type=submit]');
  if (submit.disabled) return;
  submit.disabled = true;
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
      loginErrorText.textContent = result.message || 'Login gagal. Coba lagi.';
      loginError.classList.add('show');
      await MabarUI.alert(loginErrorText.textContent,'error','Login gagal');
      return;
    }

    loginError.classList.remove('show');
    window.mabarSession.save(result.token, result.user);
    await MabarUI.success(result.message || 'Login berhasil.','Login berhasil');
    window.location.href = result.user.role === 'admin' ? '/admin-beranda.html' : '/beranda.html';
  } catch (err) {
    loginErrorText.textContent = 'Gagal terhubung ke server.';
    loginError.classList.add('show');
    await MabarUI.alert(loginErrorText.textContent);
  } finally { submit.disabled = false; }
});

// Kontrol Modal Lupa Kata Sandi
openForgotBtn.addEventListener('click', () => {
  resetForm.reset();
  document.getElementById('reset-username').value = usernameInput.value.includes('@') ? usernameInput.value.trim() : '';
  document.getElementById('reset-feedback').textContent = '';
  appWrapper.classList.add('blurred');
  modalForgot.classList.add('active');
});

modalForgot.addEventListener('click', (e) => {
  if (e.target === modalForgot) {
    appWrapper.classList.remove('blurred');
    modalForgot.classList.remove('active');
  }
});

const sendCode = document.getElementById('send-reset-code');
const resetEmail = document.getElementById('reset-username');
const feedback = document.getElementById('reset-feedback');
resetEmail.addEventListener('input', () => { document.getElementById('reset-verify').value = ''; feedback.textContent = ''; });
sendCode.addEventListener('click', async () => {
  if (!resetEmail.reportValidity() || sendCode.disabled) return;
  sendCode.disabled = true;
  feedback.textContent = 'Memproses permintaan OTP...';
  try {
    const res = await fetch('/api/auth/reset-password/request', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: resetEmail.value.trim() })
    });
    const data = await res.json();
    feedback.textContent = data.message;
    await MabarUI.result(res,data);
    if (res.ok) {
      document.getElementById('reset-verify').focus();
      setTimeout(() => { sendCode.disabled = false; }, 60000);
      return;
    }
  } catch (_) { feedback.textContent = 'Gagal terhubung ke server.'; }
  sendCode.disabled = false;
});

resetForm.addEventListener('submit', async (e) => {
  e.preventDefault();

  const username = document.getElementById('reset-username').value.trim();
  const newPassword = document.getElementById('new-password').value;
  const confirmPassword = document.getElementById('confirm-password').value;

  if (!username || newPassword !== confirmPassword || !newPassword.trim() || newPassword.length < 6 || newPassword.length > 128) {
    await MabarUI.alert('Isi email akun dan pastikan kata sandi baru 6–128 karakter serta konfirmasinya sama.');
    return;
  }
  const submit = resetForm.querySelector('[type=submit]');
  if (submit.disabled) return;
  submit.disabled = true;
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
      feedback.textContent = result.message;
      await MabarUI.alert(result.message);
      return;
    }

    appWrapper.classList.remove('blurred');
    modalForgot.classList.remove('active');
    window.mabarSession.clear();
    usernameInput.value = username;
    passwordInput.value = '';
    resetForm.reset();
    await MabarUI.success(result.message,'Kata sandi diperbarui');
    passwordInput.focus();
  } catch (err) {
    await MabarUI.alert('Gagal terhubung ke server.');
  } finally { submit.disabled = false; }
});