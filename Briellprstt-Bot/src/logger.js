// ─────────────────────────────────────────────
//  logger.js — Console & Alert Logging
// ─────────────────────────────────────────────

const COLORS = {
  reset:  '\x1b[0m',
  red:    '\x1b[31m',
  yellow: '\x1b[33m',
  green:  '\x1b[32m',
  cyan:   '\x1b[36m',
  bold:   '\x1b[1m',
};

function timestamp() {
  return new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
}

function log(level, emoji, color, ...args) {
  console.log(`${color}${COLORS.bold}[${timestamp()}] ${emoji} [${level}]${COLORS.reset}`, ...args);
}

const logger = {
  info:  (...a) => log('INFO',  'ℹ️ ', COLORS.cyan,   ...a),
  warn:  (...a) => log('WARN',  '⚠️ ', COLORS.yellow, ...a),
  error: (...a) => log('ERROR', '❌', COLORS.red,    ...a),
  ok:    (...a) => log('OK',    '✅', COLORS.green,  ...a),
};

// Placeholder untuk webhook alert (opsional)
async function sendAlert(webhookUrl, embed) {
  if (!webhookUrl) return;
  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ embeds: [embed] }),
    });
  } catch (e) {
    logger.error('Gagal kirim webhook alert:', e.message);
  }
}

module.exports = { logger, sendAlert };
