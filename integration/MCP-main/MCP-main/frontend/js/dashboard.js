/* =========================================
   DASHBOARD CONTROLLER
   מטפל רק בתצוגה של מסך הדשבורד
   ========================================= */

let isDashboardActive = false;
let dashboardInterval = null;

// פונקציית הכניסה - מופעלת ע"י script.js כשעוברים לדשבורד
window.initDashboard = function() {
    console.log("🚀 Dashboard Loaded");
    isDashboardActive = true;

    // 1. הפעלת שעון מיידית
    updateDashClock();
    setInterval(updateDashClock, 1000);

    // 2. ביצוע רענון ראשוני של הנתונים
    refreshDashboardAll();

    // 3. הפעלת לולאת רענון כל 3 שניות (כדי שהמספרים ירוצו)
    if (dashboardInterval) clearInterval(dashboardInterval);
    dashboardInterval = setInterval(refreshDashboardAll, 3000);
}

// פונקציית יציאה - עוצרת רענונים כשעוברים למסך אחר (חוסך זיכרון)
window.stopDashboard = function() {
    isDashboardActive = false;
    if (dashboardInterval) clearInterval(dashboardInterval);
}

// === הפונקציה הראשית שמרעננת את כל הריבועים ===
async function refreshDashboardAll() {
    if (!isDashboardActive) return;

    await renderControlCenterWidget(); // ריבוע בקרה
    renderActiveChatsWidget();         // ריבוע צ'אטים פעילים
    renderPinnedWeatherWidget();       // ריבוע מזג אוויר
    renderFeedWidget();                // ריבוע פיד
}

/* --------------------------------------------------
   1. ריבוע מרכז בקרה (INTELOS COMMAND) - קבוע במסך
   -------------------------------------------------- */
async function renderControlCenterWidget() {
    const container = document.getElementById('d-control-inner');
    if (!container) return;

    try {
        // שימוש במשתנה BRIDGE_URL מקובץ ה-script.js הראשי
        const res = await fetch(`${window.BRIDGE_URL || 'http://localhost:3001'}/api/analysis/live`);
        const data = await res.json();
        
        if (data.ok && data.data) {
            const d = data.data;
            
            // עדכון המונים למעלה (בכותרת)
            const globalCounter = document.getElementById('dash-events-count');
            if(globalCounter) globalCounter.innerText = d.events.length;

            // הזרקת התוכן לתוך הריבוע
            container.innerHTML = `
                <div style="display:flex; justify-content:space-around; align-items:center; margin-bottom:15px; padding-bottom:10px; border-bottom:1px solid rgba(255,255,255,0.1);">
                    <div style="text-align:center;">
                        <div style="font-size:1.8rem; font-weight:bold; line-height:1;">${d.message_volume}</div>
                        <div style="font-size:0.7rem; opacity:0.6;">הודעות/דקה</div>
                    </div>
                    <div style="text-align:center;">
                        <div style="font-size:1.8rem; font-weight:bold; line-height:1; color:${d.events.length > 0 ? '#ef4444' : '#10b981'}">
                            ${d.events.length}
                        </div>
                        <div style="font-size:0.7rem; opacity:0.6;">אירועים חריגים</div>
                    </div>
                </div>

                <div class="dash-events-list" style="overflow-y:auto; height:calc(100% - 70px);">
                    ${d.events.length === 0 
                        ? '<div style="text-align:center; opacity:0.5; margin-top:20px;">✅ השגרה נשמרת</div>' 
                        : d.events.map(e => `
                            <div style="background:rgba(239,68,68,0.15); border-right:3px solid #ef4444; padding:8px; margin-bottom:6px; border-radius:4px;">
                                <div style="font-weight:bold; color:#fca5a5;">${e.keyword}</div>
                                <div style="display:flex; justify-content:space-between; font-size:0.75rem; opacity:0.8;">
                                    <span>${e.source_count} מקורות דיווח</span>
                                    <span>⚠️ גבוה</span>
                                </div>
                            </div>
                        `).join('')
                    }
                </div>
            `;
        }
    } catch (e) { console.error("Control Center Widget Error", e); }
}

/* --------------------------------------------------
   2. ריבוע צ'אטים פעילים (Active Chats)
   -------------------------------------------------- */
