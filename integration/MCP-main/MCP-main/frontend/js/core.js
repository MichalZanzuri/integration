/* js/core.js - Core System & Window Manager */

const BRIDGE_URL = window.location.origin;
var currentPlatform = 'dashboard';
var currentTgTab = 'private'; 
var tgChats = [];
var publicChats = [];
var twKeywords = ['ישראל', 'אזעקה', 'חירום', 'עזה', 'צפון']; 
var weLocations = ['Tel Aviv', 'Haifa', 'Jerusalem', 'Beirut', 'Gaza']; 
var pinned = { telegram: [], twitter: [], X: [], weather: [], whatsapp: [] };
var selectedChats = new Set();      
var selectedWeather = new Set();    
var searchTimer = null;
var controlCenterInterval = null;
var controlCenterOpen = false;
var lastFeedData = [];
var exportMode = 'bulk';
var singleExportTarget = null;
const chatsMetadata = {}; 

var __lastUserActionTs = Date.now();
document.addEventListener('pointerdown', () => { __lastUserActionTs = Date.now(); }, true);
document.addEventListener('keydown', () => { __lastUserActionTs = Date.now(); }, true);

var __trafficInitialized = false;

const cityDatabase = [
    { en: "Tel Aviv", he: "תל אביב" }, { en: "Jerusalem", he: "ירושלים" },
    { en: "Haifa", he: "חיפה" }, { en: "Eilat", he: "אילת" },
    { en: "Rishon LeZion", he: "ראשון לציון" }, { en: "Petah Tikva", he: "פתח תקווה" },
    { en: "Ashdod", he: "אשדוד" }, { en: "Netanya", he: "נתניה" },
    { en: "Beersheba", he: "באר שבע" }, { en: "Bnei Brak", he: "בני ברק" },
    { en: "Holon", he: "חולון" }, { en: "Ramat Gan", he: "רמת גן" },
    { en: "Ashkelon", he: "אשקלון" }, { en: "Rehovot", he: "רחובות" },
    { en: "Bat Yam", he: "בת ים" }, { en: "Sderot", he: "שדרות" },
    { en: "Kiryat Shmona", he: "קריית שמונה" }, { en: "Metula", he: "מטולה" },
    { en: "New York", he: "ניו יורק" }, { en: "London", he: "לונדון" },
    { en: "Paris", he: "פריז" }, { en: "Tokyo", he: "טוקיו" },
    { en: "Dubai", he: "דובאי" }, { en: "Berlin", he: "ברלין" },
    { en: "Moscow", he: "מוסקבה" }, { en: "Rome", he: "רומא" },
    { en: "Bangkok", he: "בנגקוק" }, { en: "Istanbul", he: "איסטנבול" },
    { en: "Los Angeles", he: "לוס אנג'לס" }, { en: "Kyiv", he: "קייב" },
    { en: "Gaza", he: "עזה" }, { en: "Beirut", he: "ביירות" },
    { en: "Damascus", he: "דמשק" }, { en: "Cairo", he: "קהיר" },
    { en: "Amman", he: "עמאן" }
];

function getCityDisplayName(englishName) {
    const found = cityDatabase.find(c => c.en.toLowerCase() === String(englishName).toLowerCase());
    return found ? found.he : englishName;
}

try {
    const savedPin = localStorage.getItem('mcp_pinned_v3'); 
    if (savedPin) pinned = JSON.parse(savedPin);
    if(pinned.twitter) { pinned.X = pinned.twitter; delete pinned.twitter; }
    if(!pinned.weather) pinned.weather = [];
    if(!pinned.whatsapp) pinned.whatsapp = [];
    const savedTw = localStorage.getItem('mcp_tw_keywords');
    if (savedTw) twKeywords = JSON.parse(savedTw);
    const savedWe = localStorage.getItem('mcp_we_locations');
    if (savedWe) weLocations = JSON.parse(savedWe);
} catch(e){}

