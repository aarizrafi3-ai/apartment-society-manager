// Apartment Society Manager — REST API server
// Copyright (c) 2026 Aariz Rafi. All rights reserved.
// Run: node server.js   (Node.js 22.5+ — no npm packages needed)
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { db, hashPassword, verifyPassword } = require('./db');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = path.join(__dirname, 'public');
const sessions = new Map(); // token -> user
const routes = [];

function route(method, pattern, handler, open = false) {
  const re = new RegExp('^' + pattern.replace(':id', '(\\d+)') + '$');
  routes.push({ method, re, handler, open });
}
function send(res, code, data) {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', c => { raw += c; if (raw.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { reject(new Error('Invalid JSON')); } });
  });
}
const num = v => (v === undefined || v === null || v === '' ? null : Number(v));
const str = v => (v === undefined || v === null || v === '' ? null : String(v).trim());
function currentUser(req) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  return sessions.get(token);
}

// ---------- Auth ----------
route('POST', '/api/auth/register', async (req, res) => {
  const { name, email, password } = await readBody(req);
  if (!name || !email || !password || password.length < 6) return send(res, 400, { errors: ['name, email and a 6+ character password are required'] });
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) return send(res, 409, { errors: ['email already registered'] });
  const r = db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)').run(name, email, hashPassword(password));
  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, { id: Number(r.lastInsertRowid), name, email });
  send(res, 201, { token, user: { name, email } });
}, true);

route('POST', '/api/auth/login', async (req, res) => {
  const { email, password } = await readBody(req);
  const u = db.prepare('SELECT * FROM users WHERE email = ?').get(email || '');
  if (!u || !verifyPassword(password || '', u.password_hash)) return send(res, 401, { errors: ['wrong email or password'] });
  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, { id: u.id, name: u.name, email: u.email });
  send(res, 200, { token, user: { name: u.name, email: u.email } });
}, true);

route('POST', '/api/auth/logout', (req, res) => {
  sessions.delete((req.headers.authorization || '').replace('Bearer ', ''));
  send(res, 200, { ok: true });
});

route('GET', '/api/auth/me', (req, res) => send(res, 200, currentUser(req)));

// ---------- Residents ----------
function validateResident(b) {
  const errors = [];
  if (b.name === undefined || b.name === null || String(b.name).trim() === '') errors.push('name is required');
  if (b.flat === undefined || b.flat === null || String(b.flat).trim() === '') errors.push('flat is required');
  if (b.phone === undefined || b.phone === null || String(b.phone).trim() === '') errors.push('phone is required');
  return errors;
}

route('GET', '/api/residents', (req, res, query) => {
  const s = '%' + (query.get('q') || '') + '%';
  send(res, 200, db.prepare('SELECT * FROM residents WHERE name LIKE ? OR flat LIKE ? OR phone LIKE ? ORDER BY id DESC').all(s, s, s));
});

route('GET', '/api/residents/:id', (req, res, query, id) => {
  const row = db.prepare('SELECT * FROM residents WHERE id = ?').get(id);
  row ? send(res, 200, row) : send(res, 404, { error: 'Resident not found' });
});

route('POST', '/api/residents', async (req, res) => {
  const b = await readBody(req);
  const errors = validateResident(b);
  if (errors.length) return send(res, 400, { errors });
  const r = db.prepare('INSERT INTO residents (name, flat, phone) VALUES (?, ?, ?)').run(str(b.name), str(b.flat), str(b.phone));
  send(res, 201, db.prepare('SELECT * FROM residents WHERE id = ?').get(r.lastInsertRowid));
});

route('PUT', '/api/residents/:id', async (req, res, query, id) => {
  if (!db.prepare('SELECT id FROM residents WHERE id = ?').get(id)) return send(res, 404, { error: 'Resident not found' });
  const b = await readBody(req);
  const errors = validateResident(b);
  if (errors.length) return send(res, 400, { errors });
  db.prepare('UPDATE residents SET name = ?, flat = ?, phone = ? WHERE id = ?').run(str(b.name), str(b.flat), str(b.phone), id);
  send(res, 200, db.prepare('SELECT * FROM residents WHERE id = ?').get(id));
});

