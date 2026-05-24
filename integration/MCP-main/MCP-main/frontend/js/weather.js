/* js/weather.js */

window.renderWeatherList = function() {
    const pinnedSection = document.getElementById('wePinnedSection');
    const pinnedList = document.getElementById('wePinnedList');
    const regularList = document.getElementById('weRegularList');
    if(!pinnedList || !regularList) return;

    pinnedList.innerHTML = '';
    regularList.innerHTML = '';

    if (pinned.weather && pinned.weather.length > 0) {
        if (pinnedSection) pinnedSection.style.display = 'block';
        pinned.weather.forEach(loc => pinnedList.appendChild(window.createWeatherItem(loc, true)));
    } else {
        if (pinnedSection) pinnedSection.style.display = 'none';
    }

    weLocations.forEach(loc => {
        if (pinned.weather.includes(loc)) return;
        regularList.appendChild(window.createWeatherItem(loc, false));
    });
    localStorage.setItem('mcp_we_locations', JSON.stringify(weLocations));
    localStorage.setItem('mcp_pinned_v3', JSON.stringify(pinned));
}

window.openAllPinnedWeather = function() {
    if(!pinned.weather.length) return;
    pinned.weather.forEach((loc, i) => {
        setTimeout(() => openWindow(loc, getCityDisplayName(loc), 'weather'), i * 200);
    });
}

window.createWeatherItem = function(loc, isPinned) {
    const div = document.createElement('div');
    div.className = 'list-item';
    const displayName = getCityDisplayName(loc);
    const pinColor = isPinned ? '#fbbf24' : '#666';
    const pinClass = isPinned ? 'active' : '';

    div.innerHTML = `
        <span class="pin-icon ${pinClass}" style="cursor:pointer; color:${pinColor}; font-size:1.1rem;" onclick="toggleWeatherPin('${loc}', event)">📌</span>
        <div class="item-info" onclick="openWindow('${loc}', '${displayName}', 'weather')">
            <div class="item-name" style="font-weight:bold;">${displayName}</div>
            <div class="item-type" style="font-size:0.75rem; opacity:0.7">ניטור אקלים</div>
        </div>
        <button onclick="removeWeather('${loc}')" style="background:none;border:none;color:#ff4444;cursor:pointer;font-size:1rem; padding:0 5px;">✕</button>
    `;
    return div;
}

window.handleWeatherSearch = function(e) {
    const val = e.target.value.toLowerCase();
    const drop = document.getElementById('weSuggestions');
    if (val.length < 2) { drop.style.display = 'none'; return; }

    const matches = cityDatabase.filter(c => c.en.toLowerCase().includes(val) || c.he.includes(val));

    if (matches.length > 0) {
        drop.innerHTML = matches.map(city => `
            <div class="suggestion-item" onclick="selectWeatherCity('${city.en}')" style="padding:10px; cursor:pointer; border-bottom:1px solid rgba(255,255,255,0.05);">
                <span style="font-weight:bold; color:#fff;">${city.he}</span>
                <span style="font-size:0.8rem; color:#888; float:left;">${city.en}</span>
            </div>
        `).join('');
        drop.style.display = 'block';
    } else { drop.style.display = 'none'; }
}

window.selectWeatherCity = function(englishName) {
    document.getElementById('weSuggestions').style.display = 'none';
    document.getElementById('weSearch').value = englishName;
    window.addWeatherLocationFromInput();
}

window.addWeatherLocationFromInput = function() {
    const inputEl = document.getElementById('weSearch');
    let val = inputEl.value.trim();
    if (!val) return; 
    
    const foundByHebrew = cityDatabase.find(c => c.he === val);
    if (foundByHebrew) val = foundByHebrew.en;
    
    const exists = weLocations.some(loc => loc.toLowerCase() === val.toLowerCase());
    if (!exists) {
        weLocations.push(val);
        window.renderWeatherList();
    }
    const displayName = getCityDisplayName(val);
    openWindow(val, displayName, 'weather');
    inputEl.value = '';
    document.getElementById('weSuggestions').style.display = 'none';
}

window.toggleWeatherPin = function(loc, e) {
    e.stopPropagation();
    if (pinned.weather.includes(loc)) pinned.weather = pinned.weather.filter(i => i !== loc);
    else { pinned.weather.push(loc); if(!weLocations.includes(loc)) weLocations.push(loc); }
    window.renderWeatherList();
}

window.removeWeather = function(val) {
    weLocations = weLocations.filter(x => x !== val);
    pinned.weather = pinned.weather.filter(x => x !== val);
    window.renderWeatherList();
}

window.exportWeatherReport = async function() {
    const locs = weLocations.length > 0 ? weLocations : ['Tel Aviv', 'Jerusalem', 'Haifa'];
    let content = `דוח מזג אוויר — ${new Date().toLocaleString('he-IL')}\n${'='.repeat(40)}\n\n`;
    for (const loc of locs) {
        const displayName = window.getCityDisplayName ? window.getCityDisplayName(loc) : loc;
        try {
            const res = await fetch(`https://wttr.in/${encodeURIComponent(loc)}?format=j1`);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const d = await res.json();
            const cur = d.current_condition[0];
            content += `📍 ${displayName}\n`;
            content += `   טמפרטורה: ${cur.temp_C}°C (מורגש: ${cur.FeelsLikeC}°C)\n`;
            content += `   מזג אוויר: ${cur.weatherDesc[0].value}\n`;
            content += `   לחות: ${cur.humidity}%\n`;
            content += `   רוח: ${cur.windspeedKmph} קמ"ש\n\n`;
        } catch(e) {
            content += `📍 ${displayName}: שגיאה בטעינת נתונים\n\n`;
        }
    }
    const blob = new Blob(['﻿' + content], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `weather_${new Date().toISOString().slice(0,10)}.txt`;
    a.click();
};