async function loadViews() {
    const views = ['dashboard', 'telegram', 'X', 'whatsapp', 'weather', 'traffic', 'CCTV', 'sensors', 'GIS', 'comms', 'phones'];
    for (const view of views) {
        try {
            const res = await fetch(`htmls/${view}.html`);
            const html = await res.text();
            const container = document.getElementById(`app-${view}`);
            if(container) container.innerHTML = html;
        } catch (e) { console.error(`Error loading ${view}:`, e); }
    }
    initApp();
    // Hash-based tab activation — used when embedded as iframe in unified dashboard
    const initHash = location.hash.replace('#','');
    if(initHash && views.includes(initHash)){
        __lastUserActionTs = Date.now();
        setTimeout(() => switchPlatform(initHash), 120);
    }
    // Notify parent window (unified dashboard) that we are ready for postMessage commands
    try { window.parent.postMessage({type:'mcp-ready'}, '*'); } catch(e){}
}

// postMessage listener — lets the unified dashboard at :8080 switch tabs without iframe reload
window.addEventListener('message', function(e) {
    if(e.data && e.data.type === 'mcp-switch' && typeof e.data.platform === 'string'){
        const valid = ['dashboard','telegram','X','whatsapp','weather','traffic','CCTV','sensors','GIS','comms','phones'];
        if(valid.includes(e.data.platform)){
            __lastUserActionTs = Date.now();
            switchPlatform(e.data.platform);
        }
    }
});

async function initApp() {
    if(window.loadTelegramData) await window.loadTelegramData();
    if(window.renderTwitterList) window.renderTwitterList();
    if(window.renderWeatherList) window.renderWeatherList();
    renderPinned('telegram');
    renderPinned('X');
    setInterval(checkHealth, 10000);
    checkHealth();
    setInterval(refreshOpenWindows, 4000);
}

window.switchPlatform = function(platform) {
    if (Date.now() - __lastUserActionTs > 900) { console.warn('[UI] Blocked auto switch'); return; }
    currentPlatform = platform;
    document.querySelectorAll('.switch-btn').forEach(b => b.classList.remove('active', 'active-tg', 'active-tw', 'active-we', 'active-dash'));
    document.querySelectorAll('.app-view').forEach(v => v.classList.remove('active'));
    const view = document.getElementById(`app-${platform}`);
    if(view) view.classList.add('active');

    if (platform === 'dashboard') { if (window.initDashboard) window.initDashboard(); } 
    else { if (window.stopDashboard) window.stopDashboard(); }
    if (platform === 'traffic') { if (window.initTraffic) window.initTraffic(); }
    if (platform === 'whatsapp') { setTimeout(() => { if (window.waRefresh) window.waRefresh(); }, 0); }
    if (platform === 'comms') { if (window.commsLogic && window.commsLogic.init) { window.commsLogic.init(); } }
}

function renderList(type, items) {
    const listId = type === 'telegram' ? 'tgList' : 'twList';
    const container = document.getElementById(listId);
    if(!container) return;
    container.innerHTML = '';
    items.forEach(item => {
        const id = type === 'telegram' ? item.id : item; 
        const name = type === 'telegram' ? item.name : item;
        if (pinned[type].some(p => String(p.id) === String(id))) return;
        container.appendChild(createListItem(id, name, type, item));
    });
}

function renderPinned(type) {
    const listId = type === 'telegram' ? 'tgPinnedList' : 'twPinnedList';
    const sectionId = type === 'telegram' ? 'tgPinnedSection' : 'twPinnedSection';
    const container = document.getElementById(listId);
    const section = document.getElementById(sectionId);
    if(!container) return;
    container.innerHTML = '';
    if (pinned[type].length === 0) { section.classList.remove('visible'); return; }
    section.classList.add('visible');
    
    pinned[type].forEach(pItem => {
        let id = pItem.id;
        let name = pItem.name;
        let fullItem = null;
        if (type === 'telegram') {
            const found = tgChats.find(c => String(c.id) === String(id));
            if (found) { name = found.name; fullItem = found; pItem.name = name; }
        }
        container.appendChild(createListItem(id, name, type, fullItem, true));
    });
}

