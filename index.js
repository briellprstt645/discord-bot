require('dotenv').config();

const {
  Client, GatewayIntentBits, Partials,
  EmbedBuilder, PermissionFlagsBits,
  REST, Routes,
} = require('discord.js');
const { config, validateConfig } = require('./config');

const {
  checkSpam, checkPhishing, checkRaidPattern, checkInviteLink,
  checkCryptoImage, checkCryptoImageVision, checkPromotion,
  getPhishingCount, incrementPhishingCount,
  getCryptoCount,   incrementCryptoCount,
  getPromoCount,    incrementPromoCount,
} = require('./src/detector');
const { logViolation, getViolationCount } = require('./src/database');
const { sendViolationReport }             = require('./src/reporter');

const { cmdProfile, cmdAvatar, cmdUserInfo, cmdServerInfo, cmdPing, cmdSay, cmdHelp } = require('./src/commands/public');
const { cmdKick, cmdBan, cmdUnban, cmdMute, cmdUnmute, cmdWarn, cmdWarnings, cmdClear, cmdSlowmode, cmdLock, cmdUnlock } = require('./src/commands/moderation');
const { cmdWhitelist, cmdReset, cmdAnnounce } = require('./src/commands/owner');
const { isWhitelisted } = require('./src/whitelist');
const { chatSessions, commands, handleSlashCommand } = require('./src/commands/slash');
const { replyToMessage } = require('./src/ai-chat');

const PREFIX = config.prefix.toLowerCase();
const LEGACY_PREFIX = '-briell';
const OWNER_ID = config.ownerId;

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.DirectMessages,
  ],
  partials: [Partials.Message, Partials.Channel, Partials.GuildMember],
});

client.once('ready', () => {
  console.log(`[${config.name}] Online sebagai ${client.user.tag} di ${client.guilds.cache.size} server.`);
  client.user.setPresence({
    activities: [{ name: '/discord-bot status', type: 3 }],
    status: 'online',
  });
});

function getModLogChannel(guild) {
  if (config.server.logChannelId) {
    const channel = guild.channels.cache.get(config.server.logChannelId);
    if (channel?.isTextBased() && typeof channel.send === 'function') return channel;
    console.warn(`[${config.name}] LOG_CHANNEL_ID bukan channel teks di server ${guild.id}.`);
    return null;
  }

  return guild.channels.cache.find(
    channel => ['mod-log', 'modlog', 'logs'].includes(channel.name)
  ) || null;
}

client.on('messageCreate', async (message) => {
  if (message.author.bot) return;
  if (!message.guild) return;
  if (config.server.guildId && message.guild.id !== config.server.guildId) return;

  const content = message.content;
  const lower   = content.toLowerCase().trim();
  const matchedPrefix = [PREFIX, LEGACY_PREFIX]
    .find(prefix => lower === prefix || lower.startsWith(`${prefix} `));

  if (matchedPrefix) {
    await handleCommand(message, content, matchedPrefix);
    return;
  }

  const member = message.member;
  const protectedMember = !member
    || member.permissions.has(PermissionFlagsBits.Administrator)
    || message.author.id === OWNER_ID;

  if (!protectedMember) {
    const visionViolation = await checkCryptoImageVision(message);
    if (visionViolation) {
      await handleCryptoViolation(message, member, visionViolation);
      return;
    }

    if (!process.env.ANTHROPIC_API_KEY) {
      const cryptoViolation = checkCryptoImage(message);
      if (cryptoViolation) {
        await handleCryptoViolation(message, member, cryptoViolation);
        return;
      }
    }

    const phishingViolation = checkPhishing(content) || checkInviteLink(content);
    if (phishingViolation) {
      await handlePhishingViolation(message, member, phishingViolation);
      return;
    }

    const promoViolation = checkPromotion(message);
    if (promoViolation) {
      await handlePromoViolation(message, member, promoViolation);
      return;
    }

    const violation = checkSpam(message) || checkRaidPattern(message);
    if (violation) {
      await handleViolation(message, member, violation);
      return;
    }
  }

  if (config.server.aiChannelId && message.channel.id !== config.server.aiChannelId) return;
  try {
    await replyToMessage(message, chatSessions, config);
  } catch (error) {
    console.error(`[${config.name}] Chat AI gagal:`, error.message);
    await message.reply({
      content: 'Chat AI sedang tidak dapat menjawab. Coba lagi beberapa saat.',
      allowedMentions: { parse: [], repliedUser: false },
    });
  }
});

