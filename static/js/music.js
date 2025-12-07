let musicQueue = [];
let currentTrackIndex = 0;
let isPlaying = false;
let currentSong = null;
let loopMode = 0;
let isShuffle = false;

// 資料暫存
let searchResults = [];
let playlistTracks = [];
let historyTracks = [];
let removeTargetId = null;
let deletePlaylistId = null;

const audio = document.getElementById('audio-player');

document.addEventListener('DOMContentLoaded', () => {
    audio.addEventListener('ended', onAudioEnded);
    audio.addEventListener('timeupdate', updateProgress);
    audio.addEventListener('play', () => updatePlayBtn(true));
    audio.addEventListener('pause', () => updatePlayBtn(false));
    loadUserInfo();
});

// ★ 核心：播放邏輯 ★
function playFromList(sourceType, idx) {
    // 根據來源切換 Queue
    if (sourceType === 'search') musicQueue = [...searchResults];
    else if (sourceType === 'playlist') musicQueue = [...playlistTracks];
    else if (sourceType === 'history') musicQueue = [...historyTracks];

    playTrack(idx);
}

async function playTrack(idx) {
    if (!musicQueue[idx]) return;
    currentTrackIndex = idx;
    currentSong = musicQueue[idx];

    document.getElementById('current-track-title').innerText = "解析中...";
    document.getElementById('current-cover-img').src = currentSong.thumbnail;
    document.getElementById('loading-spinner').style.display = 'flex';

    try {
        const res = await fetch(`/api/music/stream?video_id=${currentSong.id}`);
        const data = await res.json();

        if (data.url) {
            audio.src = data.url;
            await audio.play();
            document.getElementById('current-track-title').innerText = currentSong.title;
            document.getElementById('current-track-channel').innerText = currentSong.channel;
            addToHistory(currentSong);
            refreshAllLists(); // 更新高亮
        } else {
            console.error("解析失敗");
            playNext(true);
        }
    } catch (e) { playNext(true); }
    finally { document.getElementById('loading-spinner').style.display = 'none'; }
}

function refreshAllLists() {
    if (searchResults.length > 0) renderList(document.getElementById('yt-results'), searchResults, 'search');
    if (playlistTracks.length > 0) renderList(document.getElementById('playlist-songs'), playlistTracks, 'playlist');
    if (historyTracks.length > 0) renderList(document.getElementById('history-list'), historyTracks, 'history');
}

// 播放控制
function updatePlayBtn(playing) {
    isPlaying = playing;
    const btn = document.getElementById('btn-play-pause');
    if (!btn) return;
    if (playing) btn.innerHTML = '<i class="fa-solid fa-pause"></i>';
    else btn.innerHTML = '<i class="fa-solid fa-play" style="margin-left:5px;"></i>';
}
function togglePlayState() { if (audio.paused) audio.play(); else audio.pause(); }
function onAudioEnded() { if (loopMode === 2) { audio.currentTime = 0; audio.play(); } else playNext(true); }
function controlPlayer(act) {
    if (act === 'next') playNext();
    if (act === 'prev') playPrev();
    if (act === 'forward') audio.currentTime += 10;
    if (act === 'rewind') audio.currentTime -= 10;
}
function playNext(auto = false) {
    if (auto && loopMode === 0 && currentTrackIndex >= musicQueue.length - 1) return;
    if (isShuffle) { let nextIdx = Math.floor(Math.random() * musicQueue.length); playTrack(nextIdx); }
    else { if (currentTrackIndex < musicQueue.length - 1) playTrack(currentTrackIndex + 1); else if (loopMode >= 1) playTrack(0); }
}
function playPrev() { if (currentTrackIndex > 0) playTrack(currentTrackIndex - 1); }