route('DELETE', '/api/residents/:id', (req, res, query, id) => {
  const r = db.prepare('DELETE FROM residents WHERE id = ?').run(id);
  r.changes ? send(res, 200, { deleted: id }) : send(res, 404, { error: 'Resident not found' });
});

// ---------- Complaints ----------
function validateComplaint(b) {
  const errors = [];
  if (b.resident === undefined || b.resident === null || String(b.resident).trim() === '') errors.push('resident is required');
  if (b.resident != null && b.resident !== '' && isNaN(Number(b.resident))) errors.push('resident must be a number');
  if (b.resident && !db.prepare('SELECT id FROM residents WHERE id = ?').get(Number(b.resident))) errors.push('resident not found');
  if (b.issue === undefined || b.issue === null || String(b.issue).trim() === '') errors.push('issue is required');
  if (b.category && !["Water", "Electric", "Security", "Cleaning"].includes(b.category)) errors.push('category must be one of: Water, Electric, Security, Cleaning');
  if (b.status && !["Open", "Fixed"].includes(b.status)) errors.push('status must be one of: Open, Fixed');
  return errors;
}

route('GET', '/api/complaints', (req, res, query) => {
  const s = '%' + (query.get('q') || '') + '%';
  send(res, 200, db.prepare('SELECT * FROM complaints WHERE issue LIKE ? ORDER BY id DESC').all(s));
});

route('GET', '/api/complaints/:id', (req, res, query, id) => {
  const row = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id);
  row ? send(res, 200, row) : send(res, 404, { error: 'Complaint not found' });
});

route('POST', '/api/complaints', async (req, res) => {
  const b = await readBody(req);
  const errors = validateComplaint(b);
  if (errors.length) return send(res, 400, { errors });
  const r = db.prepare('INSERT INTO complaints (resident, issue, category, status) VALUES (?, ?, ?, ?)').run(num(b.resident), str(b.issue), str(b.category), str(b.status));
  send(res, 201, db.prepare('SELECT * FROM complaints WHERE id = ?').get(r.lastInsertRowid));
});

route('PUT', '/api/complaints/:id', async (req, res, query, id) => {
  if (!db.prepare('SELECT id FROM complaints WHERE id = ?').get(id)) return send(res, 404, { error: 'Complaint not found' });
  const b = await readBody(req);
  const errors = validateComplaint(b);
  if (errors.length) return send(res, 400, { errors });
  db.prepare('UPDATE complaints SET resident = ?, issue = ?, category = ?, status = ? WHERE id = ?').run(num(b.resident), str(b.issue), str(b.category), str(b.status), id);
  send(res, 200, db.prepare('SELECT * FROM complaints WHERE id = ?').get(id));
});

route('DELETE', '/api/complaints/:id', (req, res, query, id) => {
  const r = db.prepare('DELETE FROM complaints WHERE id = ?').run(id);
  r.changes ? send(res, 200, { deleted: id }) : send(res, 404, { error: 'Complaint not found' });
});

// ---------- Maintenances ----------
function validateMaintenance(b) {
  const errors = [];
  if (b.resident === undefined || b.resident === null || String(b.resident).trim() === '') errors.push('resident is required');
  if (b.resident != null && b.resident !== '' && isNaN(Number(b.resident))) errors.push('resident must be a number');
  if (b.resident && !db.prepare('SELECT id FROM residents WHERE id = ?').get(Number(b.resident))) errors.push('resident not found');
  if (b.month === undefined || b.month === null || String(b.month).trim() === '') errors.push('month is required');
  if (b.amount === undefined || b.amount === null || String(b.amount).trim() === '') errors.push('amount is required');
  if (b.amount != null && b.amount !== '' && isNaN(Number(b.amount))) errors.push('amount must be a number');
  if (b.paid && !["Yes", "No"].includes(b.paid)) errors.push('paid must be one of: Yes, No');
  return errors;
}

