/* js/gis.js */

window.gisLogic = {
    currentCityUrl: "https://jergisng.jerusalem.muni.il/baseWab/?config=../gisviewerngsupport/api/InjectingConfig&locale=he",
    cityData: {
        jerusalem: { name: "ירושלים", url: "https://jergisng.jerusalem.muni.il/baseWab/?config=../gisviewerngsupport/api/InjectingConfig&locale=he" },
        tlv: { name: "תל אביב", url: "https://gisn.tel-aviv.gov.il/IView2/index.aspx" },
        haifa: { name: "חיפה", url: "https://v5.gw.maptoo.co.il/haifa" },
        national: { name: "ארצי", url: "https://www.govmap.gov.il/map.html" }
    },
    switchCity: function(cityKey) {
        const data = this.cityData[cityKey];
        if (!data) return;
        this.currentCityUrl = data.url;
        const title = document.getElementById('gisTitle');
        if(title) title.innerText = `🗺️ GIS ${data.name} - תמונת מצב`;
        const frame = document.getElementById('gis-frame');
        if(frame) { frame.src = "about:blank"; setTimeout(() => { frame.src = data.url; }, 200); }
        this.updateTeams(cityKey);
    },
    updateTeams: function(cityKey) {
        const area = document.getElementById('gisTeamsArea');
        if(!area) return;
        if(cityKey === 'tlv') area.innerHTML = `<div class="team-status online"><span>סיירת סל"ע 2</span><span>חוף</span></div>`;
        else if(cityKey === 'haifa') area.innerHTML = `<div class="team-status online"><span>ניידת כרמל</span><span>מרכז</span></div>`;
        else area.innerHTML = `<div class="team-status online"><span>צוות סיור 1</span><span>בתנועה</span></div>`;
    },
    toggleSidebar: function() {
        const sidebar = document.getElementById('gisSidebar');
        if(sidebar) sidebar.classList.toggle('closed');
    },
    reloadMap: function() {
        const frame = document.getElementById('gis-frame');
        if (!frame) return;
        const src = frame.src;
        frame.src = 'about:blank';
        setTimeout(() => { frame.src = src; }, 200);
    },
    openExternal: function() { window.open(this.currentCityUrl, '_blank'); }
};