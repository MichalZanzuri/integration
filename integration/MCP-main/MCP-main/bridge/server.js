const express = require('express');
const cors = require('cors');
const { spawn, exec } = require('child_process');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(cors());
app.use(express.json());

const wa = require('./whatsapp_client');
wa.startWhatsApp();

// --- זיהוי סביבת ריצה ---
const isPkg = typeof process.pkg !== 'undefined';
let frontendPath;

if (isPkg) {
    frontendPath = path.join(path.dirname(process.execPath), 'frontend');
} else {
    frontendPath = path.join(__dirname, '../frontend');
}

console.log(`[Bridge] Serving frontend from: ${frontendPath}`);
app.use(express.static(frontendPath));

// ===== WhatsApp API =====
app.get('/api/wa/status', async (req, res) => {
  const s = await wa.getStatus();
  res.json(s);
});

app.get('/api/wa/qr', async (req, res) => {
  const q = await wa.getQr();
  res.json(q);
});

app.get('/api/wa/chats', async (req, res) => {
  const data = await wa.listChats();
  res.json(data);
});

app.get('/api/wa/messages/:chatId', async (req, res) => {
  const chatId = req.params.chatId;
  const limit = parseInt(req.query.limit || '60', 10);
  const data = await wa.getMessages(chatId, limit);
  res.json(data);
});

app.post('/api/wa/send', async (req, res) => {
  const { chatId, text } = req.body || {};
  const data = await wa.sendMessage(chatId, text);
  res.json(data);
});

app.get('/', (req, res) => {
    const indexPath = path.join(frontendPath, 'index.html');
    if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
    } else {
        res.status(404).send('Error: index.html not found!');
    }
});

const MCP_URL = 'http://127.0.0.1:3002';
let mcpProcess = null;

// --- 1. הפעלת Backend ---
function startMcpServer() {
    let executable;
    let args = [];
    let options = {
        env: { ...process.env, PYTHONUNBUFFERED: '1', PYTHONIOENCODING: 'utf-8' },
        stdio: ['ignore', 'pipe', 'pipe']
    };

    if (isPkg) {
        const currentDir = path.dirname(process.execPath);
        executable = path.join(currentDir, 'backend_app.exe');
        console.log(`[Bridge] Packaged mode. Spawning backend: ${executable}`);
        options.cwd = currentDir;
    } else {
        console.log('[Bridge] Dev mode. Spawning python script...');
        executable = 'py';
        args = [path.join(__dirname, '../mcp_server.py')];
    }

    try {
        mcpProcess = spawn(executable, args, options);

        mcpProcess.stdout.on('data', (data) => {
            console.log(`[MCP] ${data.toString().trim()}`);
        });
        
        mcpProcess.stderr.on('data', (data) => {
            console.log(`[MCP ERROR] ${data.toString().trim()}`);
        });

        mcpProcess.on('error', (err) => {
            console.error(`[Bridge] Failed to start backend: ${err.message}`);
        });

    } catch (e) {
        console.error(`[Bridge] Critical error: ${e}`);
    }
}

// --- 2. PROXY (ללא ספרייה חיצונית!) ---
// Node 18 ומעלה מכיל fetch מובנה. אין צורך ב-import.

async function proxyGet(urlPath) {
    try {
        // שימוש ב-fetch המובנה של Node.js
        const res = await fetch(`${MCP_URL}${urlPath}`);
        return await res.json();
    } catch (e) { 
        // הדפסת השגיאה האמיתית לחלון השחור כדי שנבין מה קורה
        console.error(`[Bridge Proxy Error] Failed to GET ${urlPath}:`, e.message);
        if (e.cause) console.error('Caused by:', e.cause);
        return { ok: false, error: "MCP unreachable" }; 
    }
}

async function proxyPost(urlPath, body) {
    try {
        const res = await fetch(`${MCP_URL}${urlPath}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        return await res.json();
    } catch (e) { 
        console.error(`[Bridge Proxy Error] Failed to POST ${urlPath}:`, e.message);
        return { ok: false, error: "MCP unreachable" }; 
    }
}

// --- 3. ROUTES ---

app.get('/health', async (req, res) => {
    // אנחנו מנסים לגשת לשרת הפייתון
    const result = await proxyGet('/health');
    
    if (result && !result.error) {
        res.json({ mcpRunning: true, mcpInitialized: true, ...result });
    } else {
        // במקרה של כישלון, נחזיר את הסטטוס
        res.json({ mcpRunning: !!mcpProcess, mcpInitialized: false });
    }
});

app.get('/api/analysis/live', async (req, res) => res.json(await proxyGet('/api/analysis/live')));
app.get('/api/channels/list', async (req, res) => res.json(await proxyGet('/api/channels/list')));
app.post('/api/channels/add', async (req, res) => res.json(await proxyPost('/api/channels/add', req.body)));
app.post('/api/channels/remove', async (req, res) => res.json(await proxyPost('/api/channels/remove', req.body)));
app.get('/api/dialogs', async (req, res) => res.json(await proxyGet('/api/dialogs')));
app.get('/api/messages/:chatId', async (req, res) => res.json(await proxyGet(`/api/messages/${req.params.chatId}`)));
app.post('/api/messages/:chatId', async (req, res) => res.json(await proxyPost(`/api/messages/${req.params.chatId}`, req.body)));
app.get('/api/search-public', async (req, res) => res.json(await proxyGet(`/api/search-public?q=${encodeURIComponent(req.query.q || '')}`)));
app.post('/api/export-multiple', async (req, res) => res.json(await proxyPost('/api/export-multiple', req.body)));

// WAZE
app.get('/api/waze/deeplink', (req, res) => {
    const q = req.query.q || '';
    const link = `https://waze.com/ul?q=${encodeURIComponent(q)}&navigate=yes`;
    res.json({ ok: true, link: link });
});

app.get('/api/waze/iframe', (req, res) => {
    const { lat, lon, zoom = 14 } = req.query;
    const safeLat = lat || 32.0853;
    const safeLon = lon || 34.7818;
    const embedUrl = `https://embed.waze.com/iframe?zoom=${zoom}&lat=${safeLat}&lon=${safeLon}&ct=livemap`;
    res.json({ ok: true, embed: embedUrl });
});

const PORT = 3001;
app.listen(PORT, () => {
    console.log(`[Bridge] HTTP server listening on http://localhost:${PORT}`);
    
    startMcpServer();

    // פתיחת דפדפן
    const url = `http://localhost:${PORT}`;
    const startCommand = `start ${url}`;
    exec(startCommand, (err) => {
        if (err) console.error('[Bridge] Failed to open browser:', err);
    });
});

process.on('SIGINT', () => {
    if (mcpProcess) mcpProcess.kill();
    process.exit();
});