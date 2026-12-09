async function loadAdminDashboard() {
  const res = await fetch('/api/admin/dashboard');
  const result = await res.json();
  if (!res.ok || !result.success) throw new Error(result.message || 'Gagal memuat dashboard.');

  document.getElementById('stat-ktm').textContent = result.stats.ktmMenunggu;
  document.getElementById('stat-produk').textContent = result.stats.produkDilaporkan;
  document.getElementById('stat-laporan').textContent = result.stats.laporanBaru;

  const tbody = document.getElementById('review-queue-body');
  tbody.innerHTML = (result.reviewQueue || [])
    .map(
      (item) => `
      <tr>
        <td style="font-weight: 700;">${esc(item.jenis)}</td>
        <td>${esc(item.ringkasan)}</td>
        <td>
          <a href="${item.targetUrl}" class="btn-admin-open">Buka</a>
        </td>
      </tr>
    `
    )
    .join('');
}

loadAdminDashboard().catch(err=>MabarUI.alert(err.message||'Gagal memuat dashboard.'));