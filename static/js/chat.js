// ... (前面 WebSocket 連線邏輯保持不變) ...
let ws;

if (!window.QRCode) {
    const script = document.createElement('script');
    script.src = "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";
    document.head.appendChild(script);
}

document.addEventListener('DOMContentLoaded', initChat);

function initChat() {
    loadChatHistory();
    connectWebSocket();
}

function connectWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    ws = new WebSocket(`${protocol}://${window.location.host}/api/chat/ws`);
    ws.onmessage = (event) => {
        const payload = JSON.parse(event.data);
        if (payload.type === 'new_message') renderMessage(payload.data);
        else if (payload.type === 'system' && payload.action === 'reload') loadChatHistory();
    };
    ws.onclose = () => setTimeout(connectWebSocket, 3000);
}

async function loadChatHistory() {
    try {
        const res = await fetch('/api/chat/history');
        const data = await res.json();
        const container = document.getElementById('chat-messages');
        container.innerHTML = '';
        if (data.messages && data.messages.length > 0) {
            data.messages.forEach(msg => renderMessage(msg, false));
            scrollToBottom();
        } else {
            container.innerHTML = `<div style="text-align:center; color:#666; margin-top:50px;"><i class="fa-solid fa-paper-plane" style="font-size:3rem; margin-bottom:15px; opacity:0.3;"></i><p>跨裝置傳送門</p><button class="btn-tool" onclick="showQrCode()" style="width:auto; padding:5px 15px; margin-top:10px;">📱 手機連線</button></div>`;
        }
    } catch (e) { }
}

async function sendChat() {
    const input = document.getElementById('chat-input');
    const content = input.value.trim();
    if (!content) return;
    input.value = '';
    // 按鈕給個反饋
    const btn = document.querySelector('.chat-input-area .btn-tool');
    btn.style.transform = "scale(0.9)";
    setTimeout(() => btn.style.transform = "scale(1)", 100);

    await fetch(`/api/chat/send?content=${encodeURIComponent(content)}`, { method: 'POST' });
}

// ★ 核心渲染 ★
function renderMessage(msg, autoScroll = true) {
    const container = document.getElementById('chat-messages');
    if (container.querySelector('p')) container.innerHTML = '';

    const wrapper = document.createElement('div');
    wrapper.className = 'msg-wrapper';

    let contentHtml = '';
    let bubbleClass = 'msg-bubble';

    // 1. 圖片
    if (msg.type === 'image') {
        bubbleClass += ' image-card';
        contentHtml = `<a href="${msg.content}" target="_blank"><img src="${msg.content}" class="chat-image" onload="scrollToBottom()"></a>`;
    }
    // 2. 連結 (有預覽圖)
    else if (msg.type === 'link' && msg.meta) {
        bubbleClass += ' preview-card';
        const imgHtml = msg.meta.image ? `<img src="${msg.meta.image}" class="preview-img">` : '';
        let domain = '';
        try { domain = new URL(msg.content).hostname; } catch (e) { }

        contentHtml = `
            ${imgHtml}
            <div class="preview-info">
                <div class="preview-title">${msg.meta.title}</div>
                <div class="preview-desc">${msg.meta.description || ''}</div>
                <div class="preview-domain"><i class="fa-solid fa-link"></i> ${domain}</div>
            </div>`;

        wrapper.onclick = (e) => { if (!e.target.closest('.msg-actions')) window.open(msg.content, '_blank'); };
    }
    // 3. 普通連結 (無預覽圖)
    else if (msg.type === 'link') {
        bubbleClass += ' link-card';
        contentHtml = `<i class="fa-solid fa-globe"></i> <span style="text-decoration:underline;">${msg.content}</span>`;
        wrapper.onclick = (e) => { if (!e.target.closest('.msg-actions')) window.open(msg.content, '_blank'); };
    }
    // 4. 純文字
    else {
        bubbleClass += ' text-card';
        contentHtml = `${msg.content}`;
    }

    // 複製按鈕 (如果是文字)
    let copyBtn = '';
    if (msg.type === 'text') {
        copyBtn = `<button class="copy-btn" onclick="copyToClipboard('${encodeURIComponent(msg.content)}', this)"><i class="fa-regular fa-copy"></i></button>`;
    }

    const encodedContent = encodeURIComponent(msg.content);

    wrapper.innerHTML = `
        <div class="msg-actions">
            <button class="msg-btn" onclick="openEditChatModal('${msg.id}', '${encodedContent}')"><i class="fa-solid fa-pen"></i></button>
            <button class="msg-btn del" onclick="deleteMessage('${msg.id}')"><i class="fa-solid fa-trash"></i></button>
        </div>
        ${copyBtn}
        <div class="${bubbleClass}">
            ${contentHtml}
        </div>
        <div class="msg-time">${msg.time}</div>
    `;

    container.appendChild(wrapper);
    if (autoScroll) scrollToBottom();
}

function scrollToBottom() {
    const container = document.getElementById('chat-messages');
    container.scrollTop = container.scrollHeight;
}

// ... (copyToClipboard, showQrCode, CRUD, Modal 邏輯保持不變) ...
function copyToClipboard(text, btn) {
    const decoded = decodeURIComponent(text);
    navigator.clipboard.writeText(decoded).then(() => {
        const originalIcon = btn.innerHTML;
        btn.innerHTML = '<i class="fa-solid fa-check" style="color:var(--accent);"></i>';
        setTimeout(() => btn.innerHTML = originalIcon, 1500);
    });
}
async function showQrCode() {
    const modal = document.getElementById('qr-modal');
    const container = document.getElementById('qrcode-container');
    container.innerHTML = '<p style="color:#000;">取得 IP...</p>';
    modal.style.display = 'flex';
    try {
        const res = await fetch('/api/chat/ip');
        const data = await res.json();
        container.innerHTML = '';
        new QRCode(container, { text: data.url, width: 170, height: 170, colorDark: "#000000", colorLight: "#ffffff", correctLevel: QRCode.CorrectLevel.H });
        document.getElementById('qr-ip-text').innerText = data.url;
    } catch (e) { container.innerHTML = '失敗'; }
}
function closeQrModal() { document.getElementById('qr-modal').style.display = 'none'; }
async function deleteMessage(id) { showConfirmModal('刪除', '確定刪除？', async () => { const fd = new FormData(); fd.append('msg_id', id); await fetch('/api/chat/delete', { method: 'POST', body: fd }); }); }
async function clearAllChat() { showConfirmModal('清空', '確定刪除所有？', async () => { await fetch('/api/chat/clear', { method: 'POST' }); }); }
function openEditChatModal(id, content) { document.getElementById('edit-msg-id').value = id; document.getElementById('edit-msg-content').value = decodeURIComponent(content); document.getElementById('edit-chat-modal').style.display = 'flex'; }
function closeEditChatModal() { document.getElementById('edit-chat-modal').style.display = 'none'; }
async function submitEditChat() { const id = document.getElementById('edit-msg-id').value; const content = document.getElementById('edit-msg-content').value; if (!content.trim()) return; const fd = new FormData(); fd.append('msg_id', id); fd.append('new_content', content); await fetch('/api/chat/edit', { method: 'POST', body: fd }); closeEditChatModal(); }