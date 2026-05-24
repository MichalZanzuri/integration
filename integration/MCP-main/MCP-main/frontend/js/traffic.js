/* js/traffic.js */

window.openTrafficMap = async function(lat, lon, title) {
    const workspace = document.getElementById('ws-traffic');
    if (!workspace) return;
    const domId = `win-traffic-${String(lat).replace('.', '_')}_${String(lon).replace('.', '_')}`;
    const empty = workspace.querySelector('.empty-state');
    if (empty) empty.style.display = 'none';

    if (document.getElementById(domId)) {
        document.getElementById(domId).scrollIntoView({ behavior: 'smooth', inline: 'center' });
        return;
    }
    const win = document.createElement('div');
    win.className = 'chat-window wz-theme';
    win.id = domId;
    win.dataset.type = 'traffic';
    
    win.innerHTML = `
        <div class="resizer-r"></div><div class="resizer-b"></div><div class="resizer-corner"></div>
        <div class="window-header"><div class="window-title">🧭 מפה חיה: ${title}</div><button class="btn-icon" onclick="this.closest('.chat-window').remove()">✕</button></div>
        <div class="window-messages" id="map-body-${domId}"><div style="text-align:center; padding:20px;">טוען נתוני תנועה...</div></div>
    `;
    workspace.appendChild(win);
    makeResizable(win);

    try {
        const response = await fetch(`${BRIDGE_URL}/api/waze/iframe?lat=${lat}&lon=${lon}&zoom=14&lang=he`);
        const data = await response.json();
        const wazeDeepLink = `https://waze.com/ul?ll=${lat},${lon}&navigate=yes`;
        const googleDeepLink = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}&travelmode=driving`;
        const container = document.getElementById(`map-body-${domId}`);
        container.innerHTML = `
            <div class="nav-links-bar" style="display:flex; gap:10px; padding:8px; background:rgba(0,0,0,0.3);">
                <a href="${wazeDeepLink}" target="_blank" class="nav-btn btn-waze" style="background:#33cc66; color:black; padding:5px 10px; border-radius:4px; text-decoration:none; font-weight:bold; font-size:0.8rem;">פתח ב-Waze</a>
                <a href="${googleDeepLink}" target="_blank" class="nav-btn btn-google" style="background:#4285f4; color:white; padding:5px 10px; border-radius:4px; text-decoration:none; font-weight:bold; font-size:0.8rem;">פתח ב-Google Maps</a>
            </div>
            <iframe src="${data.embed}" style="width:100%; height:calc(100% - 40px); border:0; border-radius:0 0 8px 8px;"></iframe>
        `;
    } catch (e) {
        document.getElementById(`map-body-${domId}`).innerHTML = `<div style="color:red; padding:20px;">שגיאה בחיבור לשרת המפות</div>`;
    }
};

window.startGoogleRoute = function (domId, fallbackLat, fallbackLon) {
    const originEl = document.getElementById(`gmaps-origin-${domId}`);
    const destEl = document.getElementById(`gmaps-dest-${domId}`);
    const originRaw = (originEl?.value || '').trim();
    const dest = (destEl?.value || '').trim();
    if (!dest) { alert("נא להזין יעד"); return; }
    const origin = originRaw ? originRaw : `${fallbackLat},${fallbackLon}`;
    const iframeUrl = `https://www.google.com/maps?output=embed&dirflg=d&saddr=${encodeURIComponent(origin)}&daddr=${encodeURIComponent(dest)}`;
    const externalUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(dest)}&travelmode=driving`;
    const frame = document.getElementById(`gmaps-frame-${domId}`);
    const openBtn = document.getElementById(`gmaps-open-external-${domId}`);
    if (frame) frame.src = iframeUrl;
    if (openBtn) { openBtn.href = externalUrl; openBtn.style.display = 'inline-block'; }
};

window.searchAndOpenMap = async function () {
    const q = document.getElementById('trafficSearchInput')?.value?.trim();
    if (!q) return;
    const workspace = document.getElementById('ws-traffic');
    if (!workspace) return;
    const domId = `win-traffic-q-${encodeURIComponent(q).replace(/%/g, '_')}`;
    const empty = workspace.querySelector('.empty-state');
    if (empty) empty.style.display = 'none';
    if (document.getElementById(domId)) { document.getElementById(domId).scrollIntoView({ behavior: 'smooth', inline: 'center' }); return; }
    const mapSrc = `https://www.google.com/maps?q=${encodeURIComponent(q)}&z=14&output=embed`;
    const win = document.createElement('div');
    win.className = 'chat-window wz-theme';
    win.id = domId;
    win.dataset.type = 'traffic';
    win.dataset.id = q;
    win.innerHTML = `
        <div class="resizer-r"></div><div class="resizer-b"></div><div class="resizer-corner"></div>
        <div class="window-header"><div class="window-title">🧭 מפה: ${escapeHtml(q)}</div><button class="btn-icon" onclick="this.closest('.chat-window').remove()">✕</button></div>
        <div class="window-messages" style="padding:0;">
            <div class="nav-links-bar" style="display:flex; flex-wrap:wrap; gap:8px; padding:10px; background:rgba(0,0,0,0.28); align-items:center;">
                <div style="font-weight:700;">מסלול:</div>
                <input id="gmaps-origin-${domId}" type="text" placeholder="מוצא" style="flex:1; min-width:180px; padding:7px 10px; border-radius:6px; border:1px solid rgba(255,255,255,0.25); background:rgba(0,0,0,0.25); color:#fff;" />
                <input id="gmaps-dest-${domId}" type="text" placeholder="יעד" style="flex:1; min-width:180px; padding:7px 10px; border-radius:6px; border:1px solid rgba(255,255,255,0.25); background:rgba(0,0,0,0.25); color:#fff;" value="${escapeHtml(q)}" />
                <button onclick="startGoogleRoute('${domId}', 32.0853, 34.7818)" style="background:#33cc66; color:black; padding:7px 10px; border-radius:6px; border:none; font-weight:800; cursor:pointer;">התחל מסלול</button>
                <a id="gmaps-open-external-${domId}" href="#" target="_blank" style="display:none; background:#33cc66; color:black; padding:7px 10px; border-radius:6px; text-decoration:none; font-weight:800;">לפתוח ב-Google Maps</a>
            </div>
            <iframe id="gmaps-frame-${domId}" src="${mapSrc}" style="width:100%; height:calc(100% - 88px); border:0; border-radius:0 0 10px 10px;" allowfullscreen></iframe>
        </div>
    `;
    workspace.appendChild(win);
    makeResizable(win);
};

window.openMyLocationTrafficMap = function () {
    return new Promise((resolve) => {
        if (!navigator.geolocation) { alert('דפדפן לא תומך במיקום'); window.openTrafficMap(32.0853, 34.7818, 'תל אביב'); resolve(); return; }
        navigator.geolocation.getCurrentPosition(
            (pos) => { window.openTrafficMap(pos.coords.latitude, pos.coords.longitude, 'המיקום שלי'); resolve(); },
            () => { alert('לא הצלחתי לקבל מיקום'); window.openTrafficMap(32.0853, 34.7818, 'תל אביב'); resolve(); },
            { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
        );
    });
};

window.initTraffic = async function () { if (__trafficInitialized) return; __trafficInitialized = true; };