async function handleCommand(message, raw, prefix) {
  const body  = raw.slice(prefix.length).trim();
  const parts = body.split(/\s+/);
  const cmd   = (parts[0] || '').toLowerCase();
  const args  = parts.slice(1);

  const isOwner     = message.author.id === OWNER_ID;
  const isWhitelist = isWhitelisted(message.author.id);
  const canMod      = isOwner || isWhitelist;

  if (cmd === 'profile')    return cmdProfile(message, args);
  if (cmd === 'avatar')     return cmdAvatar(message, args);
  if (cmd === 'userinfo')   return cmdUserInfo(message, args);
  if (cmd === 'serverinfo') return cmdServerInfo(message);
  if (cmd === 'ping')       return cmdPing(message);
  if (cmd === 'say')        return cmdSay(message, args);
  if (cmd === 'help')       return cmdHelp(message, args, isOwner, canMod, prefix);

  const modCmds = ['kick','ban','unban','mute','unmute','warn','warnings','clear','slowmode','lock','unlock'];
  if (modCmds.includes(cmd)) {
    if (!canMod) {
      return message.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xFF0000)
            .setDescription('Kamu tidak punya akses command moderasi!\nHanya **whitelist** dan **owner** yang bisa menggunakan ini.'),
        ],
      });
    }
    if (cmd === 'kick')     return cmdKick(message, args);
    if (cmd === 'ban')      return cmdBan(message, args);
    if (cmd === 'unban')    return cmdUnban(message, args);
    if (cmd === 'mute')     return cmdMute(message, args);
    if (cmd === 'unmute')   return cmdUnmute(message, args);
    if (cmd === 'warn')     return cmdWarn(message, args);
    if (cmd === 'warnings') return cmdWarnings(message, args);
    if (cmd === 'clear')    return cmdClear(message, args);
    if (cmd === 'slowmode') return cmdSlowmode(message, args);
    if (cmd === 'lock')     return cmdLock(message);
    if (cmd === 'unlock')   return cmdUnlock(message);
  }

  const ownerCmds = ['whitelist','reset','announce'];
  if (ownerCmds.includes(cmd)) {
    if (!isOwner) {
      return message.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xFF0000)
            .setDescription('Command ini **khusus owner bot** saja!'),
        ],
      });
    }
    if (cmd === 'whitelist') return cmdWhitelist(message, args);
    if (cmd === 'reset')     return cmdReset(message, args);
    if (cmd === 'announce')  return cmdAnnounce(message, args);
  }

  if (cmd !== '') {
    await message.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0xFF6B6B)
          .setDescription(`Perintah tidak dikenali.\nKetik \`${prefix} help\` untuk melihat daftar perintah.`)
          .setFooter({ text: 'Discord-bot' }),
      ],
    });
  }
}

