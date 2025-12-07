let currentTransactions = [];
let currentCategories = [];

document.addEventListener('DOMContentLoaded', () => {
    // 預設日期為今天
    const dateInput = document.getElementById('m-date');
    if (dateInput) dateInput.valueAsDate = new Date();
    loadMoney();
});

// 資料讀取
async function loadMoney() {
    try {
        const res = await fetch('/api/money/');
        const data = await res.json();

        currentTransactions = data.transactions || [];
        currentCategories = data.categories || [];

        // 更新頂部統計
        document.getElementById('disp-income').innerText = `$ ${data.total_income}`;
        document.getElementById('disp-expense').innerText = `$ ${data.total_expense}`;
        document.getElementById('disp-balance').innerText = `$ ${data.balance}`;

        renderCategories(currentCategories);
        renderTransactions(currentTransactions);
        updateCategoryOptions();

    } catch (e) { console.error(e); }
}

// 渲染類別
function renderCategories(cats) {
    const expList = document.getElementById('category-expense-list');
    const incList = document.getElementById('category-income-list');
    let expHtml = '', incHtml = '';

    cats.forEach(c => {
        // 編碼資料供編輯使用
        const editData = encodeURIComponent(JSON.stringify(c));

        if (c.type === 'income') {
            // 收入類別：簡化版 (無預算/狀態)
            incHtml += `
                <div class="nt-row">
                    <div class="nt-cell" style="flex:1">${c.name}</div>
                    <div class="nt-cell" style="width:120px; justify-content:flex-end; font-weight:bold;">$ ${c.spent}</div>
                    <div class="nt-cell" style="width:70px; justify-content:center; gap:10px;">
                        <i class="fa-solid fa-pen action-icon" onclick="openEditCategoryModal('${editData}')"></i>
                        <i class="fa-solid fa-xmark action-icon" onclick="deleteCategory('${c.name}')"></i>
                    </div>
                </div>`;
        } else {
            // 支出類別：完整版
            let statusHtml = `<span class="status-badge normal"><div class="dot"></div>正常</span>`;
            if (c.status === 'warning') statusHtml = `<span class="status-badge warning"><div class="dot"></div>預警</span>`;
            if (c.status === 'over') statusHtml = `<span class="status-badge over"><div class="dot"></div>超支</span>`;

            expHtml += `
                <div class="nt-row">
                    <div class="nt-cell" style="flex:1">${c.name}</div>
                    <div class="nt-cell" style="width:100px; justify-content:flex-end; font-weight:bold;">$ ${c.spent}</div>
                    <div class="nt-cell" style="width:100px; justify-content:flex-end; color:#aaa;">$ ${c.budget}</div>
                    <div class="nt-cell" style="width:100px; justify-content:center;">${statusHtml}</div>
                    <div class="nt-cell" style="width:70px; justify-content:center; gap:10px;">
                        <i class="fa-solid fa-pen action-icon" onclick="openEditCategoryModal('${editData}')"></i>
                        <i class="fa-solid fa-xmark action-icon" onclick="deleteCategory('${c.name}')"></i>
                    </div>
                </div>`;
        }
    });

    expList.innerHTML = expHtml || '<div style="padding:10px;text-align:center;color:#666;">無支出類別</div>';
    incList.innerHTML = incHtml || '<div style="padding:10px;text-align:center;color:#666;">無收入類別</div>';
}

// 渲染交易列表
function renderTransactions(txs) {
    const list = document.getElementById('transaction-list');
    if (txs.length === 0) { list.innerHTML = '<p style="text-align:center; color:#666; margin-top:20px;">無交易紀錄</p>'; return; }

    let html = '';
    txs.forEach(tx => {
        const isExp = tx.type === 'expense';
        const color = isExp ? '#ff7875' : '#73d13d';
        const sign = isExp ? '-' : '+';
        const typeTag = isExp ? '<span class="tag expense">支</span>' : '<span class="tag income">收</span>';

        html += `
            <div class="nt-row">
                <div class="nt-cell" style="width:120px; color:#aaa; font-size:0.8rem;">${tx.date}</div>
                <div class="nt-cell" style="width:80px; justify-content:center;">${typeTag}</div>
                <div class="nt-cell" style="width:100px;">${tx.category}</div>
                <div class="nt-cell" style="flex:1.5; font-weight:500;">${tx.item}</div>
                <div class="nt-cell" style="width:120px; justify-content:flex-start; padding-left:20px; color:${color}; font-weight:bold;">
                    ${sign} $${tx.amount}
                </div>
                <div class="nt-cell" style="flex:1; opacity:0.7; font-size:0.8rem;">${tx.note}</div>
                <div class="nt-cell" style="width:50px; justify-content:center;">
                    <i class="fa-solid fa-trash action-icon" onclick="deleteTx('${tx.id}')"></i>
                </div>
            </div>`;
    });
    list.innerHTML = html;
}