// UI 更新 (進度條)
function updateProgress() {
    const cur = audio.currentTime; const dur = audio.duration;
    if (dur > 0) {
        document.getElementById('progress-bar').value = (cur / dur) * 100;
        document.getElementById('current-time').innerText = fmt(cur);
        document.getElementById('duration').innerText = fmt(dur);
    }
}
function seekTo(val) { if (audio.duration) audio.currentTime = (val / 100) * audio.duration; }
function setVolume(val) { audio.volume = val; }
function fmt(s) { const m = Math.floor(s / 60); const sc = Math.floor(s % 60); return `${m}:${sc < 10 ? '0' : ''}${sc}`; }

function toggleLoop() {
    loopMode = (loopMode + 1) % 3;
    const btn = document.getElementById('btn-loop');
    if (loopMode === 0) { btn.className = "btn-tool btn-extra"; btn.innerHTML = '<i class="fa-solid fa-repeat"></i>'; }
    else if (loopMode === 1) { btn.className = "btn-tool btn-extra active"; btn.innerHTML = '<i class="fa-solid fa-repeat"></i>'; }
    else { btn.className = "btn-tool btn-extra active"; btn.innerHTML = '<i class="fa-solid fa-1"></i>'; }
}
function toggleShuffle() { isShuffle = !isShuffle; document.getElementById('btn-shuffle').classList.toggle('active'); }