function formatFollowers(num) {
    if (!num) return '';
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
    return num.toString();
}

function createListItem(id, name, type, rawItem, isPinned = false) {
    if (type === 'telegram' && rawItem && rawItem.participants_count) { chatsMetadata[id] = rawItem.participants_count; }
    const div = document.createElement('div');
    div.className = 'list-item';
    const pinClass = isPinned ? 'active' : '';
    const activeClass = type === 'X' && isPinned ? 'active-tw' : (type==='telegram' && isPinned ? 'active' : pinClass);
    const chatKey = `${id}:::${name}`;
    const isChecked = selectedChats.has(chatKey);
    let subTextHtml = '';
    if (type === 'telegram') {
        if (rawItem && rawItem.participants_count) {
            const count = formatFollowers(rawItem.participants_count);
            subTextHtml = `<div style="font-size:0.75rem; color:#64748b; margin-top:2px;">👥 ${count} עוקבים</div>`;
        } else if (rawItem && rawItem.username) {
            subTextHtml = `<div style="font-size:0.75rem; color:#94a3b8; margin-top:2px;">@${rawItem.username}</div>`;
        }
    } else if (type === 'weather') { subTextHtml = `<div style="font-size:0.75rem; color:#64748b;">ניטור אקלים</div>`; }

    div.innerHTML = `
        <span class="pin-btn ${activeClass}" onclick="togglePin('${id}', '${name.replace(/'/g, "\\'")}', '${type}', event)">📌</span>
        ${type === 'telegram' ? `<input type="checkbox" class="chat-checkbox" ${isChecked?'checked':''} onclick="toggleSelect('${chatKey}', event)">` : ''}
        <div class="item-info" onclick="openWindow('${id}', '${name.replace(/'/g, "\\'")}', '${type}')">
            <div class="item-name">${name}</div>
            ${subTextHtml}
        </div>
        ${type==='telegram' && rawItem?.unread_count ? `<span style="color:var(--tg-color); font-size:0.7rem; font-weight:bold;">${rawItem.unread_count}</span>` : ''}
        ${type==='X' && !isPinned ? `<button onclick="removeTw('${id}')" style="background:none;border:none;color:#666;cursor:pointer;">✕</button>` : ''}
    `;
    return div;
}

window.togglePin = function(id, name, type, e) {
    e.stopPropagation();
    id = String(id);
    const existingIndex = pinned[type].findIndex(p => String(p.id) === id);
    if (existingIndex !== -1) pinned[type].splice(existingIndex, 1);
    else pinned[type].push({ id: id, name: name });
    localStorage.setItem('mcp_pinned_v3', JSON.stringify(pinned));
    renderPinned(type);
    if (type === 'telegram') renderList('telegram', currentTgTab === 'private' ? tgChats : publicChats);
    else if(window.renderTwitterList) window.renderTwitterList();
}

window.toggleSelect = function(key, e) {
    e.stopPropagation();
    if (selectedChats.has(key)) selectedChats.delete(key);
    else selectedChats.add(key);
    updateSelectionUI();
}

window.openAllPinned = function(type) {
    pinned[type].forEach(p => { openWindow(p.id, p.name, type); });
}

