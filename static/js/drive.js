let currentFolderId = 'root';
let layoutMode = 'grid';
let currentFilesData = [];
let folderStack = [];

function handleContainerClick(event) {
    if (event.target.classList.contains('grid-files') ||
        event.target.classList.contains('file-container-wrapper') ||
        event.target.classList.contains('list-files')) {
        document.querySelectorAll('.file-card').forEach(el => el.classList.remove('selected'));
        document.getElementById('preview-area').innerHTML = `
            <div class="preview-placeholder">
                <i class="fa-regular fa-file" style="font-size:4rem; opacity:0.3; margin-bottom:15px;"></i>
                <p>點選檔案以檢視預覽</p>
            </div>`;
    }
}

function switchLayout(mode) {
    layoutMode = mode;
    const c = document.getElementById('file-container');
    document.getElementById('btn-grid').classList.toggle('active', mode === 'grid');
    document.getElementById('btn-list').classList.toggle('active', mode === 'list');
    c.className = mode === 'grid' ? 'grid-files' : 'list-files';
    renderFiles(currentFilesData);
}

async function applyFilters() {
    const type = document.getElementById('filter-type').value;
    const q = document.getElementById('drive-search').value;
    loadFiles(currentFolderId, q, type);
}

async function loadFiles(fid = 'root', q = '', type = '') {
    const c = document.getElementById('file-container');
    const btnBack = document.getElementById('btn-back');
    c.innerHTML = '<p style="text-align:center; padding:50px; color:#666;">讀取中...</p>';
    if (fid !== 'root') btnBack.disabled = false; else btnBack.disabled = true;

    let url = `/api/drive/files?folder_id=${fid}&query=${q}&file_type=${type}`;
    currentFolderId = fid;

    try {
        const res = await fetch(url);
        const data = await res.json();

        // 錯誤處理
        if (data.error && data.error.includes("Login")) {
            c.innerHTML = '<p style="text-align:center; color:red;">請先登入 Google</p>';
            return;
        }

        const sourceSpan = document.getElementById('data-source');
        if (sourceSpan) sourceSpan.innerText = data.source === 'redis' ? '⚡ Redis' : '🐢 Google';

        currentFilesData = data.files || [];
        if (!currentFilesData.length) { c.innerHTML = '<p style="text-align:center; color:#666;">無檔案</p>'; return; }
        renderFiles(currentFilesData);
    } catch (e) { console.error(e); c.innerHTML = '讀取錯誤'; }
}

function renderFiles(files) {
    const c = document.getElementById('file-container');
    c.className = layoutMode === 'grid' ? 'grid-files' : 'list-files'; // 確保 class 正確
    let html = '';

    files.forEach((f, idx) => {
        let iconHtml = '';
        const isFolder = f.mimeType.includes('folder');

        const iconClass = getFileIconClass(f.mimeType);
        const iconColor = getFileIconColor(f.mimeType);
        iconHtml = `<i class="${iconClass}" style="color:${iconColor}"></i>`;

        html += `
            <div class="file-card" id="file-${idx}" onclick="selectFile(${idx})" ondblclick="dblClick(${idx})">
                <div class="file-icon-area">${iconHtml}</div>
                <div class="file-info"><div class="file-name" title="${f.name}">${f.name}</div></div>
            </div>`;
    });
    c.innerHTML = html;
}

function selectFile(idx) {
    event.stopPropagation();
    document.querySelectorAll('.file-card').forEach(el => el.classList.remove('selected'));
    document.getElementById(`file-${idx}`).classList.add('selected');

    const f = currentFilesData[idx];
    const isFolder = f.mimeType.includes('folder');
    let preview = '';
    if (f.thumbnailLink && !isFolder) {
        preview = `<img src="${f.thumbnailLink.replace('s220', 's600')}" referrerpolicy="no-referrer">`;
    } else {
        const iconClass = getFileIconClass(f.mimeType);
        const iconColor = getFileIconColor(f.mimeType);
        preview = `<i class="${iconClass}" style="font-size:4rem; color:${iconColor}"></i>`;
    }

    document.getElementById('preview-area').innerHTML = `
        <div class="preview-content">
            <div class="preview-image-box">${preview}</div>
            <div style="text-align:center;font-weight:bold;margin-bottom:20px;word-break:break-all;">${f.name}</div>
            <div class="preview-details">
                <div class="detail-row"><span class="detail-label">類型</span><span>${isFolder ? 'Folder' : f.mimeType.split('/').pop()}</span></div>
                <div class="detail-row"><span class="detail-label">修改</span><span>${new Date(f.modifiedTime).toLocaleDateString()}</span></div>
            </div>
            <div style="display:flex;gap:10px;margin-top:20px;">
                <button class="btn-preview-action btn-primary" onclick="dblClick(${idx})">開啟</button>
                <button class="btn-preview-action btn-secondary" onclick="deleteFile('${f.id}', event)">刪除</button>
            </div>
        </div>`;
}

function dblClick(idx) {
    const f = currentFilesData[idx];
    if (f.mimeType.includes('folder')) { folderStack.push(currentFolderId); loadFiles(f.id); }
    else window.open(f.webViewLink, '_blank');
}

function goUpFolder() { if (folderStack.length) loadFiles(folderStack.pop()); else loadFiles('root'); }

// ★ 修復：上傳後重新載入 ★
async function uploadFile() {
    const fileInput = document.getElementById('file-upload');
    const file = fileInput.files[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('folder_id', currentFolderId);

    alert('上傳中，請稍候...');
    await fetch('/api/drive/upload', { method: 'POST', body: fd });

    fileInput.value = ''; // 清空 input
    loadFiles(currentFolderId); // 重新載入
}
async function deleteFile(fileId, event) {
    if (event) event.stopPropagation();
    if (!confirm('確定刪除?')) return;
    const fd = new FormData(); fd.append('file_id', fileId); fd.append('folder_id', currentFolderId || 'root');
    await fetch('/api/drive/delete', { method: 'POST', body: fd });
    loadFiles(currentFolderId);
}

function getFileIconClass(mime) {
    if (mime.includes('folder')) return 'fa-solid fa-folder';
    if (mime.includes('image')) return 'fa-solid fa-image';
    if (mime.includes('pdf')) return 'fa-solid fa-file-pdf';
    if (mime.includes('spreadsheet') || mime.includes('excel')) return 'fa-solid fa-file-excel';
    if (mime.includes('document') || mime.includes('word')) return 'fa-solid fa-file-word';
    if (mime.includes('video')) return 'fa-solid fa-file-video';
    if (mime.includes('audio')) return 'fa-solid fa-file-audio';
    if (mime.includes('zip') || mime.includes('compressed')) return 'fa-solid fa-file-zipper';
    return 'fa-solid fa-file';
}
function getFileIconColor(mime) {
    if (mime.includes('folder')) return '#ffd666';
    if (mime.includes('image')) return '#b37feb';
    if (mime.includes('pdf')) return '#ff7875';
    if (mime.includes('spreadsheet') || mime.includes('excel')) return '#73d13d';
    if (mime.includes('document') || mime.includes('word')) return '#40a9ff';
    if (mime.includes('video')) return '#ff85c0';
    if (mime.includes('audio')) return '#ffc069';
    return '#888';
}