// ═══════════════════════════════════════════════════════════
//  HANDLER PHISHING & INVITE TIDAK RESMI
//  Pelanggaran ke-1 : hapus pesan + notif channel + DM peringatan
//  Pelanggaran ke-2+: langsung BAN
// ═══════════════════════════════════════════════════════════
async function handlePhishingViolation(message, member, violation) {
  const { type, reason } = violation;
  const userId  = member.user.id;
  const guildId = message.guild.id;

  try { await message.delete(); } catch {}

  await logViolation(userId, guildId, type, reason);
  const count      = await getViolationCount(userId, guildId);
  const phishCount = incrementPhishingCount(userId, guildId);

  const logCh = getModLogChannel(message.guild);

  let action = '';
  let color  = 0xFF8C00;

  try {
    if (phishCount >= 2) {
      await member.ban({ reason: `[AutoMod] ${reason}`, deleteMessageSeconds: 86400 });
      action = 'BANNED (spam phishing/invite berulang)';
      color  = 0xFF0000;

      try {
        await member.user.send({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF0000)
              .setTitle('Kamu telah di-ban dari server')
              .setDescription(`Kamu di-ban dari **${message.guild.name}** karena mengirim link phishing atau invite tidak resmi secara berulang.`)
              .addFields({ name: 'Alasan', value: reason })
              .setTimestamp()
              .setFooter({ text: 'Discord-bot — Auto Moderation' }),
          ],
        });
      } catch {}

    } else {
      action = 'Peringatan (pesan dihapus)';
      color  = 0xFF8C00;

      try {
        await message.channel.send({
          content: `<@${userId}>`,
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF8C00)
              .setTitle('Link Tidak Resmi')
              .setDescription('Link yang kamu kirim dihapus karena terdeteksi sebagai link phishing atau invite tidak resmi.\nHarap berhati-hati, pelanggaran berikutnya akan dikenai **ban**.')
              .addFields(
                { name: 'User',   value: `${message.author.tag} (${userId})`, inline: true },
                { name: 'Alasan', value: reason,                               inline: false },
              )
              .setTimestamp()
              .setFooter({ text: 'Discord-bot — Auto Moderation' }),
          ],
        });
      } catch {}

      try {
        await member.user.send({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF8C00)
              .setTitle('Peringatan — Link Phishing / Invite Tidak Resmi')
              .setDescription(`Pesan kamu di **${message.guild.name}** dihapus karena terdeteksi sebagai **${type}**.`)
              .addFields(
                { name: 'Alasan',     value: reason },
                { name: 'Peringatan', value: 'Jika kamu mengulangi ini, kamu akan langsung **di-ban** dari server.' },
              )
              .setTimestamp()
              .setFooter({ text: 'Discord-bot — Auto Moderation' }),
          ],
        });
      } catch {}
    }
  } catch (e) {
    console.error('[AUTOMOD] Phishing action error:', e.message);
  }

  await sendViolationReport({
    user: message.author,
    guild: message.guild,
    channel: message.channel,
    violation,
    count,
    actionTaken: action,
  });

  if (logCh) {
    await logCh.send({
      embeds: [
        new EmbedBuilder()
          .setColor(color)
          .setTitle('Discord-bot — Laporan Phishing / Invite')
          .setThumbnail(message.author.displayAvatarURL())
          .addFields(
            { name: 'User',        value: `<@${userId}> (${message.author.tag})`, inline: true },
            { name: 'Aksi',        value: action,                                  inline: true },
            { name: 'Pelanggaran', value: type,                                    inline: false },
            { name: 'Alasan',      value: reason,                                  inline: false },
            { name: 'Channel',     value: `<#${message.channel.id}>`,              inline: true },
            { name: 'Phishing ke', value: `${phishCount}x`,                        inline: true },
          )
          .setTimestamp()
          .setFooter({ text: 'Discord-bot Auto-Mod' }),
      ],
    }).catch(() => {});
  }
}