// 歌單與搜尋 (保持不變)
async function loadPlaylists() {
    const div = document.getElementById('playlists-list'); div.innerHTML = '<p style="text-align:center;">載入中...</p>';
    const res = await fetch('/api/music/playlists'); const data = await res.json();
    if (data.error) { div.innerHTML = '<p style="text-align:center; color:red;">請先登入</p>'; return; }
    let html = '';
    data.playlists.forEach(pl => {
        html += `<div class="track-item" style="cursor:default;">
            <div style="flex:1; display:flex; gap:10px; align-items:center; cursor:pointer;" onclick="loadPlaylistItems('${pl.id}', '${pl.title.replace(/'/g, "")}')">
                <img src="${pl.thumbnail}" class="track-img">
                <div class="track-info"><div class="track-title">${pl.title}</div><div class="track-channel">${pl.count} songs</div></div>
            </div>
            <button class="btn-tool" style="width:30px; height:30px; background:transparent;" onclick="deletePlaylist('${pl.id}', event)"><i class="fa-solid fa-trash"></i></button>
        </div>`;
    });
    div.innerHTML = html;
}
// ... (loadPlaylistItems, createPlaylist, deletePlaylist, openAddToPlaylistModal 等函式請沿用上一版，邏輯相同) ...
async function loadPlaylistItems(pid, title) {
    document.getElementById('playlists-list').style.display = 'none'; document.getElementById('playlist-detail').style.display = 'flex';
    document.getElementById('playlist-title').innerText = title; document.getElementById('playlist-detail').dataset.pid = pid;
    const res = await fetch(`/api/music/playlist/items?playlist_id=${pid}`); const data = await res.json();
    playlistTracks = data.items || []; renderList(document.getElementById('playlist-songs'), playlistTracks, 'playlist');
}
function closePlaylist() { document.getElementById('playlist-detail').style.display = 'none'; document.getElementById('playlists-list').style.display = 'block'; }
async function searchYouTube() {
    const q = document.getElementById('yt-search-input').value; if (!q) return;
    const div = document.getElementById('yt-results'); div.innerHTML = '<p style="text-align:center;">搜尋中...</p>';
    const res = await fetch(`/api/music/search?query=${encodeURIComponent(q)}`); const data = await res.json();
    searchResults = data.items || []; renderList(div, searchResults, 'search');
}
function switchTab(name) {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.getElementById('tab-' + name).classList.add('active');
    if (name === 'search') document.querySelectorAll('.tab-btn')[0].classList.add('active');
    if (name === 'playlists') { document.querySelectorAll('.tab-btn')[1].classList.add('active'); loadPlaylists(); }
    if (name === 'history') { document.querySelectorAll('.tab-btn')[2].classList.add('active'); loadHistory(); }
}
async function addToHistory(s) { const fd = new FormData(); fd.append('id', s.id); fd.append('title', s.title); fd.append('channel', s.channel); fd.append('thumbnail', s.thumbnail); await fetch('/api/music/history/add', { method: 'POST', body: fd }); }
async function loadHistory() { const res = await fetch('/api/music/history'); const data = await res.json(); historyTracks = data.history || []; renderList(document.getElementById('history-list'), historyTracks, 'history'); }
async function loadUserInfo() { try { const res = await fetch('/api/music/user'); const data = await res.json(); if (!data.error) document.getElementById('user-profile').innerHTML = `<img src="${data.info.picture}" style="width:30px;height:30px;border-radius:50%;margin-right:10px;"><span>${data.info.name}</span>`; } catch (e) { } }
function renderList(div, items, type) {
    let html = '';
    items.forEach((item, idx) => {
        const active = (currentSong && currentSong.id === item.id) ? 'active' : '';
        let delBtn = '';
        if (type === 'playlist' && item.itemId) {
            delBtn = `<button class="btn-tool" style="width:30px; height:30px; background:transparent;" onclick="removeFromPlaylist('${item.itemId}', event)"><i class="fa-solid fa-trash"></i></button>`;
        }
        html += `<div class="track-item ${active}" onclick="playFromList('${type}', ${idx})">
            <img src="${item.thumbnail}" class="track-img">
            <div class="track-info"><div class="track-title">${item.title}</div><div class="track-channel">${item.channel}</div></div>
            ${delBtn}
        </div>`;
    });
    div.innerHTML = html;
}
// Modal Funcs (簡化)
function openCreatePlaylistModal() { document.getElementById('create-playlist-modal').style.display = 'flex'; }
function closeCreatePlaylistModal() { document.getElementById('create-playlist-modal').style.display = 'none'; }
async function submitCreatePlaylist() {
    const title = document.getElementById('new-playlist-title').value; if (!title) return;
    const fd = new FormData(); fd.append('title', title);
    await fetch('/api/music/playlist/create', { method: 'POST', body: fd }); closeCreatePlaylistModal(); loadPlaylists();
}
async function deletePlaylist(id, e) {
    e.stopPropagation(); if (!confirm('刪除歌單?')) return;
    const fd = new FormData(); fd.append('id', id); await fetch('/api/music/playlist/delete', { method: 'POST', body: fd }); loadPlaylists();
}
async function openAddToPlaylistModal() {
    if (!currentSong) return alert('請先播放');
    const modal = document.getElementById('add-to-playlist-modal'); const list = document.getElementById('modal-playlist-list');
    modal.style.display = 'flex'; list.innerHTML = 'Loading...';
    const res = await fetch('/api/music/playlists'); const data = await res.json();
    let html = ''; data.playlists.forEach(pl => { html += `<div class="playlist-select-item" onclick="submitAddToPlaylist('${pl.id}')"><img src="${pl.thumbnail}"><span>${pl.title}</span></div>`; });
    list.innerHTML = html;
}
function closeAddToPlaylistModal() { document.getElementById('add-to-playlist-modal').style.display = 'none'; }
async function submitAddToPlaylist(pid) {
    const fd = new FormData(); fd.append('playlist_id', pid); fd.append('video_id', currentSong.id);
    await fetch('/api/music/playlist/add_song', { method: 'POST', body: fd }); closeAddToPlaylistModal(); alert('加入成功');
}
async function removeFromPlaylist(iid, e) {
    e.stopPropagation();
    // 這裡呼叫刪除確認 Modal (需 HTML 配合)
    const pid = document.getElementById('playlist-detail').dataset.pid;
    const fd = new FormData(); fd.append('item_id', iid);
    await fetch('/api/music/playlist/remove_song', { method: 'POST', body: fd });
    loadPlaylistItems(pid, document.getElementById('playlist-title').innerText);
}