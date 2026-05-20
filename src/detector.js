// ─────────────────────────────────────────────────────────
//  detector.js — Anti-Spam, Anti-Phishing, Anti-Invite Engine
//  + Vision-based Image Phishing Detection (Claude API)
// ─────────────────────────────────────────────────────────

const https = require('https');

const messageTracker  = new Map();
const repeatTracker   = new Map();
const emojiTracker    = new Map();
const phishingTracker = new Map();
const cryptoTracker   = new Map();
const promoTracker    = new Map();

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

const PHISHING_PATTERNS = [
  /^https?:\/\/(?!(?:www\.)?(?:discord\.com|discord\.gg|discordapp\.com|cdn\.discordapp\.com|media\.discordapp\.net|discord\.new|discord\.dev|discordstatus\.com|dis\.gd)(?:\/|$))(?:[a-z0-9-]*discord[a-z0-9-]*\.[a-z]{2,}|[a-z0-9-]*discordnitro[a-z0-9-]*\.[a-z]{2,})/i,
  /^https?:\/\/(?!(?:www\.)?(?:store\.steampowered\.com|steamcommunity\.com|steampowered\.com)(?:\/|$))(?:[a-z0-9-]*steam[a-z0-9-]*community[a-z0-9-]*\.[a-z]{2,}|[a-z0-9-]*steamcommunity[a-z0-9-]*\.(?!com(?:\/|$))[a-z]{2,})/i,
  /^https?:\/\/(?:bit\.ly|tinyurl\.com|cutt\.ly|rb\.gy|is\.gd|t\.co|shrtco\.de)\/[a-zA-Z0-9]+/i,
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
  MESSAGE_LIMIT:    5,
  TIME_WINDOW:   5000,
  REPEAT_LIMIT:     3,
  MENTION_LIMIT:    5,
  EMOJI_LIMIT:     10,
  CAPS_THRESHOLD: 0.8,
  CAPS_MIN_LEN:    20,
  NEWLINE_LIMIT:   15,
  CHAR_REPEAT:     10,
  PHISHING_WARN:    2,
  CRYPTO_WARN:      2,
};

const CRYPTO_KEYWORDS = [
  'trading', 'crypto', 'bitcoin', 'btc', 'ethereum', 'eth', 'binance',
  'profit', 'investasi crypto', 'sinyal trading', 'pump', 'airdrop',
  'usdt', 'nft drop', 'web3 reward', 'passive income crypto',
];

// ─────────────────────────────────────────────────────────
//  VISION-BASED IMAGE PHISHING DETECTION
//  Kirim gambar ke Claude Vision API untuk analisis mendalam
// ─────────────────────────────────────────────────────────

const VISION_PHISHING_PROMPT = `Kamu adalah sistem deteksi phishing otomatis untuk server Discord. 
Analisis gambar ini dengan teliti dan tentukan apakah gambar tersebut merupakan konten phishing, scam, atau promosi crypto/gambling yang mencurigakan.

Cek hal-hal berikut:
1. Apakah ada tampilan "Withdrawal Success" atau klaim uang berhasil ditarik (USDT, crypto, dll)?
2. Apakah ada nama/foto tokoh terkenal (MrBeast, Elon Musk, dll) yang digunakan untuk mempromosikan crypto casino atau gambling?
3. Apakah ada website gambling atau crypto casino (contoh: gambwix.com, dll)?
4. Apakah ada kode promo atau instruksi "daftar dan klaim bonus $X"?
5. Apakah ada tangkapan layar chat/tweet palsu yang menampilkan giveaway crypto?
6. Apakah ada gambar "bukti transfer" crypto yang terlihat dibuat-buat?
7. Apakah ada konten yang mendorong orang untuk mengklik link atau mendaftar ke situs tertentu?

Jawab HANYA dalam format JSON berikut tanpa teks tambahan apapun:
{
  "isPhishing": true/false,
  "confidence": "high/medium/low",
  "category": "crypto_scam/gambling_promo/fake_giveaway/celebrity_impersonation/fake_proof/clean",
  "reason": "penjelasan singkat dalam bahasa Indonesia maksimal 100 karakter"
}`;

async function fetchImageAsBase64(url) {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? require('https') : require('http');
    protocol.get(url, (res) => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const buffer = Buffer.concat(chunks);
        const base64 = buffer.toString('base64');
        const contentType = res.headers['content-type'] || 'image/jpeg';
        resolve({ base64, contentType });
      });
      res.on('error', reject);
    }).on('error', reject);
  });
}