// ═══════════════════════════════════════════════════════════
//  HANDLER GAMBAR PHISHING / CRYPTO / SCAM
//  Pelanggaran ke-1 : hapus gambar + notif channel + DM peringatan
//  Pelanggaran ke-2+: langsung KICK
//  Jika severity critical (vision confidence high): langsung BAN
// ═══════════════════════════════════════════════════════════
async function handleCryptoViolation(message, member, violation) {
  const { type, reason, severity, detectionMethod, visionCategory } = violation;
  const userId  = member.user.id;
  const guildId = message.guild.id;

  try { await message.delete(); } catch {}

  await logViolation(userId, guildId, type, reason);
  const count       = await getViolationCount(userId, guildId);
  const cryptoCount = incrementCryptoCount(userId, guildId);

  const logCh = getModLogChannel(message.guild);

  let action = '';
  let color  = 0xFF8C00;

  const isCritical = severity === 'critical';

  try {
    if (isCritical || cryptoCount >= 2) {
      const actionLabel = isCritical ? 'BANNED (gambar phishing berbahaya)' : 'KICKED (spam gambar crypto berulang)';

      if (isCritical) {
        await member.ban({ reason: `[AutoMod] ${reason}`, deleteMessageSeconds: 86400 });
        action = actionLabel;
        color  = 0xFF0000;
      } else {
        await member.kick(`[AutoMod] ${reason}`);
        action = actionLabel;
        color  = 0xFF4500;
      }

      try {
        await member.user.send({
          embeds: [
            new EmbedBuilder()
              .setColor(isCritical ? 0xFF0000 : 0xFF4500)
              .setTitle(`Kamu telah di-${isCritical ? 'ban' : 'kick'} dari server`)
              .setDescription(
                isCritical
                  ? `Kamu di-ban dari **${message.guild.name}** karena mengirim gambar phishing/scam yang berbahaya.`
                  : `Kamu di-kick dari **${message.guild.name}** karena berulang kali mengirim gambar scam/crypto.`
              )
              .addFields({ name: 'Alasan', value: reason })
              .setTimestamp()
              .setFooter({ text: 'Discord-bot — Auto Moderation' }),
          ],
        });
      } catch {}

    } else {
      action = 'Peringatan (gambar dihapus)';
      color  = 0xFF8C00;

      const detectionNote = detectionMethod === 'vision'
        ? '\nGambar dianalisis dan terdeteksi mengandung konten scam/phishing.'
        : '';

      try {
        await message.channel.send({
          content: `<@${userId}>`,
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF8C00)
              .setTitle('Gambar Mencurigakan Dilarang')
              .setDescription(
                `Gambar yang kamu kirim dihapus karena terdeteksi sebagai **${type}**.${detectionNote}\nPelanggaran berikutnya akan dikenai **kick** atau **ban**.`
              )
              .addFields(
                { name: 'User',   value: `${message.author.tag} (${userId})`, inline: true },
                { name: 'Alasan', value: reason,                               inline: false },
              )
              .setTimestamp()
              .setFooter({ text: 'Discord-bot — Auto Moderation' }),
          ],
        });
      } catch {}

      try {
        await member.user.send({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF8C00)
              .setTitle('Peringatan — Gambar Mencurigakan / Scam Dilarang')
              .setDescription(`Gambar yang kamu kirim di **${message.guild.name}** telah dihapus karena mengandung konten **${type}**.`)
              .addFields(
                { name: 'Alasan',     value: reason },
                { name: 'Peringatan', value: 'Jika kamu mengulangi ini, kamu akan **di-kick** atau **di-ban** dari server.' },
              )
              .setTimestamp()
              .setFooter({ text: 'Discord-bot — Auto Moderation' }),
          ],
        });
      } catch {}
    }
  } catch (e) {
    console.error('[AUTOMOD] Crypto/Vision action error:', e.message);
  }

  await sendViolationReport({
    user: message.author,
    guild: message.guild,
    channel: message.channel,
    violation,
    count,
    actionTaken: action,
  });

  if (logCh) {
    const fields = [
      { name: 'User',        value: `<@${userId}> (${message.author.tag})`, inline: true },
      { name: 'Aksi',        value: action,                                  inline: true },
      { name: 'Pelanggaran', value: type,                                    inline: false },
      { name: 'Alasan',      value: reason,                                  inline: false },
      { name: 'Channel',     value: `<#${message.channel.id}>`,              inline: true },
      { name: 'Deteksi ke',  value: `${cryptoCount}x`,                       inline: true },
      { name: 'Metode',      value: detectionMethod === 'vision' ? 'Vision AI' : 'Keyword', inline: true },
    ];

    if (visionCategory) {
      fields.push({ name: 'Kategori', value: visionCategory, inline: true });
    }

    await logCh.send({
      embeds: [
        new EmbedBuilder()
          .setColor(color)
          .setTitle('Discord-bot — Laporan Gambar Phishing/Scam')
          .setThumbnail(message.author.displayAvatarURL())
          .addFields(...fields)
          .setTimestamp()
          .setFooter({ text: 'Discord-bot Auto-Mod' }),
      ],
    }).catch(() => {});
  }
}

