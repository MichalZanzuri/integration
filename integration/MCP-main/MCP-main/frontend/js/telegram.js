/* js/telegram.js */

window.setTgTab = function(tab) {
    currentTgTab = tab;
    const btns = document.querySelectorAll('#app-telegram .tab-btn');
    btns.forEach(b => b.classList.remove('active'));
    if(event && event.target) event.target.classList.add('active');

    const searchInput = document.getElementById('tgSearch');
    if(searchInput) {
        searchInput.value = '';
        searchInput.placeholder = tab === 'private' ? "סנן צ'אטים..." : "חפש ערוץ ציבורי...";
    }
    
    if (tab === 'private') {
        window.loadTelegramData();
    } else {
        publicChats = [];
        renderList('telegram', []);
    }
}

window.handleTgSearch = function(e) { if (e.key === 'Enter') window.performTgSearch(); }

window.performTgSearch = async function() {
    const q = document.getElementById('tgSearch').value;
    if (currentTgTab === 'private') {
        const filtered = tgChats.filter(d => d.name.toLowerCase().includes(q.toLowerCase()));
        renderList('telegram', filtered);
    } else {
        if (!q) return;
        const container = document.getElementById('tgList');
        container.innerHTML = '<div style="padding:10px;text-align:center">מחפש...</div>';
        try {
            const res = await fetch(`${BRIDGE_URL}/api/search-public?q=${encodeURIComponent(q)}`);
            const data = await res.json();
            if (data.ok) {
                publicChats = data.results;
                renderList('telegram', publicChats);
            }
        } catch(e) { alert(e.message); }
    }
}

window.loadTelegramData = async function() {
    try {
        const res = await fetch(`${BRIDGE_URL}/api/dialogs`);
        const data = await res.json();
        if (data.ok) {
            tgChats = data.dialogs;
            if(currentTgTab === 'private') renderList('telegram', tgChats);
            renderPinned('telegram'); 
        }
    } catch(e){}
}