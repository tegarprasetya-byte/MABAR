const contactListEl = document.getElementById('chat-contact-list');
const messagesAreaEl = document.getElementById('chat-messages-area');
const activeAvatarEl = document.getElementById('active-chat-avatar');
const activeNameEl = document.getElementById('active-chat-name');
const messageInput = document.getElementById('chat-message-input');
const chatLayout = document.querySelector('.chat-layout');
const chatBack = document.getElementById('chat-back');
chatLayout.classList.add('responsive-chat');
chatBack.addEventListener('click', () => {
  chatLayout.classList.remove('conversation-open');
  contactListEl.querySelector('.active')?.focus();
});

let conversations = [];
let activeChatId = new URLSearchParams(window.location.search).get('open');
// Produk yang sedang dibahas (dari halaman detail produk / jadwal COD); dikirim bersama pesan
const discussedProductId = new URLSearchParams(window.location.search).get('produk');

async function loadConversations() {
  contactListEl.textContent = 'Memuat percakapan…';
  try {
    const res = await fetch('/api/chats');
    if (!res.ok) throw new Error('Gagal memuat percakapan');
    const result = await res.json();
    conversations = result.data || [];
    renderActiveChat();
    renderSidebar();
    if (new URLSearchParams(window.location.search).has('open') && conversations.length) {
      chatLayout.classList.add('conversation-open');
    }
  } catch (error) {
    contactListEl.textContent = 'Percakapan belum bisa dimuat. ';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'chat-back retry-chat';
    retry.textContent = 'Coba lagi';
    retry.addEventListener('click', loadConversations);
    contactListEl.appendChild(retry);
  }
}

function renderSidebar() {
  contactListEl.innerHTML = conversations
    .map(
      (c) => `
      <button type="button" class="chat-contact-card ${String(c.id) === String(activeChatId) ? 'active' : ''}" data-chat-id="${esc(c.id)}">
        <span class="chat-contact-left">
          <img src="${c.avatar}" alt="${esc(c.name)}" class="chat-avatar" />
          <span>
            <span class="chat-contact-name">${esc(c.name)}</span>
            <span class="chat-contact-preview">${esc(c.lastMessage)}</span>
          </span>
        </span>
        ${c.unread > 0 ? `<span class="unread-pill">${c.unread}</span>` : ''}
      </button>
    `
    )
    .join('') || '<p>Belum ada percakapan. Mulai chat dari halaman barang.</p>';
  contactListEl.querySelectorAll('[data-chat-id]').forEach((button) => {
    button.addEventListener('click', () => selectConversation(button.dataset.chatId));
  });
}

function renderActiveChat() {
  const current = conversations.find((c) => String(c.id) === String(activeChatId)) || conversations[0];
  if (!current) {
    activeNameEl.textContent = 'Belum ada percakapan';
    activeAvatarEl.hidden = true;
    messageInput.disabled = true;
    return;
  }
  activeAvatarEl.hidden = false;
  messageInput.disabled = false;

  activeChatId = current.id;
  activeAvatarEl.src = current.avatar;
  activeNameEl.textContent = current.name;

  messagesAreaEl.innerHTML = current.messages
    .map((m) => {
      if (m.sender === 'them') {
        return `
          <div class="msg-row-them">
            <img src="${current.avatar}" alt="${esc(current.name)}" class="chat-avatar" style="width: 38px; height: 38px;" />
            <div class="msg-bubble-them">${m.text ? esc(m.text) : '&nbsp;'}</div>
          </div>
        `;
      }
      return `
        <div class="msg-row-me">
          <div class="msg-bubble-me">${m.text ? esc(m.text) : '&nbsp;'}</div>
        </div>
      `;
    })
    .join('');

  messagesAreaEl.scrollTop = messagesAreaEl.scrollHeight;
}

window.selectConversation = async (id) => {
  activeChatId = id;
  const target = conversations.find((c) => String(c.id) === String(id));
  renderSidebar();
  renderActiveChat();
  chatLayout.classList.add('conversation-open');
  if (window.matchMedia('(max-width: 860px)').matches) chatBack.focus();
  if (target && target.unread > 0) {
    const unread = target.unread;
    target.unread = 0;
    try {
      const response = await fetch(`/api/chats/${id}/read`, { method: 'PATCH' });
      if (!response.ok) target.unread = unread;
    } catch (error) {
      target.unread = unread;
    }
  }
  renderSidebar();
  renderActiveChat();
};

document.getElementById('chat-send-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = messageInput.value.trim();
  if (!text || !activeChatId) return;

  const res = await fetch(`/api/chats/${activeChatId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, productId: discussedProductId || undefined })
  });

  const result = await res.json();
  if (res.ok) {
    const idx = conversations.findIndex((c) => c.id === activeChatId);
    if (idx !== -1) conversations[idx] = result.data;
    messageInput.value = '';
    renderSidebar();
    renderActiveChat();
  }
});

document.getElementById('btn-share-loc').addEventListener('click', () => {
  messageInput.value = '📍 Titik COD: Gedung MIPAT Universitas Lampung';
  messageInput.focus();
});

document.getElementById('btn-share-cam').addEventListener('click', () => {
  messageInput.value = '📷 [Foto kondisi barang terlampir]';
  messageInput.focus();
});

loadConversations();