// ═══════════════════════════════════════════════════════════
//  HANDLER PROMOSI SERVER
//  Pelanggaran ke-1 : hapus pesan + notif channel + DM peringatan
//  Pelanggaran ke-2+: timeout 1 jam
//  Pelanggaran ke-3+: KICK
// ═══════════════════════════════════════════════════════════
async function handlePromoViolation(message, member, violation) {
  const { type, reason } = violation;
  const userId  = member.user.id;
  const guildId = message.guild.id;

  try { await message.delete(); } catch {}

  await logViolation(userId, guildId, type, reason);
  const count      = await getViolationCount(userId, guildId);
  const promoCount = incrementPromoCount(userId, guildId);

  const logCh = getModLogChannel(message.guild);

  let action = '';
  let color  = 0xFF8C00;

  try {
    if (promoCount >= 3) {
      await member.kick(`[AutoMod] ${reason}`);
      action = 'KICKED (spam promosi berulang)';
      color  = 0xFF4500;

      try {
        await member.user.send({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF4500)
              .setTitle('Kamu telah di-kick dari server')
              .setDescription(`Kamu di-kick dari **${message.guild.name}** karena berulang kali mengirim promosi server lain.`)
              .addFields({ name: 'Alasan', value: reason })
              .setTimestamp()
              .setFooter({ text: 'Discord-bot — Auto Moderation' }),
          ],
        });
      } catch {}

    } else if (promoCount >= 2) {
      await member.timeout(3_600_000, `[AutoMod] ${reason}`);
      action = 'TIMEOUT 1 jam (promosi berulang)';
      color  = 0xFF8C00;

      try {
        await member.user.send({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF8C00)
              .setTitle('Kamu mendapat timeout')
              .setDescription(`Kamu di-timeout 1 jam di **${message.guild.name}** karena kembali mengirim promosi server lain.`)
              .addFields(
                { name: 'Alasan',     value: reason },
                { name: 'Peringatan', value: 'Jika kamu mengulangi ini lagi, kamu akan **di-kick** dari server.' },
              )
              .setTimestamp()
              .setFooter({ text: 'Discord-bot — Auto Moderation' }),
          ],
        });
      } catch {}

    } else {
      action = 'Peringatan (pesan dihapus)';
      color  = 0xFFFF00;

      try {
        await message.channel.send({
          content: `<@${userId}>`,
          embeds: [
            new EmbedBuilder()
              .setColor(0xFFFF00)
              .setTitle('Promosi Server Tidak Diizinkan')
              .setDescription('Pesan kamu dihapus karena terdeteksi sebagai promosi server Discord lain.\nPromosi tidak diperbolehkan di server ini.')
              .setTimestamp()
              .setFooter({ text: 'Discord-bot — Auto Moderation' }),
          ],
        });
      } catch {}

      try {
        await member.user.send({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFFFF00)
              .setTitle('Peringatan — Promosi Server Tidak Diizinkan')
              .setDescription(`Pesan kamu di **${message.guild.name}** dihapus karena terdeteksi sebagai promosi server Discord lain.`)
              .addFields(
                { name: 'Alasan',     value: reason },
                { name: 'Peringatan', value: 'Ulangi sekali lagi dan kamu akan di-timeout. Ulangi lagi dan kamu akan di-kick.' },
              )
              .setTimestamp()
              .setFooter({ text: 'Discord-bot — Auto Moderation' }),
          ],
        });
      } catch {}
    }
  } catch (e) {
    console.error('[AUTOMOD] Promo action error:', e.message);
  }

  await sendViolationReport({
    user: message.author,
    guild: message.guild,
    channel: message.channel,
    violation,
    count,
    actionTaken: action,
  });

  if (logCh) {
    await logCh.send({
      embeds: [
        new EmbedBuilder()
          .setColor(color)
          .setTitle('Discord-bot — Laporan Promosi')
          .setThumbnail(message.author.displayAvatarURL())
          .addFields(
            { name: 'User',        value: `<@${userId}> (${message.author.tag})`, inline: true },
            { name: 'Aksi',        value: action,                                  inline: true },
            { name: 'Pelanggaran', value: type,                                    inline: false },
            { name: 'Alasan',      value: reason,                                  inline: false },
            { name: 'Channel',     value: `<#${message.channel.id}>`,              inline: true },
            { name: 'Promo ke',    value: `${promoCount}x`,                        inline: true },
          )
          .setTimestamp()
          .setFooter({ text: 'Discord-bot Auto-Mod' }),
      ],
    }).catch(() => {});
  }
}

