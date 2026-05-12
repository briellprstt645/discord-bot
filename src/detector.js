// ─────────────────────────────────────────────
//  detector.js — Anti-Spam, Anti-Phishing, Anti-Invite Engine
// ─────────────────────────────────────────────

const messageTracker    = new Map();
const repeatTracker     = new Map();
const emojiTracker      = new Map();
const phishingTracker   = new Map();
const cryptoTracker     = new Map();

const OFFICIAL_DISCORD_DOMAINS = [
  'discord.com',
  'discord.gg',
  'discordapp.com',
  'cdn.discordapp.com',
  'media.discordapp.net',
  'discord.new',
  'discord.dev',
  'discordstatus.com',
  'dis.gd',
];

function extractUrls(content) {
  return (content.match(/https?:\/\/[^\s<>"]+/gi) || []);
}

function isOfficialDiscordUrl(url) {
  try {
    const hostname = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
    return OFFICIAL_DISCORD_DOMAINS.some(
      d => hostname === d || hostname.endsWith('.' + d)
    );
  } catch {
    return false;
  }
}

// Hanya mencocokkan domain yang BUKAN official dan mengandung kata "discord"
// Tidak menyentuh URL yang sudah lolos isOfficialDiscordUrl()
const PHISHING_PATTERNS = [
  // Domain palsu yang meniru discord tapi bukan official
  /^https?:\/\/(?!(?:www\.)?(?:discord\.com|discord\.gg|discordapp\.com|cdn\.discordapp\.com|media\.discordapp\.net|discord\.new|discord\.dev|discordstatus\.com|dis\.gd)(?:\/|$))(?:[a-z0-9-]*discord[a-z0-9-]*\.[a-z]{2,}|[a-z0-9-]*discordnitro[a-z0-9-]*\.[a-z]{2,})/i,
  // Domain palsu Steam
  /^https?:\/\/(?!(?:www\.)?(?:store\.steampowered\.com|steamcommunity\.com|steampowered\.com)(?:\/|$))(?:[a-z0-9-]*steam[a-z0-9-]*community[a-z0-9-]*\.[a-z]{2,}|[a-z0-9-]*steamcommunity[a-z0-9-]*\.(?!com(?:\/|$))[a-z]{2,})/i,
  // URL shortener umum yang sering dipakai phishing
  /^https?:\/\/(?:bit\.ly|tinyurl\.com|cutt\.ly|rb\.gy|is\.gd|t\.co|shrtco\.de)\/[a-zA-Z0-9]+/i,
  // IP logger / grabber
  /^https?:\/\/(?:[a-z0-9-]*\.)?(?:grabify\.link|iplogger\.org|ipgrabber\.[a-z]{2,}|2no\.co|yip\.su|leakinfo\.com|psychz\.net)/i,
];

const PHISHING_TEXT_PATTERNS = [
  /you\s+have\s+been\s+selected/i,
  /claim\s+your\s+(free\s+)?nitro/i,
  /click\s+here\s+to\s+claim/i,
  /free\s+robux/i,
  /free\s+gift\s+card/i,
  /congratulations.*won/i,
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
  MESSAGE_LIMIT:     5,
  TIME_WINDOW:    5000,
  REPEAT_LIMIT:      3,
  MENTION_LIMIT:     5,
  EMOJI_LIMIT:      10,
  CAPS_THRESHOLD:  0.8,
  CAPS_MIN_LEN:     20,
  NEWLINE_LIMIT:    15,
  CHAR_REPEAT:      10,
  PHISHING_WARN:     2,
  CRYPTO_WARN:       2,
};

const CRYPTO_KEYWORDS = [
  'trading', 'crypto', 'bitcoin', 'btc', 'ethereum', 'eth', 'binance',
  'profit', 'investasi crypto', 'sinyal trading', 'pump', 'airdrop',
  'usdt', 'nft drop', 'web3 reward', 'passive income crypto',
];

const INVITE_REGEX = /discord(?:\.gg|app\.com\/invite|\.com\/invite)\/[a-zA-Z0-9\-]+/i;

function isOfficialInviteUrl(rawUrl) {
  try {
    const url = rawUrl.startsWith('http') ? rawUrl : 'https://' + rawUrl;
    return isOfficialDiscordUrl(url);
  } catch {
    return false;
  }
}

function checkPhishing(content) {
  if (!content) return null;

  const urls           = extractUrls(content);
  const nonOfficialUrls = urls.filter(url => !isOfficialDiscordUrl(url));

  // Periksa setiap URL non-resmi terhadap pattern phishing berbasis URL
  for (const url of nonOfficialUrls) {
    for (const pattern of PHISHING_PATTERNS) {
      if (pattern.test(url)) {
        return {
          type: 'Phishing / Link Berbahaya',
          reason: `Terdeteksi link mencurigakan yang meniru layanan resmi: ${url.slice(0, 60)}`,
          severity: 'critical',
          isLink: true,
        };
      }
    }
  }

  // Periksa teks pesan (bukan URL) terhadap pattern teks phishing
  const contentWithoutUrls = content.replace(/https?:\/\/[^\s<>"]+/gi, '');
  for (const pattern of PHISHING_TEXT_PATTERNS) {
    if (pattern.test(contentWithoutUrls)) {
      return {
        type: 'Konten Mencurigakan',
        reason: 'Teks pesan mengandung pola phishing',
        severity: 'high',
        isLink: false,
      };
    }
  }

  // Periksa keyword mencurigakan pada teks tanpa URL
  const lower = contentWithoutUrls.toLowerCase();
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

  // Terlalu banyak URL non-resmi sekaligus
  if (nonOfficialUrls.length >= 3) {
    return {
      type: 'Spam Link',
      reason: `Mengirim ${nonOfficialUrls.length} link non-resmi sekaligus`,
      severity: 'high',
      isLink: true,
    };
  }

  return null;
}

function checkInviteLink(content) {
  if (!content) return null;

  const matches = content.match(
    /(?:https?:\/\/)?discord(?:\.gg|app\.com\/invite|\.com\/invite)\/[a-zA-Z0-9\-]+/gi
  );
  if (!matches) return null;

  // Loloskan semua invite yang berasal dari domain resmi Discord
  const nonOfficialInvites = matches.filter(m => !isOfficialInviteUrl(m));
  if (nonOfficialInvites.length === 0) return null;

  return {
    type: 'Invite Server Tidak Resmi',
    reason: 'Mengirim link invite Discord yang tidak diizinkan',
    severity: 'high',
    isLink: true,
  };
}

function checkCryptoImage(message) {
  const attachments = message.attachments;
  if (!attachments || attachments.size === 0) return null;

  const hasImage = [...attachments.values()].some(a =>
    a.contentType && a.contentType.startsWith('image/')
  );
  if (!hasImage) return null;

  const content = (message.content || '').toLowerCase();
  const hasCryptoKeyword = CRYPTO_KEYWORDS.some(kw => content.includes(kw));

  if (hasCryptoKeyword) {
    return {
      type: 'Gambar Trading Crypto',
      reason: 'Mengirim gambar disertai konten trading/crypto',
      severity: 'high',
      isLink: false,
    };
  }

  return null;
}

function getPhishingCount(userId, guildId) {
  const key = `${guildId}:${userId}`;
  return phishingTracker.get(key) || 0;
}

function incrementPhishingCount(userId, guildId) {
  const key   = `${guildId}:${userId}`;
  const count = (phishingTracker.get(key) || 0) + 1;
  phishingTracker.set(key, count);
  return count;
}

function getCryptoCount(userId, guildId) {
  const key = `${guildId}:${userId}`;
  return cryptoTracker.get(key) || 0;
}

function incrementCryptoCount(userId, guildId) {
  const key   = `${guildId}:${userId}`;
  const count = (cryptoTracker.get(key) || 0) + 1;
  cryptoTracker.set(key, count);
  return count;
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

module.exports = {
  checkSpam,
  checkPhishing,
  checkRaidPattern,
  checkInviteLink,
  checkCryptoImage,
  getPhishingCount,
  incrementPhishingCount,
  getCryptoCount,
  incrementCryptoCount,
  SPAM_CONFIG,
};
