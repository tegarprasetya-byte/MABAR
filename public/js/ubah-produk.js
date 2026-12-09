const params = new URLSearchParams(window.location.search);
const productId = params.get('id');
if (!productId) location.replace('/produk-saya.html');

const editFotoInput = document.getElementById('edit-foto-input');
const editFotoPreview = document.getElementById('edit-foto-preview');

async function loadExistingProduct() {
  const res = await fetch(`/api/products/${productId}`);
  const result = await res.json();

  if (!result.success) {
    await MabarUI.alert(result.message);
    window.location.href = '/produk-saya.html';
    return;
  }

  const p = result.data;
  document.getElementById('edit-nama').value = p.nama;
  document.getElementById('edit-kategori').value = p.kategori;
  document.getElementById('edit-harga').value = p.harga;
  document.getElementById('edit-deskripsi').value = p.deskripsi || '';

  const radio = document.querySelector(`input[name="kondisi"][value="${esc(p.kondisi)}"]`);
  if (radio) radio.checked = true;

  const img=document.createElement("img");img.alt=p.nama;editFotoPreview.replaceChildren(img);mabarProductImage(img,p.foto);
}

document.getElementById('btn-edit-foto').addEventListener('click', () => {
  editFotoInput.click();
});

editFotoInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    editFotoPreview.innerHTML = `<img src="${ev.target.result}" alt="Preview Baru" />`;
  };
  reader.readAsDataURL(file);
});

document.getElementById('edit-product-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const formData = new FormData(e.target);

  const res = await fetch(`/api/products/${productId}`, {
    method: 'PUT',
    body: formData
  });

  const result = await res.json();
  if (!res.ok) {
    await MabarUI.alert(result.message);
    return;
  }

  await MabarUI.success(result.message);
  window.location.href = '/produk-saya.html';
});

if(productId)loadExistingProduct();