// ═══════════════════════════════════════════════════════════
//  HANDLER UMUM (spam, caps, emoji, raid, dll)
// ═══════════════════════════════════════════════════════════
async function handleViolation(message, member, violation) {
  const { type, reason, severity } = violation;
  const userId  = member.user.id;
  const guildId = message.guild.id;

  await logViolation(userId, guildId, type, reason);
  const count = await getViolationCount(userId, guildId);

  try { await message.delete(); } catch {}

  const actionTaken = severity === 'critical' || count >= 5
    ? 'BAN'
    : count >= 3 ? 'KICK'
    : count >= 2 ? 'TIMEOUT 1 jam'
    : 'Peringatan + pesan dihapus';

  try {
    await member.user.send({
      embeds: [
        new EmbedBuilder()
          .setColor(severity === 'critical' ? 0xFF0000 : 0xFF8C00)
          .setTitle('Peringatan dari Discord-bot')
          .setDescription(`Kamu melanggar aturan di **${message.guild.name}**`)
          .addFields(
            { name: 'Jenis',  value: type,        inline: true },
            { name: 'Total',  value: `${count}x`, inline: true },
            { name: 'Alasan', value: reason },
          )
          .setTimestamp()
          .setFooter({ text: 'Discord-bot — Auto Moderation' }),
      ],
    });
  } catch {}

  await sendViolationReport({
    user: message.author,
    guild: message.guild,
    channel: message.channel,
    violation,
    count,
    actionTaken,
  });

  await executeAction(message, member, count, severity, type, reason);
}

async function executeAction(message, member, count, severity, type, reason) {
  const guild = message.guild;
  const logCh = getModLogChannel(guild);

  let action = '';
  let color  = 0xFFFF00;

  try {
    if (severity === 'critical' || count >= 5) {
      await member.ban({ reason: `[AutoMod] ${reason}`, deleteMessageSeconds: 86400 });
      action = 'BANNED (permanen)'; color = 0xFF0000;
    } else if (count >= 3) {
      await member.kick(`[AutoMod] ${reason}`);
      action = 'KICKED'; color = 0xFF4500;
    } else if (count >= 2) {
      await member.timeout(3_600_000, `[AutoMod] ${reason}`);
      action = 'TIMEOUT 1 jam'; color = 0xFF8C00;
    } else {
      action = 'Peringatan (pesan dihapus)'; color = 0xFFFF00;
    }
  } catch (e) {
    console.error('[AUTOMOD] Action error:', e.message);
  }

  if (logCh) {
    await logCh.send({
      embeds: [
        new EmbedBuilder()
          .setColor(color)
          .setTitle('Discord-bot — Laporan Auto-Mod')
          .setThumbnail(message.author.displayAvatarURL())
          .addFields(
            { name: 'User',        value: `<@${message.author.id}> (${message.author.tag})`, inline: true },
            { name: 'Aksi',        value: action,                                             inline: true },
            { name: 'Pelanggaran', value: type,                                               inline: false },
            { name: 'Alasan',      value: reason,                                             inline: false },
            { name: 'Channel',     value: `<#${message.channel.id}>`,                         inline: true },
            { name: 'Total',       value: `${count}x`,                                        inline: true },
          )
          .setTimestamp()
          .setFooter({ text: 'Discord-bot Auto-Mod' }),
      ],
    }).catch(() => {});
  }
}