window.openControlCenter = function () {
    const domId = 'window-control-center';
    if (document.getElementById(domId)) return;
    const wsId = 'ws-' + currentPlatform;
    const workspace = document.getElementById(wsId);
    if (workspace && workspace.innerText.includes('בחר')) workspace.innerHTML = '';
    const win = document.createElement('div');
    win.className = 'chat-window control-center-window pulse';
    win.id = domId;
    win.innerHTML = `
        <div class="resizer-r"></div><div class="resizer-l"></div><div class="resizer-b"></div><div class="resizer-corner"></div>
        <div class="window-header control-header">
            <div class="window-title">🚨 מרכז בקרה וזיהוי אירועים</div>
            <button class="btn-icon" onclick="this.closest('.chat-window').remove(); controlCenterOpen=false;">✕</button>
        </div>
        <div class="window-messages" id="cc-content">
            <div id="cc-stats-area"></div>
            <h4 style="margin:10px 0; color:#ff9999;">אירועים חריגים</h4>
            <div id="cc-events-area"></div>
            <h4 style="margin:10px 0; color:#00ff88;">Live Feed</h4>
            <div id="cc-feed-area"></div>
        </div>
    `;
    if (workspace) workspace.prepend(win);
    makeResizable(win);
    controlCenterOpen = true;
    pollControlCenter();
    if (!controlCenterInterval) controlCenterInterval = setInterval(pollControlCenter, 5000);
}

function openWindow(id, name, type) {
    if (type === 'whatsapp') {
        if (currentPlatform !== 'whatsapp') window.switchPlatform('whatsapp');
        setTimeout(() => { if (window.openWhatsAppChat) window.openWhatsAppChat(id, name); }, 50);
        return;
    }
    if (currentPlatform !== type) { window.switchPlatform(type); }
    const wsId = 'ws-' + type;
    const workspace = document.getElementById(wsId);
    if (!workspace) return; 
    const safeId = encodeURIComponent(String(id)).replace(/%/g, '_');
    const domId = `win-${type}-${safeId}`;
    const empty = document.getElementById(`empty-state-${type}`);
    if (empty) empty.style.display = 'none';

    if (document.getElementById(domId)) {
        document.getElementById(domId).scrollIntoView({ behavior: 'smooth', inline: 'center' });
        return;
    }

    const win = document.createElement('div');
    win.className = 'chat-window';
    win.id = domId;
    win.dataset.id = id;
    win.dataset.type = type;

    let subTitle = '';
    if (type === 'telegram' && chatsMetadata[id]) {
        const count = formatFollowers(chatsMetadata[id]);
        subTitle = `<span style="font-size:0.8rem; font-weight:normal; opacity:0.8; margin-right:10px;">(👥 ${count})</span>`;
    }

    let titleColor = 'var(--tg-color)';
    let icon = '✈️';
    if (type === 'X') { titleColor = 'var(--tw-color)'; icon = '𝕏'; }
    if (type === 'weather') { titleColor = 'var(--we-color)'; icon = '☀️'; }

    win.innerHTML = `
        <div class="resizer-r"></div><div class="resizer-l"></div><div class="resizer-b"></div><div class="resizer-corner"></div>
        <div class="window-header">
            <div class="window-title" style="color:${titleColor}">${icon} ${name} ${subTitle}</div>
            <div class="window-controls">
                ${type==='telegram' ? `<button class="btn-icon" onclick="initSingleExport('${id}', '${name}')">📥</button>` : ''}
                <button class="btn-icon btn-close" onclick="this.closest('.chat-window').remove()">✕</button>
            </div>
        </div>
        <div class="window-messages" id="msgs-${domId}">
            <div style="text-align:center; color:#666; margin-top:20px">טוען...</div>
        </div>
        ${type === 'telegram' ? `
        <div class="window-input">
            <input type="text" placeholder="הודעה..." id="in-${domId}" onkeydown="checkSend(event, '${id}', '${domId}')">
            <button onclick="sendMsg('${id}', '${domId}')">➤</button>
        </div>` : ''}
    `;
    workspace.appendChild(win);
    win.scrollIntoView({ behavior: 'smooth', inline: 'end' });
    makeResizable(win);
    loadWindowContent(id, type, `msgs-${domId}`);
}

