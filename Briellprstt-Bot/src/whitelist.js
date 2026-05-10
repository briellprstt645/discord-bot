// ─────────────────────────────────────────────────────────
//  whitelist.js — Simpan & Load Whitelist dari File JSON
// ─────────────────────────────────────────────────────────
const fs   = require('fs');
const path = require('path');

const WL_PATH = path.join(__dirname, '..', 'data', 'whitelist.json');

// Pastikan folder data ada
const dir = path.dirname(WL_PATH);
if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

function loadWhitelist() {
  try {
    if (!fs.existsSync(WL_PATH)) return [];
    return JSON.parse(fs.readFileSync(WL_PATH, 'utf8'));
  } catch {
    return [];
  }
}

function saveWhitelist(list) {
  fs.writeFileSync(WL_PATH, JSON.stringify(list, null, 2), 'utf8');
}

function isWhitelisted(userId) {
  return loadWhitelist().includes(userId);
}

module.exports = { loadWhitelist, saveWhitelist, isWhitelisted };