// ═══════════════════════════════════════════════════════════
//  ANTI-RAID JOIN MONITOR
// ═══════════════════════════════════════════════════════════
const recentJoins = new Map();
client.on('guildMemberAdd', async (member) => {
  if (config.server.guildId && member.guild.id !== config.server.guildId) return;
  if (config.server.welcomeChannelId) {
    const welcomeChannel = member.guild.channels.cache.get(config.server.welcomeChannelId);
    if (welcomeChannel?.isTextBased() && typeof welcomeChannel.send === 'function') {
      const content = config.welcomeMessage
        .replaceAll('{user}', `<@${member.id}>`)
        .replaceAll('{username}', member.user.username)
        .replaceAll('{server}', member.guild.name);
      await welcomeChannel.send({
        content,
        allowedMentions: { users: [member.id] },
      });
    } else {
      console.warn(`[${config.name}] WELCOME_CHANNEL_ID bukan channel teks di server ${member.guild.id}.`);
    }
  }

  const guildId = member.guild.id;
  const now     = Date.now();
  if (!recentJoins.has(guildId)) recentJoins.set(guildId, []);
  const joins = recentJoins.get(guildId).filter(t => now - t < 10_000);
  joins.push(now);
  recentJoins.set(guildId, joins);

  if (joins.length >= 5) {
    const logCh = getModLogChannel(member.guild);
    if (logCh) {
      await logCh.send({
        content: '@here',
        embeds: [
          new EmbedBuilder()
            .setColor(0xFF0000)
            .setTitle('PERINGATAN RAID TERDETEKSI!')
            .setDescription(`${joins.length} member join dalam 10 detik terakhir!`)
            .setTimestamp(),
        ],
      }).catch(() => {});
    }
  }
});

client.on('guildMemberRemove', async (member) => {
  if (config.server.guildId && member.guild.id !== config.server.guildId) return;
  if (!config.server.leaveChannelId) return;

  const leaveChannel = member.guild.channels.cache.get(config.server.leaveChannelId);
  if (!leaveChannel?.isTextBased() || typeof leaveChannel.send !== 'function') {
    console.warn(`[${config.name}] LEAVE_CHANNEL_ID bukan channel teks di server ${member.guild.id}.`);
    return;
  }

  const content = config.leaveMessage
    .replaceAll('{user}', member.user.toString())
    .replaceAll('{username}', member.user.username)
    .replaceAll('{server}', member.guild.name);
  await leaveChannel.send({ content, allowedMentions: { parse: [] } });
});

client.on('interactionCreate', async (interaction) => {
  try {
    await handleSlashCommand(interaction, client, config);
  } catch (error) {
    console.error(`[${config.name}] Perintah slash gagal:`, error.message);
    const response = {
      content: 'Perintah gagal diproses. Periksa konfigurasi dan izin bot.',
      ephemeral: true,
    };
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(response);
    } else {
      await interaction.reply(response);
    }
  }
});

async function registerSlashCommands() {
  const rest = new REST({ version: '10' }).setToken(config.token);
  const route = config.server.guildId
    ? Routes.applicationGuildCommands(config.clientId, config.server.guildId)
    : Routes.applicationCommands(config.clientId);
  await rest.put(route, { body: commands });
  console.log(`[${config.name}] Slash command terdaftar.`);
}

async function start() {
  validateConfig();
  await registerSlashCommands();
  await client.login(config.token);
}

client.on('error', error => {
  console.error(`[${config.name}] Koneksi Discord error:`, error.message);
});

start().catch(error => {
  console.error(`[${config.name}] Gagal dijalankan:`, error.message);
  chatSessions.clear();
  process.exitCode = 1;
  process.exit();
});
