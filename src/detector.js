// ─────────────────────────────────────────────
//  detector.js — Anti-Spam & Anti-Phishing Engine
// ─────────────────────────────────────────────

// Tracking maps (in-memory per restart)
const messageTracker = new Map();   // userId → [timestamps]
const repeatTracker  = new Map();   // userId → { content, count }
const emojiTracker   = new Map();   // userId → [timestamps]

// ── PHISHING & BERBAHAYA ──────────────────────────────────
const PHISHING_PATTERNS = [
  // Domain phishing terkenal
  /discord[^.]*\.gift/i,
  /discord[^.]*\.gg[^/]/i,
  /discordnitro\./i,
  /free[_-]?nitro/i,
  /steamcommunity[^.]*\./i,
  /steam[^.]*community/i,
  /bit\.ly\/[a-z0-9]+/i,
  /tinyurl\.com/i,
  /cutt\.ly/i,
  /rb\.gy/i,
  /is\.gd/i,

  // Gift/reward scam
  /you\s+have\s+been\s+selected/i,
  /claim\s+your\s+(free\s+)?nitro/i,
  /click\s+here\s+to\s+claim/i,
  /free\s+robux/i,
  /free\s+gift\s+card/i,
  /congratulations.*won/i,

  // IP grabber & malware domains (pola umum)
  /grabify\.link/i,
  /iplogger\.org/i,
  /ipgrabber\./i,
  /leakinfo\.com/i,
  /blaze\.gg/i,

  // Phishing login
  /login.*verify.*account/i,
  /verify.*your.*discord/i,
  /suspicious.*activity.*account/i,
];

const SUSPICIOUS_KEYWORDS = [
  'airdrop gratis', 'klik link', 'verifikasi akun', 'akun di-banned',
  'hadiahmu menunggu', 'klaim sekarang', 'daftar gratis', 'menangkan hadiah',
  'limited time offer', 'act now', 'you won', 'click to claim',
  '@everyone free', '@here nitro',
];

// ── SPAM CONFIG ───────────────────────────────────────────
const SPAM_CONFIG = {
  MESSAGE_LIMIT:    5,    // pesan dalam TIME_WINDOW
  TIME_WINDOW:   5000,    // ms (5 detik)
  REPEAT_LIMIT:     3,    // pesan identik berturut
  MENTION_LIMIT:    5,    // max mention dalam 1 pesan
  EMOJI_LIMIT:     10,    // max emoji dalam 1 pesan
  CAPS_THRESHOLD: 0.8,    // 80% huruf kapital
  CAPS_MIN_LEN:    20,    // panjang min untuk cek caps
  NEWLINE_LIMIT:   15,    // max baris baru
  CHAR_REPEAT:     10,    // karakter berulang max
};

// ── CHECK PHISHING ────────────────────────────────────────
function checkPhishing(content) {
  if (!content) return null;

  // Cek URL phishing
  for (const pattern of PHISHING_PATTERNS) {
    if (pattern.test(content)) {
      return {
        type: '🎣 Phishing / Link Berbahaya',
        reason: `Terdeteksi pola phishing: ${pattern.toString().slice(1, 30)}...`,
        severity: 'critical',
      };
    }
  }

  // Cek keyword mencurigakan
  const lower = content.toLowerCase();
  for (const kw of SUSPICIOUS_KEYWORDS) {
    if (lower.includes(kw)) {
      return {
        type: '⚠️ Konten Mencurigakan',
        reason: `Keyword mencurigakan: "${kw}"`,
        severity: 'high',
      };
    }
  }

  // Cek banyak link sekaligus (3+ URL)
  const urlCount = (content.match(/https?:\/\/[^\s]+/g) || []).length;
  if (urlCount >= 3) {
    return {
      type: '🔗 Spam Link',
      reason: `Mengirim ${urlCount} link sekaligus`,
      severity: 'high',
    };
  }

  return null;
}

