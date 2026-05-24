/* js/whatsapp.js */

var waChats = [];
var waFiltered = [];

window.waRefresh = async function () {
    await window.waLoadStatus();
    await window.waLoadChats();
};

window.waLoadStatus = async function() {
    const box = document.getElementById('waStatusBox');
    if (!box) return;
    try {
        const res = await fetch(`${BRIDGE_URL}/api/wa/status`);
        const data = await res.json();
        if (data.ready) box.innerHTML = `✅ מחובר ל-WhatsApp`;
        else if (data.hasQr) box.innerHTML = `⚠️ לא מחובר. לחצי QR וסרקי.`;
        else box.innerHTML = `⏳ ממתין ל-QR...`;
    } catch (e) {
        box.innerHTML = `❌ שגיאה בחיבור`;
    }
}

window.waShowQr = async function () {
    try {
        const res = await fetch(`${BRIDGE_URL}/api/wa/qr`);
        const data = await res.json();
        if (!data.qr) { alert("אין QR כרגע."); return; }
        const ws = document.getElementById('ws-whatsapp');
        if (!ws) return;
        const domId = 'win-wa-qr';
        const existing = document.getElementById(domId); if (existing) existing.remove();
        const win = document.createElement('div');
        win.className = 'chat-window'; win.id = domId; win.dataset.type = 'whatsapp'; win.dataset.id = 'qr';
        win.innerHTML = `
      <div class="window-header"><div class="window-title">📱 WhatsApp QR</div><button class="btn-icon btn-close" onclick="this.closest('.chat-window').remove()">✕</button></div>
      <div class="window-messages" style="padding:16px;">
        <div style="background:#fff; padding:12px; border-radius:12px; display:inline-block;">
          <img alt="QR" src="https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(data.qr)}" />
        </div>
      </div>`;
        ws.prepend(win); makeResizable(win);
    } catch (e) { alert("שגיאה בטעינת QR"); }
};

window.waLoadChats = async function() {
    const list = document.getElementById('waList');
    if (!list) return;
    list.innerHTML = `<div style="padding:10px; text-align:center;">טוען...</div>`;
    try {
        const res = await fetch(`${BRIDGE_URL}/api/wa/chats`);
        const data = await res.json();
        if (!data.ok) { list.innerHTML = `<div style="padding:10px; text-align:center;">שגיאה</div>`; return; }
        waChats = data.chats || [];
        waFiltered = waChats;
        window.waRenderList(waFiltered);
    } catch (e) { list.innerHTML = `<div style="padding:10px; text-align:center;">שגיאת רשת</div>`; }
}

window.waFilterChats = function () {
    const q = (document.getElementById('waSearch')?.value || '').trim().toLowerCase();
    waFiltered = q ? waChats.filter(c => (c.name || '').toLowerCase().includes(q)) : waChats;
    window.waRenderList(waFiltered);
};

window.waRenderList = function(items) {
    const list = document.getElementById('waList');
    if (!list) return;
    list.innerHTML = '';
    items.forEach(c => {
        const div = document.createElement('div');
        div.className = 'list-item';
        const badge = c.unreadCount ? `<span style="color:#25D366; font-size:0.75rem;">${c.unreadCount}</span>` : '';
        div.innerHTML = `
      <div class="item-info" onclick="openWhatsAppChat('${c.id}', '${(c.name || '').replace(/'/g, "\\'")}')">
        <div class="item-name">${escapeHtml(c.name || 'Chat')}</div>
        <div class="item-type" style="font-size:0.75rem;">${c.isGroup?'קבוצה':'צ׳אט'} ${badge}</div>
      </div>`;
        list.appendChild(div);
    });
}

window.openWhatsAppChat = function (chatId, name) {
    const ws = document.getElementById('ws-whatsapp');
    if (!ws) return;
    const safeId = encodeURIComponent(String(chatId)).replace(/%/g, '_');
    const domId = `win-whatsapp-${safeId}`;
    if (document.getElementById(domId)) return;
    const win = document.createElement('div');
    win.className = 'chat-window'; win.id = domId; win.dataset.type = 'whatsapp'; win.dataset.id = chatId;
    win.innerHTML = `
    <div class="resizer-corner"></div>
    <div class="window-header">
      <div class="window-title" style="color:#25D366">🟢 ${escapeHtml(name)}</div>
      <div class="window-controls"><button class="btn-icon btn-close" onclick="this.closest('.chat-window').remove()">✕</button></div>
    </div>
    <div class="window-messages" id="msgs-${domId}">טוען...</div>
    <div class="window-input">
      <input type="text" placeholder="הודעה..." id="in-${domId}" onkeydown="waCheckSend(event, '${chatId}', '${domId}')">
      <button onclick="waSendMsg('${chatId}', '${domId}')">➤</button>
    </div>`;
    ws.appendChild(win); makeResizable(win); window.waLoadMessages(chatId, `msgs-${domId}`);
};

window.waLoadMessages = async function(chatId, containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;
    try {
        const res = await fetch(`${BRIDGE_URL}/api/wa/messages/${encodeURIComponent(chatId)}?limit=80`);
        const data = await res.json();
        if (!data.ok) return;
        const msgs = data.messages || [];
        let html = '';
        msgs.forEach(m => {
            const time = new Date(m.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            html += `<div class="msg" style="${m.fromMe?'text-align:right':''}"><div style="display:inline-block; padding:8px; border-radius:8px; background:${m.fromMe?'#dcf8c6':'#fff'};">${escapeHtml(m.body)}<div style="font-size:0.7em; opacity:0.6;">${time}</div></div></div>`;
        });
        container.innerHTML = html;
        container.scrollTop = container.scrollHeight;
    } catch (e) {}
}

window.waCheckSend = function (e, chatId, domId) { if (e.key === 'Enter') window.waSendMsg(chatId, domId); };
window.waSendMsg = async function (chatId, domId) {
    const input = document.getElementById(`in-${domId}`);
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    await fetch(`${BRIDGE_URL}/api/wa/send`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chatId, text }) });
    window.waLoadMessages(chatId, `msgs-${domId}`);
};