async function loadWindowContent(id, type, containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;
    
    if (type === 'telegram') {
        const url = String(id).match(/^-?\d+$/) ? 
            `${BRIDGE_URL}/api/messages/${id}` : 
            `${BRIDGE_URL}/api/public-messages?username=${encodeURIComponent(id)}`;
        try {
            const res = await fetch(url);
            const data = await res.json();
            if (data.ok) renderMessages(container, data.messages, 'telegram');
        } catch(e) {}
    } else if (type === 'X') {
        const res = await fetch(`${BRIDGE_URL}/api/analysis/live`);
        const data = await res.json();
        if(data.ok && data.data) {
             const tweets = data.data.latest_feed.filter(m => 
                m.type === 'twitter' && 
                (m.source.includes(id) || m.text.includes(id) || id === 'all')
             );
             renderMessages(container, tweets, 'X');
             if(tweets.length === 0) container.innerHTML = '<div style="text-align:center; padding:20px; color:#666;">ממתין לציוצים חדשים...</div>';
        }
    } else if (type === 'weather') {
        const apiKey = 'd033ef801a421e81c295ebc75ada1a22'; 
        try {
            const res = await fetch(`https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(id)}&appid=${apiKey}&units=metric&lang=he`);
            const data = await res.json();
            if (data.cod !== 200) {
                container.innerHTML = `<div style="padding:20px;text-align:center;color:#ff4444">שגיאה: ${data.message}</div>`;
                return;
            }
            const forecastRes = await fetch(`https://api.openweathermap.org/data/2.5/forecast?q=${encodeURIComponent(id)}&appid=${apiKey}&units=metric`);
            const forecastData = await forecastRes.json();
            
            let bgClass = 'bg-sunny';
            let icon = `https://openweathermap.org/img/wn/${data.weather[0].icon}@2x.png`;
            const desc = data.weather[0].description;
            const temp = Math.round(data.main.temp);
            const feelsLike = Math.round(data.main.feels_like);
            const humidity = data.main.humidity;
            const windSpeed = Math.round(data.wind.speed * 3.6); 
            
            if (data.weather[0].main === 'Rain' || data.weather[0].main === 'Clouds') bgClass = 'bg-rain';
            else if (temp > 28) bgClass = 'bg-hot';

            container.innerHTML = `
                <div class="weather-card-bg ${bgClass}">
                    <div class="w-city-header">${getCityDisplayName(id)}<span style="font-size:1rem; opacity:0.8; background:rgba(0,0,0,0.3); padding:4px 8px; border-radius:8px;">LIVE</span></div>
                    <div class="w-main-display" style="display:flex; align-items:center; justify-content:center;">
                        <div class="w-temp-huge" style="margin-left:15px;">${temp}°</div>
                        <img src="${icon}" alt="${desc}" style="width:80px; height:80px; filter:drop-shadow(2px 4px 6px black);">
                    </div>
                    <div style="height:150px; width:100%; margin-top:10px;"><canvas id="chart-${containerId}"></canvas></div>
                    <div class="w-condition-pill">${desc}</div>
                    <div class="weather-details-grid">
                        <div class="w-detail-item"><span>💧 לחות</span> <span class="w-val">${humidity}%</span></div>
                        <div class="w-detail-item"><span>💨 רוח</span> <span class="w-val">${windSpeed} קמ"ש</span></div>
                        <div class="w-detail-item"><span>🌡️ מורגש</span> <span class="w-val">${feelsLike}°</span></div>
                    </div>
                </div>
            `;
            container.style.padding = '0';
            
            if (typeof Chart !== 'undefined' && forecastData.list) {
                const ctx = document.getElementById(`chart-${containerId}`).getContext('2d');
                const next24 = forecastData.list.slice(0, 8); 
                const timeLabels = next24.map(item => item.dt_txt.substring(11, 16));
                const temps = next24.map(item => Math.round(item.main.temp));
                new Chart(ctx, {
                    type: 'line',
                    data: { labels: timeLabels, datasets: [{ label: '°C', data: temps, borderColor: 'white', backgroundColor: 'rgba(255,255,255,0.2)', tension: 0.4, fill: true }] },
                    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { ticks: { color: 'white' }, grid: { display: false } }, y: { display: false } } }
                });
            }
        } catch(e) { container.innerHTML = '<div style="padding:20px;text-align:center;color:#ff4444">שגיאה בטעינת נתונים</div>'; }
    }
}

