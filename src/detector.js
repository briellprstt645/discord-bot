// ─────────────────────────────────────────────
//  detector.js — Anti-Spam, Anti-Phishing, Anti-Invite Engine
// ─────────────────────────────────────────────

const messageTracker = new Map();
const repeatTracker  = new Map();
const emojiTracker   = new Map();

const PHISHING_PATTERNS = [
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
  /you\s+have\s+been\s+selected/i,
  /claim\s+your\s+(free\s+)?nitro/i,
  /click\s+here\s+to\s+claim/i,
  /free\s+robux/i,
  /free\s+gift\s+card/i,
  /congratulations.*won/i,
  /grabify\.link/i,
  /iplogger\.org/i,
  /ipgrabber\./i,
  /leakinfo\.com/i,
  /blaze\.gg/i,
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

const SPAM_CONFIG = {
  MESSAGE_LIMIT:    5,
  TIME_WINDOW:   5000,
  REPEAT_LIMIT:     3,
  MENTION_LIMIT:    5,
  EMOJI_LIMIT:     10,
  CAPS_THRESHOLD: 0.8,
  CAPS_MIN_LEN:    20,
  NEWLINE_LIMIT:   15,
  CHAR_REPEAT:     10,
};

// Regex untuk mendeteksi invite Discord dan URL umum
const INVITE_REGEX = /discord(?:\.gg|app\.com\/invite|\.com\/invite)\/[a-zA-Z0-9\-]+/i;
const URL_REGEX    = /https?:\/\/[^\s]+/gi;

function checkPhishing(content) {
  if (!content) return null;

  for (const pattern of PHISHING_PATTERNS) {
    if (pattern.test(content)) {
      return {
        type: 'Phishing / Link Berbahaya',
        reason: `Terdeteksi pola phishing: ${pattern.toString().slice(1, 30)}...`,
        severity: 'critical',
        isLink: true,
      };
    }
  }

  const lower = content.toLowerCase();
  for (const kw of SUSPICIOUS_KEYWORDS) {
    if (lower.includes(kw)) {
      return {
        type: 'Konten Mencurigakan',
        reason: `Keyword mencurigakan: "${kw}"`,
        severity: 'high',
        isLink: false,
      };
    }
  }

  const urlCount = (content.match(URL_REGEX) || []).length;
  if (urlCount >= 3) {
    return {
      type: 'Spam Link',
      reason: `Mengirim ${urlCount} link sekaligus`,
      severity: 'high',
      isLink: true,
    };
  }

  return null;
}

function checkInviteLink(content) {
  if (!content) return null;
  if (INVITE_REGEX.test(content)) {
    return {
      type: 'Invite Server Tidak Resmi',
      reason: 'Mengirim link invite Discord yang tidak diizinkan',
      severity: 'high',
      isLink: true,
    };
  }
  return null;
}

function checkSpam(message) {
  const userId  = message.author.id;
  const content = message.content;
  const now     = Date.now();

  const msgs = (messageTracker.get(userId) || []).filter(t => now - t < SPAM_CONFIG.TIME_WINDOW);
  msgs.push(now);
  messageTracker.set(userId, msgs);

  if (msgs.length > SPAM_CONFIG.MESSAGE_LIMIT) {
    return {
      type: 'Spam Pesan',
      reason: `${msgs.length} pesan dalam ${SPAM_CONFIG.TIME_WINDOW / 1000} detik`,
      severity: 'medium',
      isLink: false,
    };
  }

  const rep = repeatTracker.get(userId);
  if (rep && rep.content === content.trim()) {
    rep.count++;
    if (rep.count >= SPAM_CONFIG.REPEAT_LIMIT) {
      return {
        type: 'Pesan Berulang',
        reason: `Pesan sama dikirim ${rep.count}x`,
        severity: 'medium',
        isLink: false,
      };
    }
  } else {
    repeatTracker.set(userId, { content: content.trim(), count: 1 });
  }

  const mentions = message.mentions.users.size + message.mentions.roles.size;
  if (mentions >= SPAM_CONFIG.MENTION_LIMIT) {
    return {
      type: 'Mention Spam',
      reason: `${mentions} mention dalam 1 pesan`,
      severity: 'high',
      isLink: false,
    };
  }

  if (message.mentions.everyone) {
    return {
      type: '@everyone/@here Tidak Sah',
      reason: 'Mention massal tanpa izin admin',
      severity: 'high',
      isLink: false,
    };
  }

  const emojiCount = (content.match(/[\u{1F300}-\u{1FFFF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/gu) || []).length
    + (content.match(/<a?:\w+:\d+>/g) || []).length;
  if (emojiCount > SPAM_CONFIG.EMOJI_LIMIT) {
    return {
      type: 'Emoji Spam',
      reason: `${emojiCount} emoji dalam 1 pesan`,
      severity: 'low',
      isLink: false,
    };
  }

  if (content.length > SPAM_CONFIG.CAPS_MIN_LEN) {
    const letters = content.replace(/[^a-zA-Z]/g, '');
    const upper   = content.replace(/[^A-Z]/g, '');
    if (letters.length > 10 && upper.length / letters.length > SPAM_CONFIG.CAPS_THRESHOLD) {
      return {
        type: 'Teks CAPSLOCK Berlebihan',
        reason: `${Math.round(upper.length / letters.length * 100)}% huruf kapital`,
        severity: 'low',
        isLink: false,
      };
    }
  }

  if (/(.)\\1{9,}/u.test(content)) {
    return {
      type: 'Karakter Berulang',
      reason: 'Karakter sama diulang lebih dari 10 kali',
      severity: 'low',
      isLink: false,
    };
  }

  if (content.length > 1500) {
    return {
      type: 'Pesan Terlalu Panjang',
      reason: `${content.length} karakter (max 1500)`,
      severity: 'low',
      isLink: false,
    };
  }

  return null;
}

const raidMsgTracker = new Map();

function checkRaidPattern(message) {
  const guildId = message.guild.id;
  const now     = Date.now();

  const recent = (raidMsgTracker.get(guildId) || [])
    .filter(m => now - m.time < 5000);

  const uniqueUsers = new Set(recent.map(m => m.userId));
  recent.push({ userId: message.author.id, time: now });
  raidMsgTracker.set(guildId, recent);

  if (recent.length >= 8 && uniqueUsers.size >= 5) {
    return {
      type: 'Pola Raid Terdeteksi',
      reason: `${recent.length} pesan dari ${uniqueUsers.size} user dalam 5 detik`,
      severity: 'critical',
      isLink: false,
    };
  }

  return null;
}

setInterval(() => {
  const cutoff = Date.now() - 30_000;
  for (const [k, v] of messageTracker) {
    const filtered = v.filter(t => t > cutoff);
    if (filtered.length === 0) messageTracker.delete(k);
    else messageTracker.set(k, filtered);
  }
}, 30_000);

module.exports = { checkSpam, checkPhishing, checkRaidPattern, checkInviteLink };
