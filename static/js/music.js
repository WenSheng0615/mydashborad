let musicQueue = [], currentTrackIndex = 0, isPlaying = false, loopMode = 0, isShuffle = false, currentSong = null;
const audio = document.getElementById('audio-player');

document.addEventListener('DOMContentLoaded', () => {
    audio.addEventListener('ended', onAudioEnded);
    audio.addEventListener('timeupdate', updateProgress);
    audio.addEventListener('play', () => updatePlayBtn(true));
    audio.addEventListener('pause', () => updatePlayBtn(false));
    loadUserInfo();
});

// ★ 新增：音量控制 ★
function setVolume(val) {
    audio.volume = val;
}

// 播放邏輯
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
        } else {
            console.error("解析失敗");
            playNext(true);
        }
    } catch (e) { playNext(true); }
    finally { document.getElementById('loading-spinner').style.display = 'none'; }
}

function updatePlayBtn(playing) {
    isPlaying = playing;
    const btn = document.getElementById('btn-play-pause');
    if (playing) btn.innerHTML = '<i class="fa-solid fa-pause"></i>';
    else btn.innerHTML = '<i class="fa-solid fa-play" style="margin-left:4px;"></i>';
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
function updateProgress() {
    if (audio.duration) {
        document.getElementById('progress-bar').value = (audio.currentTime / audio.duration) * 100;
        document.getElementById('current-time').innerText = fmt(audio.currentTime);
        document.getElementById('duration').innerText = fmt(audio.duration);
    }
}
function seekTo(val) { if (audio.duration) audio.currentTime = (val / 100) * audio.duration; }
function fmt(s) { const m = Math.floor(s / 60); const sc = Math.floor(s % 60); return `${m}:${sc < 10 ? '0' : ''}${sc}`; }
function toggleLoop() { loopMode = (loopMode + 1) % 3; document.getElementById('btn-loop').className = loopMode === 0 ? "btn-tool btn-extra" : "btn-tool btn-extra active"; }
function toggleShuffle() { isShuffle = !isShuffle; document.getElementById('btn-shuffle').classList.toggle('active'); }

function switchTab(name) {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.getElementById('tab-' + name).classList.add('active');
    const btns = document.querySelectorAll('.tab-btn');
    if (name === 'search') btns[0].classList.add('active');
    if (name === 'playlists') { btns[1].classList.add('active'); loadPlaylists(); }
    if (name === 'history') { btns[2].classList.add('active'); loadHistory(); }
}
async function searchYouTube() {
    const q = document.getElementById('yt-search-input').value;
    if (!q) return;
    const div = document.getElementById('yt-results');
    div.innerHTML = '<p style="text-align:center;">搜尋中...</p>';
    const res = await fetch(`/api/music/search?query=${encodeURIComponent(q)}`);
    const data = await res.json();
    if (data.error) { div.innerHTML = '<p style="color:red; text-align:center;">請先登入</p>'; return; }
    musicQueue = data.items || [];
    renderList(div, musicQueue, 'search');
}
async function loadPlaylists() {
    const div = document.getElementById('playlists-list');
    div.innerHTML = '<p style="text-align:center;">載入中...</p>';
    const res = await fetch('/api/music/playlists');
    const data = await res.json();
    if (data.error) { div.innerHTML = '<p style="text-align:center; color:red;">請先登入</p>'; return; }
    let html = '';
    data.playlists.forEach(pl => {
        html += `<div class="track-item" onclick="loadPlaylistItems('${pl.id}', '${pl.title.replace(/'/g, "")}')">
            <img src="${pl.thumbnail}" class="track-img">
            <div class="track-info"><div class="track-title">${pl.title}</div><div class="track-channel">${pl.count} songs</div></div>
            <i class="fa-solid fa-chevron-right" style="color:#666;"></i>
        </div>`;
    });
    div.innerHTML = html;
}
async function loadPlaylistItems(pid, title) {
    document.getElementById('playlists-list').style.display = 'none';
    document.getElementById('playlist-detail').style.display = 'flex';
    document.getElementById('playlist-title').innerText = title;
    document.getElementById('playlist-detail').dataset.pid = pid;
    const res = await fetch(`/api/music/playlist/items?playlist_id=${pid}`);
    const data = await res.json();
    musicQueue = data.items || [];
    renderList(document.getElementById('playlist-songs'), musicQueue, 'playlist');
}
function closePlaylist() { document.getElementById('playlist-detail').style.display = 'none'; document.getElementById('playlists-list').style.display = 'block'; }
async function openAddToPlaylist() {
    if (!currentSong) return alert('請先播放歌曲');
    const res = await fetch('/api/music/playlists'); const data = await res.json();
    let menu = '輸入編號:\n'; data.playlists.forEach((pl, i) => menu += `${i + 1}. ${pl.title}\n`);
    const idx = parseInt(prompt(menu)) - 1;
    if (!isNaN(idx) && data.playlists[idx]) {
        const fd = new FormData(); fd.append('playlist_id', data.playlists[idx].id); fd.append('video_id', currentSong.id);
        await fetch('/api/music/playlist/add_song', { method: 'POST', body: fd }); alert('已加入');
    }
}
async function removeFromPlaylist(itemId, e) {
    e.stopPropagation(); if (!confirm('移除?')) return;
    const pid = document.getElementById('playlist-detail').dataset.pid;
    const title = document.getElementById('playlist-title').innerText;
    const fd = new FormData(); fd.append('item_id', itemId);
    await fetch('/api/music/playlist/remove_song', { method: 'POST', body: fd });
    loadPlaylistItems(pid, title);
}
async function addToHistory(s) { const fd = new FormData(); fd.append('id', s.id); fd.append('title', s.title); fd.append('channel', s.channel); fd.append('thumbnail', s.thumbnail); await fetch('/api/music/history/add', { method: 'POST', body: fd }); }
async function loadHistory() { const res = await fetch('/api/music/history'); const data = await res.json(); renderList(document.getElementById('history-list'), data.history, 'history'); }
async function loadUserInfo() { try { const res = await fetch('/api/music/user'); const data = await res.json(); if (!data.error) document.getElementById('user-profile').innerHTML = `<img src="${data.info.picture}" style="width:30px;height:30px;border-radius:50%;margin-right:10px;"><span>${data.info.name}</span>`; } catch (e) { } }
function renderList(div, items, type = 'search') {
    let html = '';
    items.forEach((item, idx) => {
        const active = (idx === currentTrackIndex && type !== 'history') ? 'active' : '';
        let delBtn = '';
        if (type === 'playlist' && item.itemId) delBtn = `<button class="btn-tool" style="width:30px; height:30px;" onclick="removeFromPlaylist('${item.itemId}', event)"><i class="fa-solid fa-trash"></i></button>`;
        html += `<div class="track-item ${active}" onclick="playTrack(${idx})">
            <img src="${item.thumbnail}" class="track-img">
            <div class="track-info"><div class="track-title">${item.title}</div><div class="track-channel">${item.channel}</div></div>
            ${delBtn}
        </div>`;
    });
    div.innerHTML = html;
}