function renderMessages(container, msgs, type) {
    let html = '';
    msgs.forEach(m => {
        if (type === 'telegram') {
            html += `<div class="msg"><div class="msg-sender">${m.sender||''}</div><div>${escapeHtml(m.text)}</div><div class="msg-time">${m.date?.split('T')[1]?.substring(0,5)}</div></div>`;
        } else {
            html += `<div class="tweet-msg" onclick="window.open('${m.link||'#'}', '_blank')"><div class="tweet-header"><div class="tweet-avatar">𝕏</div><div><div class="tweet-name">${m.source.replace('X: ','')}</div></div></div><div class="tweet-content">${m.text}</div><div class="tweet-link">🔗 פתח ציוץ</div><div class="msg-time">${m.time}</div></div>`;
        }
    });
    if (container.innerHTML.length !== html.length) { container.innerHTML = html; container.scrollTop = container.scrollHeight; }
}

async function refreshOpenWindows() {
    document.querySelectorAll('.chat-window').forEach(win => {
        if (win.classList.contains('control-center-window')) return;
        const id = win.dataset.id;
        const type = win.dataset.type;
        if(type === 'weather' || type === 'traffic') return;
        const containerId = win.querySelector('.window-messages').id;
        loadWindowContent(id, type, containerId);
    });
}

async function pollControlCenter() {
    const container = document.getElementById('cc-content');
    if (!container) return;
    try {
        const res = await fetch(`${BRIDGE_URL}/api/analysis/live`);
        const data = await res.json();
        if (data.ok && data.data) renderControlCenter(data.data);
    } catch (e) { }
}

function renderControlCenter(data) {
    const stats = document.getElementById('cc-stats-area');
    if (stats) stats.innerHTML = `<div class="stats-bar"><div class="stat-item"><div class="stat-value">${data.message_volume}</div><div class="stat-label">הודעות</div></div><div class="stat-item"><div class="stat-value">${data.events.length}</div><div class="stat-label">אירועים</div></div></div>`;
    const events = document.getElementById('cc-events-area');
    if (events) {
        let eventsHtml = '';
        if (!data.events || data.events.length === 0) { eventsHtml = `<div style="text-align:center; color:#888;">אין אירועים כרגע</div>`; } 
        else {
            data.events.forEach(event => {
                const sourcesStr = encodeURIComponent(JSON.stringify(event.sources));
                eventsHtml += `
                    <div class="event-card" onclick="openEventChats('${sourcesStr}')">
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                            <div class="event-keyword">${event.keyword}</div>
                            <div style="color:#ff4444; font-weight:bold;">🔥 ${event.source_count} מקורות</div>
                        </div>
                        <div class="event-sources">${event.sources.map(s => `<span class="source-tag">${escapeHtml(s.name)}</span>`).join('')}</div>
                        ${event.samples[0] ? `<div class="event-sample">"${escapeHtml(event.samples[0].text)}"</div>` : ''}
                    </div>`;
            });
        }
        events.innerHTML = eventsHtml;
    }
    const feed = document.getElementById('cc-feed-area');
    if (feed) feed.innerHTML = data.latest_feed.slice(0, 20).map(f => {
        const icon = f.type === 'twitter' ? '𝕏' : (f.type === 'whatsapp' ? '💬' : '✈️');
        const color = f.type === 'twitter' ? 'var(--tw-color)' : (f.type === 'whatsapp' ? '#25D366' : 'var(--tg-color)');
        const winType = f.type === 'twitter' ? 'X' : (f.type === 'whatsapp' ? 'whatsapp' : 'telegram');
        const displaySource = f.source.replace('X: ', '').replace('WA: ', '');
        return `
        <div class="feed-item ${f.type}" onclick="openWindow('${f.source_id}', '${escapeHtml(f.source)}', '${winType}')">
            <div class="feed-header"><span class="feed-source-label"><span style="color:${color}; font-size:1rem;">${icon}</span> <span>${displaySource}</span></span><span class="feed-time">${f.time}</span></div>
            <div class="feed-text">${f.text.substring(0, 80)}...</div>
        </div>`
    }).join('');
}

