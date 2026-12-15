// Apartment Society Manager — database layer
// Copyright (c) 2026 Aariz Rafi. All rights reserved.
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const db = new DatabaseSync(process.env.DB_FILE || path.join(__dirname, 'data.db'));
db.exec('PRAGMA foreign_keys = ON');
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS residents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    flat TEXT NOT NULL,
    phone TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS complaints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    resident INTEGER NOT NULL REFERENCES residents(id) ON DELETE CASCADE,
    issue TEXT NOT NULL,
    category TEXT,
    status TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS maintenances (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    resident INTEGER NOT NULL REFERENCES residents(id) ON DELETE CASCADE,
    month TEXT NOT NULL,
    amount REAL NOT NULL,
    paid TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
`);

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  return salt + ':' + crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password, stored) {
  const [salt, key] = stored.split(':');
  const test = crypto.scryptSync(password, salt, 64);
  return crypto.timingSafeEqual(Buffer.from(key, 'hex'), test);
}

// Demo data on first run (demo login: demo@example.com / demo1234)
if (!db.prepare('SELECT COUNT(*) AS n FROM users').get().n) {
  db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
    .run('Demo User', 'demo@example.com', hashPassword('demo1234'));
  const insResident = db.prepare('INSERT INTO residents (name, flat, phone) VALUES (?, ?, ?)');
  insResident.run("Ali Khan", "Flat 1", "0300-1234500");
  insResident.run("Sara Ahmed", "Flat 2", "0300-1234511");
  insResident.run("Usman Tariq", "Flat 3", "0300-1234522");
  const insComplaint = db.prepare('INSERT INTO complaints (resident, issue, category, status) VALUES (?, ?, ?, ?)');
  insComplaint.run(1, "Issue 1", "Water", "Open");
  insComplaint.run(2, "Issue 2", "Electric", "Fixed");
  insComplaint.run(3, "Issue 3", "Security", "Open");
  const insMaintenance = db.prepare('INSERT INTO maintenances (resident, month, amount, paid) VALUES (?, ?, ?, ?)');
  insMaintenance.run(1, "Month 1", 12, "Yes");
  insMaintenance.run(2, "Month 2", 45, "No");
  insMaintenance.run(3, "Month 3", 7, "Yes");
}

module.exports = { db, hashPassword, verifyPassword };
