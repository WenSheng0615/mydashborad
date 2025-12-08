let notesData = [];
let noteLayout = 'grid'; // 預設格狀

document.addEventListener('DOMContentLoaded', loadNotes);

async function loadNotes() {
    const res = await fetch('/api/notes/');
    const data = await res.json();
    notesData = data.notes || [];
    renderNotes(notesData);
}

function switchNoteLayout(mode) {
    noteLayout = mode;
    document.getElementById('btn-note-grid').classList.toggle('active', mode === 'grid');
    document.getElementById('btn-note-list').classList.toggle('active', mode === 'list');
    renderNotes(notesData);
}

function renderNotes(notes) {
    const container = document.getElementById('notes-container');
    container.className = noteLayout === 'grid' ? 'notes-grid' : 'notes-list';

    if (notes.length === 0) {
        container.innerHTML = '<p style="text-align:center; color:#666; width:100%; margin-top:50px;">沒有筆記，點擊 + 新增</p>';
        return;
    }

    let html = '';
    const colors = { 'yellow': '#e6c229', 'blue': '#1a8fe3', 'green': '#6a994e', 'pink': '#d1495b' };

    notes.forEach(note => {
        const borderColor = colors[note.color] || '#e6c229';

        if (noteLayout === 'grid') {
            // 格狀版面
            html += `
                <div class="note-card" style="border-left-color: ${borderColor};">
                    <div class="note-header">
                        <div class="note-title">${note.title}</div>
                        <div class="note-desc">${note.description || ''}</div>
                    </div>
                    <div class="note-footer">
                        <span>${note.created_at}</span>
                        <button onclick="deleteNote('${note.id}')" style="background:transparent; border:none; color:inherit; cursor:pointer;"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </div>`;
        } else {
            // 條列版面 (橫式)
            html += `
                <div class="note-card" style="border-left-color: ${borderColor};">
                    <div class="note-content-wrapper">
                        <div class="note-title">${note.title}</div>
                        <div class="note-desc">${note.description || '<span style="color:#444; font-style:italic;">無內容</span>'}</div>
                    </div>
                    <div class="note-footer">
                        <span>${note.created_at}</span>
                        <button onclick="deleteNote('${note.id}')" style="background:transparent; border:none; color:inherit; cursor:pointer; font-size:1rem;"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </div>`;
        }
    });
    container.innerHTML = html;
}

// Modal & CRUD
function openNoteModal() { document.getElementById('note-modal').style.display = 'flex'; document.getElementById('modal-note-title').focus(); }
function closeNoteModal() { document.getElementById('note-modal').style.display = 'none'; }

async function submitNote() {
    const title = document.getElementById('modal-note-title').value;
    const desc = document.getElementById('modal-note-desc').value;
    const color = document.getElementById('modal-note-color').value;
    if (!title.trim()) return alert("請輸入標題");

    const fd = new FormData();
    fd.append('title', title); fd.append('description', desc); fd.append('color', color);
    await fetch('/api/notes/add', { method: 'POST', body: fd });

    document.getElementById('modal-note-title').value = '';
    document.getElementById('modal-note-desc').value = '';
    closeNoteModal(); loadNotes();
}

async function deleteNote(id) {
    showConfirmModal('刪除筆記', '確定刪除嗎？', async () => {
        const fd = new FormData(); fd.append('note_id', id);
        await fetch('/api/notes/delete', { method: 'POST', body: fd });
        loadNotes();
    });
}