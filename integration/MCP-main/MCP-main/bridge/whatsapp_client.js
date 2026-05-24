const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');

let client = null;
let ready = false;
let lastQr = null;

function startWhatsApp() {
  if (client) return client;

  client = new Client({
    authStrategy: new LocalAuth({ clientId: "mcp-wa" }),
    // הגדרות Puppeteer משופרות למניעת קריסות ולשימוש ב-Chrome המקומי
    puppeteer: {
      headless: true, // שיניתי ל-true ליציבות, אם את חייבת לראות את החלון תשני ל-false
      channel: 'chrome', // <--- השורה החדשה: מכריח שימוש ב-Chrome המותקן במחשב
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--no-first-run',
        '--no-zygote',
        '--disable-gpu',
        '--disable-extensions'
      ],
    },
    // === התיקון הקריטי לשגיאת Protocol error ===
    // זה מכריח את המערכת להשתמש בגרסת ווב תואמת ולא להסתמך על ה-Cache המקומי שנדפק
    webVersionCache: {
      type: 'remote',
      remotePath: 'https://raw.githubusercontent.com/wppconnect-team/wa-js/main/dist/wppconnect-wa.js',
    }
  });

  client.on('qr', (qr) => {
    lastQr = qr;
    ready = false;
    console.log('\n[WhatsApp] Scan QR Code:');
    qrcode.generate(qr, { small: true });
  });

  client.on('authenticated', () => {
    console.log('[WhatsApp] Authenticated ✅');
  });

  client.on('ready', () => {
    ready = true;
    lastQr = null;
    console.log('[WhatsApp] Ready ✅');
  });

  // Agent 1: forward every incoming WhatsApp message into the shared analysis pipeline
  client.on('message', async (msg) => {
    if (!msg.body || !msg.body.trim()) return;
    try {
      const chat = await msg.getChat();
      const chatId = chat.id._serialized;
      const chatName = chat.name || chat.formattedTitle || 'WhatsApp';
      console.log(`[WhatsApp→Agent1] "${chatName}": ${msg.body.substring(0, 60)}`);
      await fetch('http://127.0.0.1:3002/api/wa/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, chat_name: chatName, text: msg.body })
      });
    } catch (e) {
      console.log('[WhatsApp→Agent1] Ingest failed:', e.message);
    }
  });

  client.on('disconnected', (reason) => {
    ready = false;
    console.log('[WhatsApp] Disconnected:', reason);
    // ניסיון אתחול מחדש במקרה של ניתוק
    client.initialize();
  });

  // טיפול בשגיאות פנימיות של הדפדפן למניעת קריסת ה-Node
  client.initialize().catch(err => {
    console.error('[WhatsApp] Initialization Error:', err);
  });

  return client;
}

async function getStatus() {
  return { ok: true, ready, hasQr: !!lastQr };
}

async function getQr() {
  return { ok: true, qr: lastQr };
}

// helper: timeout wrapper
function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`TIMEOUT_${label}_${ms}ms`)), ms)
    )
  ]);
}

async function listChats() {
  if (!client || !ready) return { ok: false, error: 'WA_NOT_READY' };

  try {
    console.log('[WhatsApp] listChats: fetching...');
    const chats = await withTimeout(client.getChats(), 120000, 'GET_CHATS'); 
    console.log(`[WhatsApp] listChats: fetched ${chats.length}`);

    const items = chats
      .map(c => ({
        id: c.id?._serialized,
        name: c.name || c.formattedTitle || (c.isGroup ? 'Group' : 'Chat'),
        isGroup: !!c.isGroup,
        unreadCount: c.unreadCount || 0,
        timestamp: c.timestamp || 0
      }))
      .filter(x => x.id)
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

    return { ok: true, chats: items };

  } catch (e) {
    console.log('[WhatsApp] listChats ERROR:', e.message);
    return { ok: false, error: 'WA_LIST_CHATS_FAILED', message: e.message };
  }
}

async function getMessages(chatId, limit = 60) {
  if (!client || !ready) return { ok: false, error: 'WA_NOT_READY' };

  try {
    const chat = await withTimeout(client.getChatById(chatId), 12000, 'GET_CHAT');
    const msgs = await withTimeout(chat.fetchMessages({ limit }), 60000, 'FETCH_MESSAGES');

    const normalized = msgs.map(m => ({
      id: m.id?._serialized,
      fromMe: !!m.fromMe,
      author: m.author || null,
      body: m.body || '',
      timestamp: m.timestamp ? (m.timestamp * 1000) : Date.now(),
      type: m.type || 'chat'
    }));

    return {
      ok: true,
      chat: { id: chatId, name: chat.name || chat.formattedTitle || 'Chat' },
      messages: normalized
    };
  } catch (e) {
    return { ok: false, error: 'WA_GET_MESSAGES_FAILED', message: e.message };
  }
}

async function sendMessage(chatId, text) {
  if (!client || !ready) return { ok: false, error: 'WA_NOT_READY' };
  if (!text || !text.trim()) return { ok: false, error: 'EMPTY_TEXT' };

  try {
    await withTimeout(client.sendMessage(chatId, text.trim()), 12000, 'SEND_MESSAGE');
    return { ok: true };
  } catch (e) {
    return { ok: false, error: 'WA_SEND_FAILED', message: e.message };
  }
}

module.exports = {
  startWhatsApp,
  getStatus,
  getQr,
  listChats,
  getMessages,
  sendMessage
};