function openEventChats(sourcesJson) {
    try {
        const sources = JSON.parse(decodeURIComponent(sourcesJson));
        sources.forEach(source => {
            const type = source.name.startsWith("X:") ? 'X' : (source.name.startsWith("WA:") ? 'whatsapp' : 'telegram');
            const name = source.name.replace("X: ", "").replace("WA: ", "");
            const id = source.id;
            openWindow(id, name, type);
        });
    } catch (e) { console.error("Error opening event chats", e); }
}

function checkSend(e, chatId, domId) { if(e.key === 'Enter') sendMsg(chatId, domId); }
async function sendMsg(chatId, domId) {
    const input = document.getElementById(`in-${domId}`);
    const text = input.value;
    await fetch(`${BRIDGE_URL}/api/messages/${chatId}`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({text})});
    input.value = '';
}

function escapeHtml(text) { if(!text) return ""; return text.replace(/&/g, "&").replace(/</g, "<"); }

function checkHealth() {
    fetch(`${BRIDGE_URL}/health`)
        .then(r => r.json())
        .then(d => {
            const dot = document.getElementById('statusDot');
            const text = document.getElementById('statusText');
            if (d.mcpInitialized) {
                if (dot) dot.classList.add('connected');
                if (text) { text.innerText = 'מחובר'; text.style.color = '#00ff88'; text.style.fontWeight = 'bold'; }
            } else {
                if (dot) dot.classList.remove('connected');
                if (text) { text.innerText = 'מתחבר...'; text.style.color = '#ccc'; }
            }
        }).catch(() => {
            const dot = document.getElementById('statusDot');
            const text = document.getElementById('statusText');
            if (dot) dot.classList.remove('connected');
            if (text) { text.innerText = 'מנותק'; text.style.color = '#ff4444'; }
        });
}

function makeResizable(el) {
    const resizerR = el.querySelector('.resizer-r');
    if(resizerR) { resizerR.addEventListener('mousedown', (e) => { e.preventDefault(); window.addEventListener('mousemove', resize); window.addEventListener('mouseup', stopResize); function resize(e) { el.style.width = (e.clientX - el.getBoundingClientRect().left) + 'px'; } function stopResize() { window.removeEventListener('mousemove', resize); } }); }
}

function updateSelectionUI() { document.getElementById('selectedCount').innerText = selectedChats.size; document.getElementById('btnBulkExport').disabled = selectedChats.size === 0; }
function openExportModal() { document.getElementById('exportOverlay').style.display = 'block'; }
function closeExportModal() { document.getElementById('exportOverlay').style.display = 'none'; }
function initSingleExport(id, name) { exportMode = 'single'; singleExportTarget = {id, name}; openExportModal(); }

// =====================================================
//  Channel Settings Modal
// =====================================================
var settingsChannelList = [];

window.openSettingsModal = function() {
    document.getElementById('settingsOverlay').style.display = 'block';
    loadSettingsChannels();
};

async function loadSettingsChannels() {
    try {
        const res = await fetch(`${BRIDGE_URL}/api/channels/list`);
        const data = await res.json();
        if (data.ok) {
            settingsChannelList = data.channels.map(c => ({ ...c }));
            renderSettingsChannels();
        }
    } catch(e) { console.error('loadSettingsChannels error', e); }
}