// === ★★★ 匯出功能 (修復版) ★★★ ===
function exportExcel() {
    if (!currentTransactions || currentTransactions.length === 0) {
        return alert("目前沒有任何交易紀錄可以匯出");
    }

    // 1. 加入 BOM 讓 Excel 支援中文
    let csvContent = "\uFEFF日期,類型,類別,項目,金額,備註\n";

    // 2. 處理資料與特殊符號 (如逗號)
    const escapeCsv = (text) => {
        if (!text) return "";
        const str = String(text);
        if (str.includes(",") || str.includes("\"") || str.includes("\n")) {
            return `"${str.replace(/"/g, '""')}"`; // 雙引號轉義
        }
        return str;
    };

    currentTransactions.forEach(tx => {
        const typeName = tx.type === 'expense' ? '支出' : '收入';
        const row = [
            escapeCsv(tx.date),
            escapeCsv(typeName),
            escapeCsv(tx.category),
            escapeCsv(tx.item),
            escapeCsv(tx.amount),
            escapeCsv(tx.note)
        ];
        csvContent += row.join(",") + "\n";
    });

    // 3. 下載檔案
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);

    // 檔名加上日期
    const dateStr = new Date().toISOString().split('T')[0];
    link.setAttribute("href", url);
    link.setAttribute("download", `Accounting_${dateStr}.csv`);

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

// === 類別管理 (新增/編輯/刪除) ===
async function addCategory(type) {
    const nameInput = document.getElementById(type === 'expense' ? 'new-exp-name' : 'new-inc-name');
    const name = nameInput.value;
    let budget = 0;

    if (type === 'expense') {
        const budgetInput = document.getElementById('new-exp-budget');
        budget = budgetInput.value;
        if (!budget) return alert("請輸入預算金額");
        budgetInput.value = '';
    }
    if (!name) return alert("請輸入類別名稱");

    const fd = new FormData();
    fd.append('name', name); fd.append('budget', budget); fd.append('type', type);
    await fetch('/api/money/category/add', { method: 'POST', body: fd });

    nameInput.value = '';
    loadMoney();
}

function openEditCategoryModal(dataStr) {
    const c = JSON.parse(decodeURIComponent(dataStr));
    document.getElementById('edit-cat-old-name').value = c.name;
    document.getElementById('edit-cat-type').value = c.type;
    document.getElementById('edit-cat-name').value = c.name;
    document.getElementById('edit-cat-budget').value = c.budget || 0;

    // 收入類別隱藏預算輸入框
    const budgetGroup = document.getElementById('edit-cat-budget-group');
    if (budgetGroup) budgetGroup.style.display = c.type === 'expense' ? 'block' : 'none';

    document.getElementById('edit-category-modal').style.display = 'flex';
}
function closeEditCategoryModal() { document.getElementById('edit-category-modal').style.display = 'none'; }

async function submitEditCategory() {
    const oldName = document.getElementById('edit-cat-old-name').value;
    const type = document.getElementById('edit-cat-type').value;
    const newName = document.getElementById('edit-cat-name').value;
    const budget = document.getElementById('edit-cat-budget').value;
    if (!newName) return alert("請輸入名稱");

    const fd = new FormData();
    fd.append('old_name', oldName); fd.append('new_name', newName);
    fd.append('budget', budget); fd.append('type', type);

    await fetch('/api/money/category/update', { method: 'POST', body: fd });
    closeEditCategoryModal(); loadMoney();
}

async function deleteCategory(name) {
    showConfirmModal('刪除類別', `確定刪除 "${name}"？`, async () => {
        const fd = new FormData(); fd.append('name', name);
        await fetch('/api/money/category/delete', { method: 'POST', body: fd });
        loadMoney();
    });
}

// === 記帳操作 ===
function openMoneyModal() { updateCategoryOptions(); document.getElementById('money-modal').style.display = 'flex'; }
function closeMoneyModal() { document.getElementById('money-modal').style.display = 'none'; }

function updateCategoryOptions() {
    const type = document.getElementById('m-type').value;
    const catSelect = document.getElementById('m-category');
    catSelect.innerHTML = '';
    const cats = currentCategories.filter(c => c.type === type);
    if (cats.length > 0) cats.forEach(c => catSelect.add(new Option(c.name, c.name)));
    else catSelect.add(new Option("未分類", "未分類"));
}

async function submitTransaction() {
    const fd = new FormData();
    fd.append('item', document.getElementById('m-item').value);
    fd.append('amount', document.getElementById('m-amount').value);
    fd.append('date', document.getElementById('m-date').value);
    fd.append('type', document.getElementById('m-type').value);
    fd.append('category', document.getElementById('m-category').value);
    fd.append('note', document.getElementById('m-note').value);

    if (!fd.get('item') || !fd.get('amount')) return alert("請輸入項目和金額");

    await fetch('/api/money/add', { method: 'POST', body: fd });
    closeMoneyModal();
    document.getElementById('m-item').value = ''; document.getElementById('m-amount').value = '';
    loadMoney();
}

async function deleteTx(id) {
    showConfirmModal('刪除紀錄', '確定刪除此筆交易？', async () => {
        const fd = new FormData(); fd.append('id', id);
        await fetch('/api/money/delete', { method: 'POST', body: fd });
        loadMoney();
    });
}

async function resetMoney() {
    showConfirmModal('清空資料', '⚠️ 確定要清空所有交易？(類別設定保留)', async () => {
        await fetch('/api/money/reset', { method: 'POST' });
        loadMoney();
    });
}