function renderActiveChatsWidget() {
    const container = document.getElementById('d-active-chats-list');
    // לוקח את המשתנה הגלובלי tgChats מ-script.js
    if (!container || !window.tgChats) return;

    // מיון: קודם צ'אטים עם הודעות שלא נקראו, ואז היתר
    const sortedChats = [...window.tgChats].sort((a, b) => {
        return (b.unread_count || 0) - (a.unread_count || 0);
    });

    // לוקחים את ה-5 הראשונים
    const topChats = sortedChats.slice(0, 5);

    container.innerHTML = topChats.map(chat => `
        <div onclick="openChatFromDashboard('${chat.id}', '${chat.name}')" 
             style="cursor:pointer; display:flex; justify-content:space-between; align-items:center; padding:10px 5px; border-bottom:1px solid rgba(255,255,255,0.05); transition:0.2s;">
            
            <div style="display:flex; align-items:center; gap:10px; overflow:hidden;">
                <div style="background:rgba(255,255,255,0.1); width:30px; height:30px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:0.8rem;">
                    ${chat.name.charAt(0)}
                </div>
                <div style="font-weight:500; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-size:0.9rem;">
                    ${chat.name}
                </div>
            </div>

            ${chat.unread_count > 0 
                ? `<div style="background:#10b981; color:#000; font-weight:bold; font-size:0.75rem; padding:2px 8px; border-radius:12px;">${chat.unread_count}</div>` 
                : `<div style="opacity:0.2; font-size:1.2rem;">›</div>`
            }
        </div>
    `).join('');
}

// פונקציית עזר למעבר מהיר לטלגרם בלחיצה
window.openChatFromDashboard = function(id, name) {
    // 1. החלף מסך לטלגרם (פונקציה מ-script.js)
    if(window.switchPlatform) window.switchPlatform('telegram');
    // 2. פתח את החלון הספציפי (פונקציה מ-script.js)
    if(window.openWindow) window.openWindow(id, name, 'telegram');
}

/* --------------------------------------------------
   3. ריבוע מזג אוויר וערים מוצמדות
   -------------------------------------------------- */
function renderPinnedWeatherWidget() {
    const container = document.getElementById('dash-weather-list');
    if (!container) return;

    // בודק אם יש ערים נעוצות גלובלית, אם לא - שם ברירת מחדל
    let citiesToShow = ['Jerusalem', 'Tel Aviv', 'Haifa'];
    if (window.pinned && window.pinned.weather && window.pinned.weather.length > 0) {
        citiesToShow = window.pinned.weather;
    }

    container.innerHTML = citiesToShow.slice(0, 4).map(city => {
        // מנסה למצוא שם בעברית אם קיים
        const displayName = window.getCityDisplayName ? window.getCityDisplayName(city) : city;
        
        return `
            <div style="background:linear-gradient(45deg, rgba(255,255,255,0.05), rgba(255,255,255,0.02)); 
                        border-radius:8px; padding:10px; display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <div>
                    <div style="font-weight:bold; font-size:0.95rem;">${displayName}</div>
                    <div style="font-size:0.7rem; opacity:0.6;">ניטור פעיל</div>
                </div>
                <div style="font-size:1.2rem;">🌤️</div> 
            </div>
        `;
    }).join('');
    
    // *הערה: אם רוצים טמפרטורה אמיתית, צריך לעשות fetch לכל עיר, אך זה עלול להאט את הדשבורד.
}

/* --------------------------------------------------
   4. ריבוע פיד (Raw Feed)
   -------------------------------------------------- */
function renderFeedWidget() {
    const container = document.getElementById('dash-feed-list');
    // משתנה גלובלי lastFeedData שמגיע מ-script.js
    if (!container || !window.lastFeedData) return;

    // מציג 8 אחרונים
    container.innerHTML = window.lastFeedData.slice(0, 8).map(item => {
        const isTw = item.type === 'twitter';
        const isWa = item.type === 'whatsapp';
        const color = isTw ? '#38bdf8' : (isWa ? '#25D366' : '#34d399');
        const icon = isTw ? '𝕏' : (isWa ? '💬' : '✈️');
        const label = item.source.replace('X: ', '').replace('WA: ', '');
        return `
            <div style="margin-bottom:10px; padding-bottom:10px; border-bottom:1px solid rgba(255,255,255,0.03);">
                <div style="display:flex; justify-content:space-between; font-size:0.75rem; margin-bottom:2px;">
                    <span style="color:${color}; font-weight:bold;">${icon} ${label}</span>
                    <span style="opacity:0.4;">${item.time}</span>
                </div>
                <div style="font-size:0.85rem; line-height:1.3; opacity:0.9;">
                    ${item.text.length > 70 ? item.text.substring(0, 70) + '...' : item.text}
                </div>
            </div>
        `;
    }).join('');
}

/* --------------------------------------------------
   שעון
   -------------------------------------------------- */
function updateDashClock() {
    const el = document.getElementById('dash-clock');
    if(el) {
        const now = new Date();
        el.innerText = now.toLocaleTimeString('he-IL', {hour12: false});
    }
}