route('GET', '/api/maintenances', (req, res, query) => {
  const s = '%' + (query.get('q') || '') + '%';
  send(res, 200, db.prepare('SELECT * FROM maintenances WHERE month LIKE ? ORDER BY id DESC').all(s));
});

route('GET', '/api/maintenances/:id', (req, res, query, id) => {
  const row = db.prepare('SELECT * FROM maintenances WHERE id = ?').get(id);
  row ? send(res, 200, row) : send(res, 404, { error: 'Maintenance not found' });
});

route('POST', '/api/maintenances', async (req, res) => {
  const b = await readBody(req);
  const errors = validateMaintenance(b);
  if (errors.length) return send(res, 400, { errors });
  const r = db.prepare('INSERT INTO maintenances (resident, month, amount, paid) VALUES (?, ?, ?, ?)').run(num(b.resident), str(b.month), num(b.amount), str(b.paid));
  send(res, 201, db.prepare('SELECT * FROM maintenances WHERE id = ?').get(r.lastInsertRowid));
});

route('PUT', '/api/maintenances/:id', async (req, res, query, id) => {
  if (!db.prepare('SELECT id FROM maintenances WHERE id = ?').get(id)) return send(res, 404, { error: 'Maintenance not found' });
  const b = await readBody(req);
  const errors = validateMaintenance(b);
  if (errors.length) return send(res, 400, { errors });
  db.prepare('UPDATE maintenances SET resident = ?, month = ?, amount = ?, paid = ? WHERE id = ?').run(num(b.resident), str(b.month), num(b.amount), str(b.paid), id);
  send(res, 200, db.prepare('SELECT * FROM maintenances WHERE id = ?').get(id));
});

route('DELETE', '/api/maintenances/:id', (req, res, query, id) => {
  const r = db.prepare('DELETE FROM maintenances WHERE id = ?').run(id);
  r.changes ? send(res, 200, { deleted: id }) : send(res, 404, { error: 'Maintenance not found' });
});

// ---------- Dashboard ----------
route('GET', '/api/stats', (req, res) => {
  const out = { counts: {}, totals: {}, groups: {} };
  out.counts.residents = db.prepare('SELECT COUNT(*) AS n FROM residents').get().n;
  out.counts.complaints = db.prepare('SELECT COUNT(*) AS n FROM complaints').get().n;
  out.groups['Complaints by category'] = db.prepare('SELECT category AS label, COUNT(*) AS n FROM complaints GROUP BY category').all();
  out.groups['Complaints by status'] = db.prepare('SELECT status AS label, COUNT(*) AS n FROM complaints GROUP BY status').all();
  out.counts.maintenances = db.prepare('SELECT COUNT(*) AS n FROM maintenances').get().n;
  out.totals['Maintenances · amount'] = db.prepare('SELECT COALESCE(SUM(amount), 0) AS s FROM maintenances').get().s;
  out.groups['Maintenances by paid'] = db.prepare('SELECT paid AS label, COUNT(*) AS n FROM maintenances GROUP BY paid').all();
  send(res, 200, out);
});

// ---------- HTTP server ----------
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    for (const r of routes) {
      const m = url.pathname.match(r.re);
      if (m && r.method === req.method) {
        if (!r.open && !currentUser(req)) return send(res, 401, { error: 'Please log in' });
        try { return await r.handler(req, res, url.searchParams, m[1] ? Number(m[1]) : undefined); }
        catch (err) { return send(res, 500, { error: err.message }); }
      }
    }
    return send(res, 404, { error: 'Not found' });
  }
  const file = path.join(PUBLIC, url.pathname === '/' ? 'index.html' : url.pathname);
  if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); return res.end('Not found');
  }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

if (require.main === module) server.listen(PORT, () => console.log('Apartment Society Manager running on http://localhost:' + PORT));
module.exports = server;
