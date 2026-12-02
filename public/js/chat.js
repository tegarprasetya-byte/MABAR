const contactListEl = document.getElementById('chat-contact-list');
const messagesAreaEl = document.getElementById('chat-messages-area');
const activeAvatarEl = document.getElementById('active-chat-avatar');
const activeNameEl = document.getElementById('active-chat-name');
const messageInput = document.getElementById('chat-message-input');

let conversations = [];
let activeChatId = new URLSearchParams(window.location.search).get('open');
// Produk yang sedang dibahas (dari halaman detail produk / jadwal COD); dikirim bersama pesan
const discussedProductId = new URLSearchParams(window.location.search).get('produk');

async function loadConversations() {
  const res = await fetch('/api/chats');
  const result = await res.json();
  conversations = result.data || [];
  renderSidebar();
  renderActiveChat();
}

function renderSidebar() {
  contactListEl.innerHTML = conversations
    .map(
      (c) => `
      <div class="chat-contact-card ${c.id === activeChatId ? 'active' : ''}" onclick="selectConversation('${c.id}')">
        <div class="chat-contact-left">
          <img src="${c.avatar}" alt="${esc(c.name)}" class="chat-avatar" />
          <div>
            <div class="chat-contact-name">${esc(c.name)}</div>
            <div class="chat-contact-preview">${esc(c.lastMessage)}</div>
          </div>
        </div>
        ${c.unread > 0 ? `<span class="unread-pill">${c.unread}</span>` : ''}
      </div>
    `
    )
    .join('');
}

function renderActiveChat() {
  const current = conversations.find((c) => c.id === activeChatId) || conversations[0];
  if (!current) return;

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
  const target = conversations.find((c) => c.id === id);
  if (target && target.unread > 0) {
    target.unread = 0;
    await fetch(`/api/chats/${id}/read`, { method: 'PATCH' });
  }
  renderSidebar();
  renderActiveChat();
};

document.getElementById('chat-send-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = messageInput.value.trim();
  if (!text) return;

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