// Apartment Society Manager — frontend
// Copyright (c) 2026 Aariz Rafi. All rights reserved.
const ENTITIES = [
  {
    "key": "residents",
    "label": "Residents",
    "name": "Resident",
    "fields": [
      {
        "req": true,
        "t": "text",
        "n": "name"
      },
      {
        "req": true,
        "t": "text",
        "n": "flat"
      },
      {
        "req": true,
        "t": "text",
        "n": "phone"
      }
    ]
  },
  {
    "key": "complaints",
    "label": "Complaints",
    "name": "Complaint",
    "fields": [
      {
        "req": true,
        "t": "ref",
        "ref": "Resident",
        "n": "resident",
        "ref_table": "residents"
      },
      {
        "req": true,
        "t": "text",
        "n": "issue"
      },
      {
        "t": "select",
        "opts": [
          "Water",
          "Electric",
          "Security",
          "Cleaning"
        ],
        "n": "category"
      },
      {
        "t": "select",
        "opts": [
          "Open",
          "Fixed"
        ],
        "n": "status"
      }
    ]
  },
  {
    "key": "maintenances",
    "label": "Maintenances",
    "name": "Maintenance",
    "fields": [
      {
        "req": true,
        "t": "ref",
        "ref": "Resident",
        "n": "resident",
        "ref_table": "residents"
      },
      {
        "req": true,
        "t": "text",
        "n": "month"
      },
      {
        "req": true,
        "t": "number",
        "n": "amount"
      },
      {
        "t": "select",
        "opts": [
          "Yes",
          "No"
        ],
        "n": "paid"
      }
    ]
  }
];

let token = localStorage.getItem('token');
let current = 'dashboard';
let registering = false;
const cache = {};
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nice = s => s.replace(/_/g, ' ');

async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !url.includes('/auth/')) { logout(); throw new Error('Session expired'); }
  if (!res.ok) throw new Error((data.errors || [data.error]).join('\n'));
  return data;
}