// ── CHECK SPAM ────────────────────────────────────────────
function checkSpam(message) {
  const userId  = message.author.id;
  const content = message.content;
  const now     = Date.now();

  // 1. Rate-limit: terlalu banyak pesan
  const msgs = (messageTracker.get(userId) || []).filter(t => now - t < SPAM_CONFIG.TIME_WINDOW);
  msgs.push(now);
  messageTracker.set(userId, msgs);

  if (msgs.length > SPAM_CONFIG.MESSAGE_LIMIT) {
    return {
      type: '💨 Spam Pesan',
      reason: `${msgs.length} pesan dalam ${SPAM_CONFIG.TIME_WINDOW / 1000} detik`,
      severity: 'medium',
    };
  }

  // 2. Pesan berulang
  const rep = repeatTracker.get(userId);
  if (rep && rep.content === content.trim()) {
    rep.count++;
    if (rep.count >= SPAM_CONFIG.REPEAT_LIMIT) {
      return {
        type: '🔁 Pesan Berulang',
        reason: `Pesan sama dikirim ${rep.count}x`,
        severity: 'medium',
      };
    }
  } else {
    repeatTracker.set(userId, { content: content.trim(), count: 1 });
  }

  // 3. Terlalu banyak mention
  const mentions = message.mentions.users.size + message.mentions.roles.size;
  if (mentions >= SPAM_CONFIG.MENTION_LIMIT) {
    return {
      type: '📢 Mention Spam',
      reason: `${mentions} mention dalam 1 pesan`,
      severity: 'high',
    };
  }

  // 4. Mass @everyone/@here oleh non-admin
  if (message.mentions.everyone) {
    return {
      type: '📣 @everyone/@here Tidak Sah',
      reason: 'Mention massal tanpa izin admin',
      severity: 'high',
    };
  }

  // 5. Terlalu banyak emoji
  const emojiCount = (content.match(/[\u{1F300}-\u{1FFFF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/gu) || []).length
    + (content.match(/<a?:\w+:\d+>/g) || []).length;
  if (emojiCount > SPAM_CONFIG.EMOJI_LIMIT) {
    return {
      type: '😵 Emoji Spam',
      reason: `${emojiCount} emoji dalam 1 pesan`,
      severity: 'low',
    };
  }

  // 6. Pesan CAPS berlebihan
  if (content.length > SPAM_CONFIG.CAPS_MIN_LEN) {
    const letters = content.replace(/[^a-zA-Z]/g, '');
    const upper   = content.replace(/[^A-Z]/g, '');
    if (letters.length > 10 && upper.length / letters.length > SPAM_CONFIG.CAPS_THRESHOLD) {
      return {
        type: '📢 Teks CAPSLOCK Berlebihan',
        reason: `${Math.round(upper.length / letters.length * 100)}% huruf kapital`,
        severity: 'low',
      };
    }
  }

  // 7. Karakter berulang (aaaaaaa, !!!!!!!!)
  if (/(.)\1{9,}/u.test(content)) {
    return {
      type: '🔤 Karakter Berulang',
      reason: 'Karakter sama diulang lebih dari 10 kali',
      severity: 'low',
    };
  }

  // 8. Pesan sangat panjang (wall of text)
  if (content.length > 1500) {
    return {
      type: '📄 Pesan Terlalu Panjang',
      reason: `${content.length} karakter (max 1500)`,
      severity: 'low',
    };
  }

  return null;
}

// ── CHECK RAID PATTERN ────────────────────────────────────
const raidMsgTracker = new Map(); // guildId → [{ userId, time }]

function checkRaidPattern(message) {
  const guildId = message.guild.id;
  const now     = Date.now();

  const recent = (raidMsgTracker.get(guildId) || [])
    .filter(m => now - m.time < 5000);

  // Hitung unique users
  const uniqueUsers = new Set(recent.map(m => m.userId));
  recent.push({ userId: message.author.id, time: now });
  raidMsgTracker.set(guildId, recent);

  // Jika 8+ pesan dari 5+ user berbeda dalam 5 detik → raid
  if (recent.length >= 8 && uniqueUsers.size >= 5) {
    return {
      type: '🚨 Pola Raid Terdeteksi',
      reason: `${recent.length} pesan dari ${uniqueUsers.size} user dalam 5 detik`,
      severity: 'critical',
    };
  }

  return null;
}

// Bersihkan tracker setiap 30 detik
setInterval(() => {
  const cutoff = Date.now() - 30_000;
  for (const [k, v] of messageTracker) {
    const filtered = v.filter(t => t > cutoff);
    if (filtered.length === 0) messageTracker.delete(k);
    else messageTracker.set(k, filtered);
  }
}, 30_000);

module.exports = { checkSpam, checkPhishing, checkRaidPattern };