function renderSettingsChannels() {
    const list = document.getElementById('channelsSettingsList');
    if (!list) return;
    list.innerHTML = settingsChannelList.map((ch, idx) => `
        <div style="display:flex; align-items:center; justify-content:space-between; padding:8px 6px; margin-bottom:4px; background:rgba(255,255,255,0.05); border-radius:6px;">
            <div style="overflow:hidden;">
                <div style="font-size:0.9rem; font-weight:bold; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">@${ch.username}</div>
                <div style="font-size:0.75rem; opacity:0.6;">${ch.name}</div>
            </div>
            <div style="display:flex; align-items:center; gap:8px; flex-shrink:0; margin-right:6px;">
                <label style="cursor:pointer; font-size:0.8rem; white-space:nowrap;">
                    <input type="checkbox" ${ch.active ? 'checked' : ''} onchange="settingsChannelList[${idx}].active=this.checked"> פעיל
                </label>
                <button onclick="settingsChannelList.splice(${idx},1); renderSettingsChannels();" style="background:none;border:none;color:#ff4444;cursor:pointer;font-size:1rem;padding:0 2px;">✕</button>
            </div>
        </div>
    `).join('');
}

window.addNewChannelLocal = function() {
    const input = document.getElementById('newChannelInput');
    const val = (input.value || '').trim().replace(/^@/, '').replace('https://t.me/', '');
    if (!val) return;
    if (!settingsChannelList.find(c => c.username === val)) {
        settingsChannelList.push({ username: val, name: val, active: true });
        renderSettingsChannels();
    }
    input.value = '';
};

window.saveAndCloseSettings = async function() {
    try {
        await fetch(`${BRIDGE_URL}/api/channels/update_bulk`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ channels: settingsChannelList })
        });
    } catch(e) { console.error('saveAndCloseSettings error', e); }
    document.getElementById('settingsOverlay').style.display = 'none';
};

async function confirmExport() {
    const dateFrom = document.getElementById('exportDateFrom').value;
    const dateTo = document.getElementById('exportDateTo').value;
    closeExportModal();
    if (currentPlatform === 'telegram') {
        let payloadChats = [];
        if (exportMode === 'bulk') {
            selectedChats.forEach(key => {
                const parts = key.split(':::');
                const chatObj = { name: parts[1] };
                if (parts[2]) chatObj.username = parts[2]; else chatObj.chat_id = parts[0];
                payloadChats.push(chatObj);
            });
        } else {
            const chatObj = { name: singleExportTarget.name };
            if (String(singleExportTarget.id).match(/^-?\d+$/)) chatObj.chat_id = singleExportTarget.id;
            else chatObj.username = singleExportTarget.id;
            payloadChats.push(chatObj);
        }
        try {
            const res = await fetch(`${BRIDGE_URL}/api/export-multiple`, { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ chats: payloadChats, limit: 500, date_from: dateFrom, date_to: dateTo }) });
            const data = await res.json();
            if(data.ok) downloadFile(data.filename, data.content);
        } catch(e) { alert("תקלה בייצוא טלגרם"); }
    } else if (currentPlatform === 'X') {
         const tweets = lastFeedData.filter(m => m.type === 'twitter');
         const textContent = tweets.map(t => `[${t.time}] ${t.source}: ${t.text} (${t.link})`).join('\n\n');
         downloadFile(`twitter_export.txt`, textContent);
    } else {
        let content = "Weather Report:\n\n";
        for (let loc of selectedWeather) {
             try {
                const res = await fetch(`https://wttr.in/${loc}?format=j1`);
                const d = await res.json();
                const cur = d.current_condition[0];
                content += `Location: ${loc}\nTemp: ${cur.temp_C}C\nCondition: ${cur.weatherDesc[0].value}\nWind: ${cur.windspeedKmph} Kmph\n\n`;
             } catch(e){}
        }
        downloadFile("weather_report.txt", content);
    }
}
function downloadFile(filename, content) { const blob = new Blob([content], {type:'text/plain;charset=utf-8'}); const a = document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=filename; a.click(); }

// התנעת המערכת
window.addEventListener('DOMContentLoaded', loadViews);