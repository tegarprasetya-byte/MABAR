// Dimuat di SEMUA halaman sebelum script halaman: sesi login, header Authorization otomatis,
// guard halaman, tombol lihat-password, tombol keluar, dan notifikasi (lonceng).
(function () {
  // Shared, accessible in-app feedback; never use the browser's alert/confirm dialogs.
  const popupQueue = [];
  let popupOpen = false;
  function showPopup(message, opts = {}) {
    return new Promise(resolve => {
      popupQueue.push({message:String(message === '' && opts.title ? '' : message || 'Terjadi kesalahan. Silakan coba kembali.'),opts,resolve});
      nextPopup();
    });
  }
  function nextPopup() {
    if (popupOpen || !popupQueue.length || !document.body) return;
    popupOpen = true;
    const {message,opts,resolve}=popupQueue.shift();
    const kind=['success','error','warning','info'].includes(opts.kind)?opts.kind:'info';
    const dialog=document.createElement('dialog');
    dialog.className='mabar-popup';dialog.dataset.kind=kind;
    dialog.setAttribute('aria-labelledby','mabar-popup-title');
    dialog.setAttribute('aria-describedby','mabar-popup-message');
    dialog.innerHTML='<div class="mabar-popup-symbol" aria-hidden="true"></div><h2 id="mabar-popup-title"></h2><p id="mabar-popup-message"></p><div class="mabar-popup-actions"><button type="button" class="mabar-popup-cancel">Batal</button><button type="button" class="mabar-popup-ok"></button></div>';
    const icons={
      success:'<svg viewBox="0 0 112 112" aria-hidden="true"><path d="M17 50 L45 78 L95 28" stroke="#fff" stroke-width="17" fill="none" stroke-linecap="square" stroke-linejoin="miter"/></svg>',
      error:'<svg viewBox="0 0 112 112" aria-hidden="true"><path d="M29 29 L83 83 M83 29 L29 83" stroke="#fff" stroke-width="13" fill="none" stroke-linecap="round"/></svg>',
      warning:'<svg viewBox="0 0 112 112" aria-hidden="true"><path d="M46 24 H66 L62 67 H50 Z" fill="currentColor"/><circle cx="56" cy="84" r="10" fill="currentColor"/></svg>',
      info:'<svg viewBox="0 0 112 112" aria-hidden="true"><circle cx="56" cy="32" r="9" fill="currentColor"/><path d="M48 48 H64 V84 H48 Z" fill="currentColor"/></svg>'
    };
    dialog.querySelector('.mabar-popup-symbol').innerHTML=icons[kind];
    dialog.querySelector('h2').textContent=opts.title || ({success:'Berhasil',error:'Gagal',warning:'Perhatian',info:'Informasi'})[kind];
    dialog.querySelector('p').textContent=message;
    dialog.querySelector('p').hidden=!message;
    const ok=dialog.querySelector('.mabar-popup-ok'), cancel=dialog.querySelector('.mabar-popup-cancel');
    ok.textContent=opts.button || (opts.confirm?'Lanjutkan':'Ok');
    cancel.hidden=!opts.confirm;
    const previous=document.activeElement;
    let answer=false;
    ok.onclick=()=>{answer=true;dialog.close();};
    cancel.onclick=()=>dialog.close();
    dialog.addEventListener('cancel',ev=>{ev.preventDefault();dialog.close();});
    dialog.addEventListener('close',()=>{dialog.remove();popupOpen=false;resolve(answer);if(previous?.isConnected)previous.focus({preventScroll:true});nextPopup();},{once:true});
    document.body.appendChild(dialog);dialog.showModal();(opts.confirm?cancel:ok).focus();
  }
  window.MabarUI={
    alert:(message,kind='error',title)=>showPopup(message,{kind,title}),
    success:(message,title,button)=>showPopup(message,{kind:'success',title,button}),
    confirm:(message,title,button)=>showPopup(message,{kind:'warning',title:title||'Konfirmasi',confirm:true,button}),
    result:(response,data)=>showPopup(data?.message,{kind:response.ok?'success':'error'}),
    notice:(message,link)=>{
      const tray=document.getElementById('mabar-notice-tray') || Object.assign(document.createElement('div'),{id:'mabar-notice-tray'});
      if(!tray.isConnected){tray.setAttribute('aria-live','polite');document.body.appendChild(tray);}
      while(tray.children.length>=3)tray.firstChild.remove();
      const card=document.createElement('div');card.className='mabar-notice';
      const head=document.createElement('strong');head.textContent='Notifikasi MABAR';
      const body=document.createElement('p');body.textContent=message;
      const close=document.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label','Tutup notifikasi');close.onclick=()=>card.remove();
      card.append(head,body,close);
      if(typeof link==='string' && /^\/(?!\/)[a-zA-Z0-9_-]+(?:\.html)?(?:\?[^\s]*)?$/.test(link)){const a=document.createElement('a');a.textContent='Lihat detail';a.href=link;card.appendChild(a);}
      tray.appendChild(card);setTimeout(()=>card.remove(),12000);
    }
  };
  // Safe in-app fallback even before the notification panel is initialized.
  // The real notification handler replaces this after session initialization.
  document.querySelectorAll('.btn-notif').forEach(btn => {
    btn.removeAttribute('onclick');
    btn.onclick = () => window.MabarUI.alert('Notifikasi sedang dimuat. Silakan coba kembali.', 'info', 'Notifikasi');
  });
  // Replace native HTML form validation bubbles, preserving constraint validation.
  let invalidQueued=false;
  document.addEventListener('invalid',event=>{
    event.preventDefault();if(invalidQueued)return;invalidQueued=true;
    const input=event.target;
    showPopup(input.validationMessage || 'Lengkapi data dengan benar.',{kind:'warning',title:'Periksa data'}).then(()=>{invalidQueued=false;if(input.isConnected)input.focus();});
  },true);
  document.addEventListener('DOMContentLoaded',nextPopup);
  const TOKEN_KEY = 'mabar_token';
  const USER_KEY = 'mabar_user';
  // Cloudflare Pages canonicalizes .html URLs to extensionless paths.
  const slug = window.location.pathname.replace(/\/+$/, '').split('/').pop() || 'login';
  const page = slug.endsWith('.html') ? slug : slug + '.html';
  const isAuthPage = page === 'login.html' || page === 'register.html';

  const session = {
    get token() { return localStorage.getItem(TOKEN_KEY); },
    get user() {
      try { return JSON.parse(localStorage.getItem(USER_KEY)); } catch (e) { return null; }
    },
    save(token, user) {
      localStorage.setItem(TOKEN_KEY, token);
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    },
    clear() {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    }
  };
  window.mabarSession = session;

  window.privateImage = async function (url) {
    if (typeof url !== 'string' || !url.startsWith('/uploads/')) throw new Error('File tidak valid');
    const res = await fetch(url, { headers: { Authorization: 'Bearer ' + session.token } });
    if (!res.ok) throw new Error('File tidak tersedia atau akses ditolak');
    return URL.createObjectURL(await res.blob());
  };

  // A product in Baru/Ditarik may only be visible to its owner, an admin,
  // or an authorized transaction participant. Load its file with the session.
  window.mabarProductImage = async function (img, path) {
    if (!img || typeof path !== 'string' || !path) return;
    if (!path.startsWith('/uploads/')) { img.src=path; return; }
    try {
      const url=await window.privateImage(path);
      if (!img.isConnected) { URL.revokeObjectURL(url); return; }
      const revoke=()=>URL.revokeObjectURL(url);
      img.addEventListener('load',revoke,{once:true});
      img.addEventListener('error',revoke,{once:true});
      img.src=url;
    } catch (_) { img.alt=(img.alt||'Foto produk')+' (tidak dapat dimuat)'; }
  };

  // Profile images are private and fetched with the current session.
  window.mabarAvatar = async function(img,path) {
    const fallback='/images/default-avatar.svg';
    if(!img)return;
    const request=String(Number(img.dataset.avatarRequest||0)+1);
    img.dataset.avatarRequest=request;
    img.src=fallback;
    if(!/^\/uploads\/profile-[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(path||''))return;
    try{
      const url=await window.privateImage(path);
      if(!img.isConnected||img.dataset.avatarRequest!==request){URL.revokeObjectURL(url);return;}
      const revoke=()=>URL.revokeObjectURL(url);
      img.addEventListener('load',revoke,{once:true});
      img.addEventListener('error',()=>{revoke();img.src=fallback;},{once:true});
      img.src=url;
    }catch(_){}
  };
  window.mabarRefreshNavAvatar=function(user){
    const avatar=document.querySelector('.user-pill .user-avatar-sm');
    if(!avatar)return;
    const img=document.createElement('img');
    img.alt='';img.style.cssText='width:100%;height:100%;object-fit:cover;border-radius:50%;display:block;';
    avatar.replaceChildren(img);
    window.mabarAvatar(img,user?.foto_profil);
  };
  originalPreviewCheck();
  async function originalPreviewCheck() {
    try {
      const r = await window.fetch('/health');
      const data = await r.json();
      if (r.ok && data.mode === 'application' && data.database === 'connected') return;
      if (data.mode !== 'preview' && r.ok && data.status === 'ok') return;
      const banner = document.createElement('div');
      banner.setAttribute('role','status');
      banner.style.cssText = 'background:#fff3cd;color:#664d03;padding:12px;text-align:center;font:600 14px Inter,sans-serif;';
      banner.textContent = 'Koneksi layanan MABAR belum tersedia. Silakan coba kembali.';
      if (!document.querySelector('[data-mabar-status]')) { banner.dataset.mabarStatus = '1'; document.body.prepend(banner); }
    } catch (_) {}
  }
  // Escape teks dari pengguna sebelum disisipkan ke innerHTML (cegah XSS)
  window.esc = function (value) {
    return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  const publicApi = ['/api/auth/login', '/api/auth/register', '/api/auth/reset-password'];
  const originalFetch = window.fetch.bind(window);

  window.fetch = async function (input, init) {
    init = init || {};
    const url = typeof input === 'string' ? input : input.url;
    const needsAuth = url.indexOf('/api/') === 0 && !publicApi.some(function (p) { return url.indexOf(p) === 0; });

    if (needsAuth && session.token) {
      const headers = new Headers(init.headers || {});
      headers.set('Authorization', 'Bearer ' + session.token);
      init = Object.assign({}, init, { headers: headers });
    }

    const res = await originalFetch(input, init);
    if (needsAuth && (res.status === 401 || (res.status === 403 && (await res.clone().json().catch(() => ({}))).code === 'SUSPENDED'))) {
      session.clear();
      if (!isAuthPage) window.location.replace('/login.html');
    }
    return res;
  };

  // Halaman login: "?logout=1" = keluar; kalau sudah login langsung diarahkan ke beranda
  if (page === 'login.html') {
    if (new URLSearchParams(window.location.search).get('logout') === '1') {
      session.clear();
      window.history.replaceState(null, '', '/login.html');
    } else if (session.token && session.user) {
      originalFetch('/api/auth/me', { headers: { Authorization: 'Bearer ' + session.token } }).then(async function (res) {
        if (!res.ok) { if (res.status === 401 || res.status === 403) session.clear(); return; }
        const result = await res.json();
        if (!result.success || !result.user || !session.token) return;
        session.save(session.token, result.user);
        window.location.replace(result.user.role === 'admin' ? '/admin-beranda.html' : '/beranda.html');
      }).catch(function () { /* Network errors are not invalid credentials. */ });
    }
  }

  // Guard halaman
  if (!isAuthPage) {
    const user = session.user;
    if (!session.token || !user) {
      window.location.replace('/login.html');
    } else if (page.indexOf('admin-') === 0 && user.role !== 'admin') {
      window.location.replace('/beranda.html');
    }
  }

  // ---- Tombol lihat / sembunyikan password ----
  const ICON_ATTR = 'viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" style="position:static;width:20px;height:20px;"';
  const EYE = '<svg ' + ICON_ATTR + '><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF = '<svg ' + ICON_ATTR + '><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

  function setupPasswordToggles() {
    document.querySelectorAll('input[type="password"]').forEach(function (input) {
      const wrap = document.createElement('span');
      wrap.style.cssText = 'position:relative;display:block;width:100%;flex:1 1 auto;';
      input.parentNode.insertBefore(wrap, input);
      wrap.appendChild(input);
      input.style.paddingRight = '46px';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'password-toggle';
      btn.title = 'Lihat password';
      btn.setAttribute('aria-label', 'Lihat password');
      btn.style.cssText = 'position:absolute;right:10px;top:50%;transform:translateY(-50%);background:none;border:0;' +
        'padding:4px;cursor:pointer;color:#4B5563;display:flex;align-items:center;';
      btn.innerHTML = EYE;
      btn.addEventListener('click', function () {
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        btn.innerHTML = show ? EYE_OFF : EYE;
        btn.title = show ? 'Sembunyikan password' : 'Lihat password';
        btn.setAttribute('aria-label', btn.title);
        input.focus();
      });
      wrap.appendChild(btn);
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    setupPasswordToggles();
    setupResponsiveLayout();

    const user = session.user;
    if (!user) return;

    // Halaman admin tidak punya user-pill, jadi sediakan tombol keluar kecil
    if (page.indexOf('admin-') === 0) {
      const out = document.createElement('a');
      out.href = '/login.html?logout=1';
      out.textContent = 'Keluar (' + user.nama + ')';
      out.className = 'admin-nav-link';
      (document.querySelector('.admin-nav-right') || document.body).appendChild(out);
    }

    const pill = document.querySelector('.user-pill');
    if (pill) {
      pill.setAttribute('href', '/profil.html');
      pill.title = 'Lihat profil';

      const avatar = pill.querySelector('.user-avatar-sm');
      if (avatar) window.mabarRefreshNavAvatar(user);
      const spans = pill.querySelectorAll('span');
      const label = spans[spans.length - 1];
      if (label && label !== avatar) label.textContent = user.nama;

      // Tombol keluar di samping nama
      const out = document.createElement('a');
      out.href = '/login.html?logout=1';
      out.className = 'user-pill';
      out.style.padding = '6px 14px';
      out.textContent = 'Keluar';
      pill.insertAdjacentElement('afterend', out);
    }

    // Lonceng notifikasi (class Notifikasi): badge jumlah belum dibaca + daftar notifikasi
    const bells = document.querySelectorAll('.btn-notif');
    if (bells.length) {
      const badge = document.createElement('span');
      badge.style.cssText = 'position:absolute;top:-4px;right:-4px;min-width:16px;height:16px;padding:0 4px;border-radius:999px;background:#E85D2A;color:#fff;font:700 10px/16px Inter,sans-serif;text-align:center;display:none;pointer-events:none;';
      const panel = document.createElement('div');
      panel.style.cssText = 'position:fixed;z-index:10000;width:330px;max-width:92vw;max-height:70vh;overflow:auto;background:#fff;color:#1f2937;border:1px solid #e5e7eb;border-radius:14px;box-shadow:0 12px 32px rgba(0,0,0,.18);font:400 13px Inter,sans-serif;display:none;';
      document.body.appendChild(panel);

      const setBadge = function (n) {
        badge.textContent = n > 99 ? '99+' : String(n);
        badge.style.display = n > 0 ? 'block' : 'none';
      };
      const fmt = function (w) {
        return new Date(w).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      };
      const load = async function () {
        try {
          const res = await fetch('/api/notifications');
          if (!res.ok) return null;
          const result = await res.json();
          setBadge(result.unread || 0);
          return result;
        } catch (e) { return null; }
      };
      const render = function (result) {
        const items = (result && result.data) || [];
        let html = '<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-bottom:1px solid #eee;font-weight:700;">Notifikasi' +
          '<button type="button" data-readall style="border:0;background:none;color:#0F6B66;font:600 12px Inter,sans-serif;cursor:pointer;">Tandai semua dibaca</button></div>';
        if (!items.length) {
          html += '<div style="padding:22px 14px;text-align:center;color:#6b7280;">Belum ada notifikasi baru.</div>';
        }
        items.forEach(function (n) {
          html += '<div data-nid="' + n.id + '" data-link="' + esc(n.link) + '" style="padding:10px 14px;border-bottom:1px solid #f3f4f6;cursor:pointer;' +
            (n.statusBaca ? '' : 'background:#F0FAF9;') + '">' +
            '<div style="' + (n.statusBaca ? '' : 'font-weight:600;') + '">' + esc(n.isiPesan) + '</div>' +
            '<div style="color:#9ca3af;font-size:11px;margin-top:2px;">' + esc(fmt(n.waktu)) + '</div></div>';
        });
        panel.innerHTML = html;
        panel.querySelector('[data-readall]').onclick = async function () {
          await fetch('/api/notifications/read-all', { method: 'PATCH' });
          render(await load());
        };
        panel.querySelectorAll('[data-nid]').forEach(function (row) {
          row.onclick = async function () {
            await fetch('/api/notifications/' + row.dataset.nid + '/read', { method: 'PATCH' });
            if (row.dataset.link) window.location.href = row.dataset.link;
            else render(await load());
          };
        });
      };

      bells.forEach(function (btn) {
        btn.setAttribute('aria-label', 'Notifikasi');
        btn.style.position = 'relative';
        btn.appendChild(badge.cloneNode(true));
        btn.onclick = async function (ev) {
          ev.stopPropagation();
          if (panel.style.display === 'block') { panel.style.display = 'none'; return; }
          const r = btn.getBoundingClientRect();
          panel.style.top = (r.bottom + 8) + 'px';
          panel.style.left = Math.max(8, Math.min(window.innerWidth - 338, r.right - 330)) + 'px';
          const result = await load();
          if (!result || !Array.isArray(result.data)) {
            panel.style.display = 'none';
            await MabarUI.alert('Notifikasi belum dapat dimuat. Silakan coba kembali.', 'warning', 'Notifikasi');
            return;
          }
          if (!result.data.length) {
            panel.style.display = 'none';
            await MabarUI.alert('Belum ada notifikasi baru.', 'info', 'Notifikasi');
            return;
          }
          render(result);
          panel.style.display = 'block';
        };
      });
      document.addEventListener('click', function (ev) {
        if (!panel.contains(ev.target)) panel.style.display = 'none';
      });

      // Badge: sinkronkan saat halaman dibuka dan tiap 30 detik
      const seenKey = 'mabar_notice_seen_' + user.id;
      let seen = new Set();
      try { seen = new Set(JSON.parse(sessionStorage.getItem(seenKey) || '[]')); } catch (_) {}
      const syncBadge = async function () {
        const result = await load();
        if (result && Array.isArray(result.data)) {
          const incoming = result.data.filter(n => !n.statusBaca && !seen.has(String(n.id)) && n.jenis !== 'chat');
          incoming.slice(0,3).reverse().forEach(n => MabarUI.notice(n.isiPesan,n.link));
          result.data.forEach(n=>seen.add(String(n.id)));
          try { sessionStorage.setItem(seenKey,JSON.stringify([...seen].slice(-500))); } catch (_) {}
        }
        document.querySelectorAll('.btn-notif > span:last-child').forEach(function (b) {
          const n = (result && result.unread) || 0;
          b.textContent = n > 99 ? '99+' : String(n);
          b.style.display = n > 0 ? 'block' : 'none';
        });
      };
      syncBadge();
      setInterval(syncBadge, 30000);
    }
  });

  function setupResponsiveLayout() {
    const header = document.querySelector('.navbar, .admin-navbar');
    const navigation = header && header.querySelector('.nav-right, .admin-nav-right');
    if (navigation) {
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'mobile-menu-toggle';
      toggle.textContent = 'Menu';
      navigation.id = 'main-navigation';
      toggle.setAttribute('aria-controls', navigation.id);
      toggle.setAttribute('aria-expanded', 'false');
      header.insertBefore(toggle, navigation);
      header.classList.add('responsive-nav');
      const close = function () {
        header.classList.remove('menu-open');
        toggle.setAttribute('aria-expanded', 'false');
      };
      toggle.addEventListener('click', function () {
        const open = header.classList.toggle('menu-open');
        toggle.setAttribute('aria-expanded', String(open));
      });
      document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && header.classList.contains('menu-open')) {
          close();
          toggle.focus();
        }
      });
      document.addEventListener('click', function (event) {
        if (!header.contains(event.target)) close();
      });
      window.matchMedia('(max-width: 1100px)').addEventListener('change', close);
    }

    const filter = document.querySelector('.filter-card');
    if (filter) {
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'mobile-filter-toggle';
      toggle.textContent = 'Filter barang';
      toggle.setAttribute('aria-expanded', 'false');
      filter.id = 'catalog-filters';
      toggle.setAttribute('aria-controls', filter.id);
      filter.before(toggle);
      filter.classList.add('responsive-filter');
      toggle.addEventListener('click', function () {
        const open = filter.classList.toggle('filter-open');
        toggle.setAttribute('aria-expanded', String(open));
      });
    }

    document.querySelectorAll('.admin-table').forEach(function (table) {
      const scroll = document.createElement('div');
      scroll.className = 'table-scroll';
      scroll.tabIndex = 0;
      scroll.setAttribute('role', 'region');
      scroll.setAttribute('aria-label', 'Tabel data, geser untuk melihat seluruh kolom');
      table.before(scroll);
      scroll.appendChild(table);
    });
  }
})();