async function analyzeImageWithVision(imageUrl) {
  if (!process.env.ANTHROPIC_API_KEY) return null;

  try {
    const { base64, contentType } = await fetchImageAsBase64(imageUrl);
    const supportedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    const mediaType = supportedTypes.includes(contentType) ? contentType : 'image/jpeg';

    const requestBody = JSON.stringify({
      model: 'claude-opus-4-5',
      max_tokens: 256,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: mediaType,
                data: base64,
              },
            },
            {
              type: 'text',
              text: VISION_PHISHING_PROMPT,
            },
          ],
        },
      ],
    });

    const result = await new Promise((resolve, reject) => {
      const req = https.request(
        {
          hostname: 'api.anthropic.com',
          path: '/v1/messages',
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': process.env.ANTHROPIC_API_KEY,
            'anthropic-version': '2023-06-01',
          },
        },
        (res) => {
          let data = '';
          res.on('data', chunk => (data += chunk));
          res.on('end', () => {
            try {
              resolve(JSON.parse(data));
            } catch {
              reject(new Error('Invalid JSON response'));
            }
          });
        }
      );
      req.on('error', reject);
      req.write(requestBody);
      req.end();
    });

    if (!result.content || !result.content[0]) return null;

    const text = result.content[0].text.trim();
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;

    return JSON.parse(jsonMatch[0]);
  } catch {
    return null;
  }
}

async function checkCryptoImageVision(message) {
  const attachments = message.attachments;
  if (!attachments || attachments.size === 0) return null;

  const imageAttachments = [...attachments.values()].filter(
    a => a.contentType && a.contentType.startsWith('image/')
  );
  if (imageAttachments.length === 0) return null;

  const contentText = (message.content || '').toLowerCase();
  const hasCryptoKeyword = CRYPTO_KEYWORDS.some(kw => contentText.includes(kw));

  if (hasCryptoKeyword) {
    return {
      type: 'Gambar Trading Crypto',
      reason: 'Mengirim gambar disertai konten trading/crypto',
      severity: 'high',
      isLink: false,
      detectionMethod: 'keyword',
    };
  }

  for (const attachment of imageAttachments) {
    const visionResult = await analyzeImageWithVision(attachment.url);

    if (!visionResult) continue;

    if (visionResult.isPhishing && (visionResult.confidence === 'high' || visionResult.confidence === 'medium')) {
      const categoryLabels = {
        crypto_scam:             'Scam Crypto',
        gambling_promo:          'Promosi Gambling Ilegal',
        fake_giveaway:           'Giveaway Palsu',
        celebrity_impersonation: 'Penyalahgunaan Identitas Selebriti',
        fake_proof:              'Bukti Transfer Palsu',
      };

      const label = categoryLabels[visionResult.category] || 'Konten Phishing';
      const severityMap = { high: 'critical', medium: 'high', low: 'medium' };

      return {
        type: `Gambar Phishing — ${label}`,
        reason: visionResult.reason || 'Gambar terdeteksi mengandung konten phishing/scam',
        severity: severityMap[visionResult.confidence] || 'high',
        isLink: false,
        detectionMethod: 'vision',
        visionCategory: visionResult.category,
      };
    }
  }

  return null;
}

// ─────────────────────────────────────────────────────────
//  LEGACY SYNC CHECKER (fallback jika ANTHROPIC_API_KEY tidak ada)
// ─────────────────────────────────────────────────────────

function checkCryptoImage(message) {
  const attachments = message.attachments;
  if (!attachments || attachments.size === 0) return null;

  const hasImage = [...attachments.values()].some(
    a => a.contentType && a.contentType.startsWith('image/')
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
      detectionMethod: 'keyword',
    };
  }

  return null;
}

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

  const urls            = extractUrls(content);
  const nonOfficialUrls = urls.filter(url => !isOfficialDiscordUrl(url));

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

  const nonOfficialInvites = matches.filter(m => !isOfficialInviteUrl(m));
  if (nonOfficialInvites.length === 0) return null;

  return {
    type: 'Invite Server Tidak Resmi',
    reason: 'Mengirim link invite Discord yang tidak diizinkan',
    severity: 'high',
    isLink: true,
  };
}

function checkPromotion(message) {
  if (!message.content) return null;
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

function getPromoCount(userId, guildId) {
  const key = `${guildId}:${userId}`;
  return promoTracker.get(key) || 0;
}

function incrementPromoCount(userId, guildId) {
  const key   = `${guildId}:${userId}`;
  const count = (promoTracker.get(key) || 0) + 1;
  promoTracker.set(key, count);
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

  const emojiCount =
    (content.match(/[\u{1F300}-\u{1FFFF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/gu) || []).length +
    (content.match(/<a?:\w+:\d+>/g) || []).length;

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
        reason: `${Math.round((upper.length / letters.length) * 100)}% huruf kapital`,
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

  const recent = (raidMsgTracker.get(guildId) || []).filter(m => now - m.time < 5000);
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
  checkCryptoImageVision,
  checkPromotion,
  getPhishingCount,
  incrementPhishingCount,
  getCryptoCount,
  incrementCryptoCount,
  getPromoCount,
  incrementPromoCount,
  SPAM_CONFIG,
};
