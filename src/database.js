// ─────────────────────────────────────────────
//  database.js — Penyimpanan Pelanggaran (SQLite)
// ─────────────────────────────────────────────
const Database = require('better-sqlite3');
const path     = require('path');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'violations.db');

// Pastikan folder data ada
const fs = require('fs');
const dir = path.dirname(DB_PATH);
if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

const db = new Database(DB_PATH);

// ── Inisialisasi Tabel ────────────────────────────────────
db.exec(`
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

// ── Log Pelanggaran ───────────────────────────────────────
const stmtInsert = db.prepare(`
  INSERT INTO violations (user_id, guild_id, type, reason)
  VALUES (@userId, @guildId, @type, @reason)
`);

async function logViolation(userId, guildId, type, reason) {
  try {
    stmtInsert.run({ userId, guildId, type, reason });
  } catch (e) {
    console.error('DB logViolation error:', e.message);
  }
}

// ── Hitung Pelanggaran (30 hari terakhir) ─────────────────
const stmtCount = db.prepare(`
  SELECT COUNT(*) as total
  FROM violations
  WHERE user_id = @userId
    AND guild_id = @guildId
    AND timestamp > strftime('%s','now') - 2592000
`);

async function getViolationCount(userId, guildId) {
  try {
    const row = stmtCount.get({ userId, guildId });
    return row?.total ?? 0;
  } catch (e) {
    console.error('DB getViolationCount error:', e.message);
    return 0;
  }
}

// ── Tambah Manual Warning ─────────────────────────────────
const stmtWarn = db.prepare(`
  INSERT INTO warnings (user_id, guild_id, mod_id, reason)
  VALUES (@userId, @guildId, @modId, @reason)
`);

async function addWarning(userId, guildId, modId, reason) {
  try {
    stmtWarn.run({ userId, guildId, modId, reason });
  } catch (e) {
    console.error('DB addWarning error:', e.message);
  }
}

// ── Ambil Riwayat ─────────────────────────────────────────
const stmtHistory = db.prepare(`
  SELECT type, reason, datetime(timestamp, 'unixepoch') as date
  FROM violations
  WHERE user_id = @userId AND guild_id = @guildId
  ORDER BY timestamp DESC
  LIMIT 10
`);

async function getHistory(userId, guildId) {
  try {
    return stmtHistory.all({ userId, guildId });
  } catch (e) {
    console.error('DB getHistory error:', e.message);
    return [];
  }
}

// ── Reset (admin) ─────────────────────────────────────────
async function resetViolations(userId, guildId) {
  try {
    db.prepare('DELETE FROM violations WHERE user_id = ? AND guild_id = ?')
      .run(userId, guildId);
    return true;
  } catch (e) {
    console.error('DB resetViolations error:', e.message);
    return false;
  }
}

module.exports = { logViolation, getViolationCount, addWarning, getHistory, resetViolations };
