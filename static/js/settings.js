function initSettings() {
    const isLight = document.body.classList.contains('light-mode');
    const toggle = document.getElementById('theme-switch');
    if (toggle) toggle.checked = isLight;
}

function toggleTheme() {
    const isChecked = document.getElementById('theme-switch').checked;

    if (isChecked) {
        document.body.classList.add('light-mode');
        localStorage.setItem('theme', 'light');
    } else {
        document.body.classList.remove('light-mode');
        localStorage.setItem('theme', 'dark');
    }
}

async function clearSystemCache() {
    if (!confirm("確定清除系統快取？(可能會登出)")) return;

    localStorage.clear();
    // 也可以呼叫後端 API 清除 Redis
    alert("快取已清除，將重新整理頁面");
    location.reload();
}

// 每次進入 Settings 頁面時初始化開關狀態
document.addEventListener('click', (e) => {
    // 簡單判斷：如果是切換到 Settings，就執行 init
    // (更嚴謹的做法是在 openApp 裡呼叫，這裡做個備援)
    if (e.target.closest('#nav-settings') || e.target.closest('.app-icon-card[onclick*="settings"]')) {
        setTimeout(initSettings, 100);
    }
});