/* js/comms.js */

window.commsLogic = {
    pinnedChannels: new Set(),
    sources: {
        'kan11': { name: 'כאן 11', category: 'TV', type: 'video', url: 'https://kan11w.media.kan.org.il/hls/live/2105694/2105694/source1_4k/chunklist.m3u8' },
        'keshet12': { name: 'קשת 12', category: 'TV', type: 'video', url: 'https://mako-streaming.akamaized.net/stream/hls/live/2033791/k12makowad/index.m3u8?b-in-range=0-1800' },
        'reshet13': { name: 'רשת 13', category: 'TV', type: 'video', url: 'https://d198ztbnlup2iq.cloudfront.net/out/v1/2d9050c90fb94df8b78d1d98306a1a65/index.m3u8' },
        'ch14': { name: 'עכשיו 14', category: 'TV', type: 'video', url: 'https://r.il.cdn-redge.media/livehls/oil/ch14/live/ch14/live.livx/playlist.m3u8' },
        'knesset': { name: 'ערוץ הכנסת', category: 'TV', type: 'video', url: 'https://kneset.gostreaming.tv/p2-kneset/_definst_/myStream/playlist.m3u8' },
        'makan33': { name: 'מכאן 33', category: 'TV', type: 'video', url: 'https://kan33w.media.kan.org.il/hls/live/2105698/2105698/source1_4k/chunklist.m3u8' },
        'hidabroot': { name: 'הידברות', category: 'TV', type: 'video', url: 'https://cdn.cybercdn.live/HidabrootIL/Live97/playlist.m3u8' },
        'channel_econ': { name: 'ערוץ הכלכלה', category: 'TV', type: 'video', url: 'https://www.youtube.com/embed/FCSHBzUVLbM?autoplay=1' },
        'i24news_en': { name: 'i24 News (Intl)', category: 'Global', type: 'video', url: 'https://bcovlive-a.akamaihd.net/d89ede8094c741b7924120b27764153c/eu-central-1/5377161796001/profile_0/chunklist.m3u8' },
        'fox_news': { name: 'Fox News', category: 'Global', type: 'video', url: 'https://livetvde.net/k12/tracks-v1a1/mono.m3u8' },
        'cnn': { name: 'CNN', category: 'Global', type: 'video', url: 'https://livetvde.net/cusa/index.m3u8' },
        'france24': { name: 'France 24', category: 'Global', type: 'video', url: 'https://www.youtube.com/embed/Ap-UM1O9RBU?autoplay=1' },
        'aljazeera': { name: 'Al Jazeera', category: 'Global', type: 'video', url: 'https://www.youtube.com/embed/gCNeDWCI0vo?autoplay=1' },
        'dwnews': { name: 'DW News', category: 'Global', type: 'video', url: 'https://www.youtube.com/embed/LuKwFajn37U?autoplay=1' },
        'rt_news': { name: 'Russia Today', category: 'Global', type: 'video', url: 'https://rt-glb.rttv.com/dvr/rtnews/playlist.m3u8' },
        'current_time': { name: 'Настоящее Время', category: 'Global', type: 'video', url: 'https://www.youtube.com/embed/t9Ilev-uk4w?autoplay=1' },
        'galatz': { name: 'גלי צה"ל', category: 'Radio', type: 'audio', url: 'https://glzwizzlv.bynetcdn.com/glz_mp3' },
        'galgalatz': { name: 'גלגלצ', category: 'Radio', type: 'audio', url: 'https://glzwizzlv.bynetcdn.com/glglz_mp3' },
        'reshetb': { name: 'כאן ב\'', category: 'Radio', type: 'audio', url: 'https://kanliveicy.media.kan.org.il/icy/kanbet_mp3' },
        'kan88': { name: 'כאן 88', category: 'Radio', type: 'audio', url: 'https://kanliveicy.media.kan.org.il/icy/kan88_mp3' },
        'kan_gimel': { name: 'כאן גימל', category: 'Radio', type: 'audio', url: 'https://kanliveicy.media.kan.org.il/icy/kangimel_mp3' },
        'kan_moreshet': { name: 'כאן מורשת', category: 'Radio', type: 'audio', url: 'https://kanliveicy.media.kan.org.il/icy/kanmoreshet_mp3' },
        'eco99': { name: 'Eco 99fm', category: 'Radio', type: 'audio', url: 'https://eco01.livecdn.biz/eco99fm' },
        'radiodarom': { name: 'רדיו דרום', category: 'Radio', type: 'audio', url: 'https://radiodarom.livecdn.biz/radiodarom' },
        '103fm': { name: '103FM', category: 'Radio', type: 'audio', url: 'https://trafvic.radiodeejay.co.il/t/ic/103fm' },
        'radius100': { name: 'רדיוס 100FM', category: 'Radio', type: 'audio', url: 'https://cdn.cybercdn.live/Radius100FM/Live/icecast.audio' },
        'kol_chai': { name: 'קול חי', category: 'Radio', type: 'audio', url: 'https://cdn.cybercdn.live/Kol_Hai/Live/icecast.audio' },
        'kol_barama': { name: 'קול ברמה', category: 'Radio', type: 'audio', url: 'https://cdn.cybercdn.live/Kol_Barama/Live/icecast.audio' },
        'galey_israel': { name: 'גלי ישראל', category: 'Radio', type: 'audio', url: 'https://live.galeyisrael.co.il/galey-israel' }
    },

    init: function() { this.renderSideList(); },
    handleSearch: function(val) { this.renderSideList(val); },

    renderSideList: function(filter = "") {
        const container = document.getElementById('commsChannelsArea');
        if (!container) return;
        container.innerHTML = ''; 
        const lowerFilter = filter.toLowerCase();
        const allKeys = Object.keys(this.sources);

        if (filter) {
            const matches = allKeys.filter(key => this.sources[key].name.toLowerCase().includes(lowerFilter));
            if (matches.length === 0) { container.innerHTML = '<div style="text-align:center;color:#888;padding:10px;">לא נמצאו ערוצים</div>'; } 
            else { matches.forEach(key => container.appendChild(this.createChannelItem(key))); }
        } else {
            this.renderCategoryBlock(container, allKeys, 'TV', '📺 טלוויזיה');
            this.renderCategoryBlock(container, allKeys, 'Global', '🌍 חדשות חו"ל');
            this.renderCategoryBlock(container, allKeys, 'Radio', '📻 רדיו');
        }
    },

    renderCategoryBlock: function(container, allKeys, catName, displayTitle) {
        const catKeys = allKeys.filter(key => this.sources[key].category === catName);
        if (catKeys.length > 0) {
            const header = document.createElement('div');
            header.style.cssText = "color:#94a3b8; font-size:0.8rem; font-weight:bold; margin:15px 0 5px 0; border-bottom:1px solid #334155; padding-bottom:3px;";
            header.innerText = displayTitle;
            container.appendChild(header);
            catKeys.forEach(key => { container.appendChild(this.createChannelItem(key)); });
        }
    },

    createChannelItem: function(key) {
        const source = this.sources[key];
        const isPinned = this.pinnedChannels.has(key);
        const div = document.createElement('div');
        div.className = 'channel-list-item';
        div.onclick = () => this.openStream(key);
        div.innerHTML = `
            <div style="display:flex; align-items:center; gap:8px;">
                <span class="ch-type-icon">${source.type === 'video' ? '📺' : '📻'}</span>
                <span class="ch-name-text">${source.name}</span>
            </div>
            <button class="pin-btn-small ${isPinned ? 'active' : ''}" onclick="event.stopPropagation(); window.commsLogic.togglePin('${key}')">${isPinned ? '📌' : '📍'}</button>
        `;
        return div;
    },

    openStream: function(key) {
        const source = this.sources[key];
        if (!source) return;
        this.createWindow(source.name, source.type, source.url);
    },

    togglePin: function(key) {
        if (this.pinnedChannels.has(key)) this.pinnedChannels.delete(key);
        else this.pinnedChannels.add(key);
        this.renderSideList(document.getElementById('commsSearchInput')?.value || "");
    },

    openAllPinned: function() {
        if (this.pinnedChannels.size === 0) { alert("לא נבחרו ערוצים לנעיצה"); return; }
        this.pinnedChannels.forEach(key => this.openStream(key));
    },

    createWindow: function(name, type, url) {
        const uniqueId = 'stream-' + Date.now() + Math.floor(Math.random() * 1000);
        if (type === 'video') {
            const container = document.getElementById('activeVideoContainer');
            if (!container) return;
            const empty = container.querySelector('.empty-placeholder');
            if (empty) empty.style.display = 'none';
            const div = document.createElement('div');
            div.className = 'video-card';
            div.id = uniqueId;
            div.innerHTML = `
                <div class="video-header-overlay"><span>${name}</span><button onclick="document.getElementById('${uniqueId}').remove()">✕</button></div>
                <iframe src="${url}" allow="autoplay; encrypted-media" allowfullscreen></iframe>
            `;
            container.appendChild(div);
        } else if (type === 'audio') {
            const container = document.getElementById('activeAudioContainer');
            if (!container) return;
            const empty = container.querySelector('.empty-placeholder');
            if (empty) empty.style.display = 'none';
            const div = document.createElement('div');
            div.className = 'audio-card';
            div.id = uniqueId;
            div.innerHTML = `
                <div style="display:flex; align-items:center; gap:10px;"><div class="audio-icon-anim">📻</div><strong>${name}</strong></div>
                <audio controls autoplay src="${url}"></audio>
                <button class="btn-close-audio" onclick="document.getElementById('${uniqueId}').remove()">✕</button>
            `;
            container.appendChild(div);
        }
    },

    addCustomChannel: function() {
        const name = document.getElementById('customStreamName').value;
        const url = document.getElementById('customStreamUrl').value;
        const type = document.getElementById('customStreamType').value;
        if (!name || !url) return;
        let finalUrl = url;
        if (type === 'video' && url.includes('youtube.com/watch?v=')) finalUrl = url.replace('watch?v=', 'embed/');
        this.createWindow(name, type, finalUrl);
        document.getElementById('customStreamName').value = '';
        document.getElementById('customStreamUrl').value = '';
    }
};