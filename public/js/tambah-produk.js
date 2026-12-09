const fotoInput = document.getElementById('foto-input');
const fotoPreviewBox = document.getElementById('foto-preview-box');

document.getElementById('btn-trigger-foto').addEventListener('click', () => {
  fotoInput.click();
});

fotoInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    fotoPreviewBox.innerHTML = `<img src="${ev.target.result}" alt="Preview Produk" />`;
  };
  reader.readAsDataURL(file);
});

document.getElementById('add-product-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const formData = new FormData(e.target);

  const res = await fetch('/api/products', {
    method: 'POST',
    body: formData
  });

  const result = await res.json();
  if (!res.ok) {
    await MabarUI.alert(result.message);
    return;
  }

  await MabarUI.success('Produk menunggu persetujuan admin sebelum tampil di katalog.','Produk Berhasil Ditambahkan','Ok');
  window.location.href = '/produk-saya.html';
});