let currentDate = new Date();
let currentMonthEvents = [];
let selectedDateStr = new Date().toISOString().split('T')[0];

async function initCalendar() {
    renderCalendar();
    document.getElementById('cal-month-title').innerText += " (同步中...)";
    await fetchEvents();
}

function renderCalendar() {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const monthNames = ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"];
    document.getElementById('cal-month-title').innerText = `${year}年 ${monthNames[month]}`;

    const grid = document.getElementById('calendar-grid');
    grid.innerHTML = '';

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const today = new Date();

    // 填補空白
    for (let i = 0; i < firstDay; i++) {
        grid.innerHTML += `<div class="day-cell empty"></div>`;
    }

    // 畫日期
    for (let i = 1; i <= daysInMonth; i++) {
        // ★ 強制補 0，確保格式為 YYYY-MM-DD ★
        const mm = String(month + 1).padStart(2, '0');
        const dd = String(i).padStart(2, '0');
        const dateStr = `${year}-${mm}-${dd}`;

        const isToday = (i === today.getDate() && month === today.getMonth() && year === today.getFullYear());

        grid.innerHTML += `
            <div class="day-cell ${isToday ? 'today' : ''}" id="date-${dateStr}" onclick="selectDate('${dateStr}')">
                <div class="day-number">${i}</div>
                <div class="event-dots" id="dots-${dateStr}"></div>
            </div>`;
    }
}

async function fetchEvents() {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth() + 1;
    try {
        const res = await fetch(`/api/calendar/events?year=${year}&month=${month}`);
        const data = await res.json();

        // 移除 loading 文字
        const title = document.getElementById('cal-month-title').innerText;
        document.getElementById('cal-month-title').innerText = title.replace(" (同步中...)", "");

        if (data.error) return; // 未登入或錯誤

        currentMonthEvents = data.events || [];
        console.log(`[Calendar] 抓到 ${currentMonthEvents.length} 筆行程`);

        // ★ 畫紅點 ★
        currentMonthEvents.forEach(evt => {
            // Google 回傳可能是 2025-12-07T10:00:00 或 2025-12-07
            const dateKey = evt.start.split('T')[0];
            const container = document.getElementById(`dots-${dateKey}`);

            if (container && container.childElementCount < 4) {
                const dot = document.createElement('div');
                dot.className = 'event-dot'; // CSS 確保有這個 class
                container.appendChild(dot);
            }
        });

        if (document.getElementById(`date-${selectedDateStr}`)) {
            selectDate(selectedDateStr);
        }

    } catch (e) { console.error(e); }
}

function selectDate(dateStr) {
    selectedDateStr = dateStr;
    document.querySelectorAll('.day-cell').forEach(el => el.classList.remove('selected'));
    const cell = document.getElementById(`date-${dateStr}`);
    if (cell) cell.classList.add('selected');

    document.getElementById('selected-date-title').innerText = `${dateStr} 行程`;
    const list = document.getElementById('event-list');

    const events = currentMonthEvents.filter(e => e.start.startsWith(dateStr));

    if (events.length === 0) {
        list.innerHTML = '<div style="text-align:center; color:#666; margin-top:50px;">無行程</div>';
    } else {
        let html = '';
        events.forEach(e => {
            let time = "全天";
            if (e.start.includes('T')) {
                time = new Date(e.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
            }
            html += `
                <div class="event-card">
                    <div style="color:var(--accent); font-size:0.8rem; font-weight:bold;">${time}</div>
                    <div style="font-size:1rem;">${e.summary}</div>
                    <button onclick="deleteEvent('${e.id}')" style="position:absolute; top:15px; right:15px; background:transparent; border:none; color:#666; cursor:pointer;"><i class="fa-solid fa-trash"></i></button>
                </div>`;
        });
        list.innerHTML = html;
    }
}

async function addEvent() {
    const title = document.getElementById('new-event-input').value;
    if (!title) return;
    const fd = new FormData();
    fd.append('summary', title);
    fd.append('date', selectedDateStr);

    // 樂觀 UI
    const btn = document.querySelector('#event-list button') || document.activeElement;
    btn.innerText = '...';

    await fetch('/api/calendar/add', { method: 'POST', body: fd });
    document.getElementById('new-event-input').value = '';
    btn.innerText = '新增';
    fetchEvents();
}

async function deleteEvent(id) {
    if (!confirm('確定刪除此行程？')) return;
    const fd = new FormData();
    fd.append('event_id', id);
    await fetch('/api/calendar/delete', { method: 'POST', body: fd });
    fetchEvents();
}

function changeMonth(delta) {
    currentDate.setMonth(currentDate.getMonth() + delta);
    initCalendar();
}
function goToToday() {
    currentDate = new Date();
    selectedDateStr = currentDate.toISOString().split('T')[0];
    initCalendar();
}