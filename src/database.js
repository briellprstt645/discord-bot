// ─────────────────────────────────────────────
//  database.js — Penyimpanan Pelanggaran (sql.js)
// ─────────────────────────────────────────────
const initSqlJs = require('sql.js');
const path = require('path');
const fs = require('fs');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'violations.db');
const dir = path.dirname(DB_PATH);
if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

let db;

async function getDb() {
  if (db) return db;
  const SQL = await initSqlJs();
  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }
  db.run(`
    CREATE TABLE IF NOT EXISTS violations (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id   TEXT    NOT NULL,
      guild_id  TEXT    NOT NULL,
      type      TEXT    NOT NULL,
      reason    TEXT,
      timestamp INTEGER DEFAULT (strftime('%s','now'))
    );
    CREATE TABLE IF NOT EXISTS warnings (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id   TEXT    NOT NULL,
      guild_id  TEXT    NOT NULL,
      mod_id    TEXT,
      reason    TEXT,
      timestamp INTEGER DEFAULT (strftime('%s','now'))
    );
    CREATE INDEX IF NOT EXISTS idx_violations_user_guild
      ON violations(user_id, guild_id);
  `);
  save();
  return db;
}

function save() {
  if (!db) return;
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

async function logViolation(userId, guildId, type, reason) {
  try {
    const d = await getDb();
    d.run('INSERT INTO violations (user_id, guild_id, type, reason) VALUES (?,?,?,?)',
      [userId, guildId, type, reason]);
    save();
  } catch (e) { console.error('DB logViolation error:', e.message); }
}

async function getViolationCount(userId, guildId) {
  try {
    const d = await getDb();
    const res = d.exec(
      `SELECT COUNT(*) as total FROM violations WHERE user_id=? AND guild_id=? AND timestamp > strftime('%s','now') - 2592000`,
      [userId, guildId]
    );
    return res[0]?.values[0][0] ?? 0;
  } catch (e) { console.error('DB getViolationCount error:', e.message); return 0; }
}

async function addWarning(userId, guildId, modId, reason) {
  try {
    const d = await getDb();
    d.run('INSERT INTO warnings (user_id, guild_id, mod_id, reason) VALUES (?,?,?,?)',
      [userId, guildId, modId, reason]);
    save();
  } catch (e) { console.error('DB addWarning error:', e.message); }
}

async function getHistory(userId, guildId) {
  try {
    const d = await getDb();
    const res = d.exec(
      `SELECT type, reason, datetime(timestamp, 'unixepoch') as date FROM violations WHERE user_id=? AND guild_id=? ORDER BY timestamp DESC LIMIT 10`,
      [userId, guildId]
    );
    if (!res[0]) return [];
    return res[0].values.map(row => ({ type: row[0], reason: row[1], date: row[2] }));
  } catch (e) { console.error('DB getHistory error:', e.message); return []; }
}

async function resetViolations(userId, guildId) {
  try {
    const d = await getDb();
    d.run('DELETE FROM violations WHERE user_id=? AND guild_id=?', [userId, guildId]);
    save();
    return true;
  } catch (e) { console.error('DB resetViolations error:', e.message); return false; }
}

module.exports = { logViolation, getViolationCount, addWarning, getHistory, resetViolations };
