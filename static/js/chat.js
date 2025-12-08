let ws;

document.addEventListener('DOMContentLoaded', initChat);

function initChat() {
    loadChatHistory();
    connectWebSocket();
}

// 1. 建立 WebSocket 連線
function connectWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    // 連線到後端 /api/chat/ws
    ws = new WebSocket(`${protocol}://${window.location.host}/api/chat/ws`);

    ws.onmessage = function (event) {
        // 收到 Redis 推播的訊息
        const msg = JSON.parse(event.data);
        renderMessage(msg);
    };

    ws.onclose = function () {
        // 斷線重連機制
        console.log("WS Disconnected. Retry in 3s...");
        setTimeout(connectWebSocket, 3000);
    };
}

// 2. 載入歷史紀錄
async function loadChatHistory() {
    try {
        const res = await fetch('/api/chat/history');
        const data = await res.json();
        const container = document.getElementById('chat-messages');

        if (data.messages && data.messages.length > 0) {
            container.innerHTML = ''; // 清空預設畫面
            data.messages.forEach(msg => {
                renderMessage(msg, false); // false = 不滾動到底部(如果是歷史)
            });
            scrollToBottom();
        }
    } catch (e) { }
}

// 3. 發送訊息
async function sendChat() {
    const input = document.getElementById('chat-input');
    const content = input.value.trim();
    if (!content) return;

    input.value = ''; // 立即清空

    // 使用 HTTP POST 發送 (簡單穩定)
    await fetch(`/api/chat/send?content=${encodeURIComponent(content)}`, {
        method: 'POST'
    });
    // 不需要手動 render，因為 WebSocket 會推播回來
}

// 4. 渲染訊息氣泡
function renderMessage(msg, autoScroll = true) {
    const container = document.getElementById('chat-messages');

    // 移除預設提示
    if (container.querySelector('p')) container.innerHTML = '';

    const div = document.createElement('div');

    // 判斷類型
    if (msg.type === 'link') {
        div.className = 'msg-bubble link';
        div.innerHTML = `
            <div style="display:flex; align-items:center; gap:10px;">
                <i class="fa-solid fa-link"></i> 
                <a href="${msg.content}" target="_blank" style="color:#40a9ff; text-decoration:none; word-break:break-all;">${msg.content}</a>
            </div>
            <div class="msg-time">${msg.time}</div>`;
        div.onclick = () => window.open(msg.content, '_blank');
    } else {
        div.className = 'msg-bubble';
        div.innerHTML = `
            ${msg.content}
            <div class="msg-time">${msg.time}</div>`;
    }

    container.appendChild(div);
    if (autoScroll) scrollToBottom();
}

function scrollToBottom() {
    const container = document.getElementById('chat-messages');
    container.scrollTop = container.scrollHeight;
}