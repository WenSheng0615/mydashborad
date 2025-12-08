document.addEventListener('DOMContentLoaded', loadTasks);

async function loadTasks() {
    try {
        const res = await fetch('/api/tasks/');
        const data = await res.json();
        renderColumn('col-todo', data.todo, 'todo');
        renderColumn('col-doing', data.doing, 'doing');
        renderColumn('col-done', data.done, 'done');
    } catch (e) { }
}

function renderColumn(id, tasks, stage) {
    const div = document.getElementById(id);
    if (!tasks || tasks.length === 0) {
        div.innerHTML = `<div style="text-align:center; color:#444; margin-top:20px; font-size:0.9rem;">Empty</div>`;
        return;
    }
    let html = '';
    tasks.forEach(t => {
        let btns = '';
        if (stage === 'todo') btns = `<button class="btn-move" onclick="moveTask('${t.id}','todo','doing')">Start <i class="fa-solid fa-arrow-right"></i></button>`;
        if (stage === 'doing') btns = `<button class="btn-move" onclick="moveTask('${t.id}','doing','done')">Done <i class="fa-solid fa-check"></i></button>`;
        if (stage === 'done') btns = `<button class="btn-move" onclick="deleteTask('${t.id}','done')"><i class="fa-solid fa-trash"></i></button>`;
        html += `<div class="task-card"><div style="margin-bottom:8px;">${t.content}</div><div class="task-meta"><span>${t.created_at}</span><div style="display:flex;gap:5px;">${btns}</div></div></div>`;
    });
    div.innerHTML = html;
}

async function addTask() {
    const v = document.getElementById('task-input').value;
    if (!v) return;
    const fd = new FormData(); fd.append('content', v);
    await fetch('/api/tasks/add', { method: 'POST', body: fd });
    document.getElementById('task-input').value = '';
    loadTasks();
}
async function moveTask(id, f, t) {
    const fd = new FormData(); fd.append('task_id', id); fd.append('from_stage', f); fd.append('to_stage', t);
    await fetch('/api/tasks/move', { method: 'POST', body: fd }); loadTasks();
}
async function deleteTask(id, stage) {
    const fd = new FormData(); fd.append('task_id', id); fd.append('stage', stage);
    await fetch('/api/tasks/delete', { method: 'POST', body: fd }); loadTasks();
}