// ---------- Auth ----------
$('aToggle').onclick = e => {
  e.preventDefault();
  registering = !registering;
  $('aName').hidden = !registering;
  $('aBtn').textContent = registering ? 'Create account' : 'Log in';
  $('aToggle').textContent = registering ? 'I already have an account' : 'Create an account';
};
$('authForm').onsubmit = async e => {
  e.preventDefault();
  $('aErr').textContent = '';
  try {
    const body = { name: $('aName').value, email: $('aEmail').value, password: $('aPass').value };
    const data = await api('POST', registering ? '/api/auth/register' : '/api/auth/login', body);
    token = data.token;
    localStorage.setItem('token', token);
    start();
  } catch (err) { $('aErr').textContent = err.message; }
};
async function logout() {
  if (token) fetch('/api/auth/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + token } });
  token = null;
  localStorage.removeItem('token');
  $('app').hidden = true;
  $('auth').hidden = false;
}
$('logout').onclick = logout;

// ---------- Layout ----------
async function start() {
  const me = await api('GET', '/api/auth/me').catch(() => null);
  if (!me) return logout();
  $('meName').textContent = me.name;
  $('auth').hidden = true;
  $('app').hidden = false;
  $('nav').innerHTML = `<button data-k="dashboard">📊 Dashboard</button>` +
    ENTITIES.map(e => `<button data-k="${e.key}">${esc(e.label)}</button>`).join('');
  show(current);
}
$('nav').onclick = e => { if (e.target.dataset.k) show(e.target.dataset.k); };

function show(key) {
  current = key;
  [...$('nav').children].forEach(b => b.classList.toggle('on', b.dataset.k === key));
  key === 'dashboard' ? dashboard() : list(ENTITIES.find(e => e.key === key));
}

// ---------- Dashboard ----------
async function dashboard() {
  const s = await api('GET', '/api/stats');
  const counts = ENTITIES.map(e => `<div class="card">${esc(e.label)}<b>${s.counts[e.key]}</b></div>`).join('');
  const totals = Object.entries(s.totals).map(([k, v]) => `<div class="card">${esc(nice(k))}<b>${Number(v).toLocaleString()}</b></div>`).join('');
  const groups = Object.entries(s.groups).map(([k, rows]) => {
    const max = Math.max(1, ...rows.map(r => r.n));
    return `<div class="card chart"><h3>${esc(nice(k))}</h3>${rows.map(r =>
      `<div><span>${esc(r.label ?? '—')}</span><i style="width:${(r.n / max) * 60}%"></i>${r.n}</div>`).join('')}</div>`;
  }).join('');
  $('view').innerHTML = `<div class="bar"><h1>Dashboard</h1></div>
    <div class="cards">${counts}${totals}</div><div class="cards">${groups}</div>`;
}

// ---------- CRUD views ----------
async function loadRefs(ent) {
  for (const f of ent.fields.filter(f => f.t === 'ref')) {
    const target = ENTITIES.find(e => e.name === f.ref);
    cache[target.key] = await api('GET', '/api/' + target.key);
  }
}
function refLabel(f, id) {
  const target = ENTITIES.find(e => e.name === f.ref);
  const row = (cache[target.key] || []).find(r => r.id === id);
  return row ? row[target.fields[0].n] : id;
}

async function list(ent, q = '') {
  await loadRefs(ent);
  const rows = await api('GET', `/api/${ent.key}?q=${encodeURIComponent(q)}`);
  const cols = ent.fields.filter(f => f.t !== 'long');
  const cell = (f, v) => f.t === 'ref' ? esc(refLabel(f, v)) : f.t === 'select' ? `<span class="badge">${esc(v)}</span>` : esc(v);
  $('view').innerHTML = `
    <div class="bar"><h1>${esc(ent.label)}</h1>
      <input id="search" placeholder="Search..." value="${esc(q)}">
      <button id="add">+ Add ${esc(nice(ent.name))}</button></div>
    ${rows.length ? `<table><tr>${cols.map(f => `<th>${esc(nice(f.n))}</th>`).join('')}<th></th></tr>
      ${rows.map(r => `<tr>${cols.map(f => `<td>${cell(f, r[f.n])}</td>`).join('')}
        <td class="actions"><button class="ghost" data-edit="${r.id}">Edit</button><button class="danger" data-del="${r.id}">Delete</button></td></tr>`).join('')}
    </table>` : '<div class="card empty">Nothing here yet.</div>'}`;
  $('search').onchange = e => list(ent, e.target.value);
  $('add').onclick = () => form(ent);
  $('view').querySelectorAll('[data-edit]').forEach(b => b.onclick = () => form(ent, rows.find(r => r.id == b.dataset.edit)));
  $('view').querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    if (!confirm('Delete this record?')) return;
    await api('DELETE', `/api/${ent.key}/${b.dataset.del}`);
    list(ent, q);
  });
}

function input(f, v) {
  const req = f.req ? 'required' : '';
  if (f.t === 'select') return `<select name="${f.n}" ${req}><option value="">—</option>${f.opts.map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  if (f.t === 'ref') {
    const target = ENTITIES.find(e => e.name === f.ref);
    return `<select name="${f.n}" ${req}><option value="">—</option>${(cache[target.key] || []).map(r =>
      `<option value="${r.id}" ${r.id === v ? 'selected' : ''}>${esc(r[target.fields[0].n])}</option>`).join('')}</select>`;
  }
  if (f.t === 'long') return `<textarea name="${f.n}" ${req}>${esc(v)}</textarea>`;
  const type = { number: 'number', date: 'date' }[f.t] || (f.n.includes('email') ? 'email' : 'text');
  return `<input name="${f.n}" type="${type}" step="any" value="${esc(v)}" ${req}>`;
}

function form(ent, row = {}) {
  const dlg = document.createElement('dialog');
  dlg.innerHTML = `<form><h2>${row.id ? 'Edit' : 'New'} ${esc(nice(ent.name))}</h2>
    ${ent.fields.map(f => `<label>${esc(nice(f.n))}${f.req ? ' *' : ''}</label>${input(f, row[f.n])}`).join('')}
    <p class="error"></p>
    <div class="bar"><button type="button" class="ghost" value="cancel">Cancel</button><button>Save</button></div></form>`;
  document.body.append(dlg);
  dlg.showModal();
  dlg.querySelector('.ghost').onclick = () => dlg.remove();
  dlg.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    try {
      await api(row.id ? 'PUT' : 'POST', `/api/${ent.key}${row.id ? '/' + row.id : ''}`, body);
      dlg.remove();
      list(ent);
    } catch (err) { dlg.querySelector('.error').textContent = err.message; }
  };
}

if (token) start();
