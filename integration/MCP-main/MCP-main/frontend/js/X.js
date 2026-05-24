/* js/twitter.js */

window.renderTwitterList = function() {
    const container = document.getElementById('twList');
    if(!container) return;
    container.innerHTML = '';
    twKeywords.forEach(kw => {
        if (pinned.X.some(p => p.id === kw)) return; 
        container.appendChild(createListItem(kw, kw, 'X'));
    });
    localStorage.setItem('mcp_tw_keywords', JSON.stringify(twKeywords));
}

window.addTwitterWatch = function() {
    const val = document.getElementById('twSearch').value.trim();
    if (val && !twKeywords.includes(val)) {
        twKeywords.push(val);
        window.renderTwitterList();
        document.getElementById('twSearch').value = '';
        document.getElementById('twSuggestions').style.display = 'none';
    }
}

window.handleTwitterAutocomplete = function(e) {
    const query = e.target.value;
    const dropdown = document.getElementById('twSuggestions');
    if (searchTimer) clearTimeout(searchTimer);
    if (!query || query.length < 2) { dropdown.style.display = 'none'; return; }
    
    searchTimer = setTimeout(async () => {
        try {
            const res = await fetch(`${BRIDGE_URL}/api/search-public?q=${encodeURIComponent(query)}`);
            const data = await res.json();
            if (data.ok && data.results.length) {
                dropdown.innerHTML = data.results.filter(x=>x.username).map(x => `
                    <div class="suggestion-item" onclick="selectTwSuggestion('${x.username}')">
                        <b>${x.name}</b> <span style="color:#888">@${x.username}</span>
                    </div>
                `).join('');
                dropdown.style.display = 'block';
            }
        } catch(e){}
    }, 500);
}

window.selectTwSuggestion = function(val) {
    document.getElementById('twSearch').value = val;
    document.getElementById('twSuggestions').style.display = 'none';
}

window.removeTw = function(val) {
    twKeywords = twKeywords.filter(k => k !== val);
    window.renderTwitterList();
}