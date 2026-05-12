// ═══════════════════════════════════════════════════════════
//  Briellprstt | Bot — Main Entry Point
//  Prefix: -Briell (case-insensitive)
// ═══════════════════════════════════════════════════════════
require('dotenv').config();

const {
  Client, GatewayIntentBits, Partials,
  EmbedBuilder, PermissionFlagsBits,
  REST, Routes, SlashCommandBuilder,
} = require('discord.js');

const {
  checkSpam, checkPhishing, checkRaidPattern, checkInviteLink,
  checkCryptoImage, checkPromotion,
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

const PREFIX   = '-briell';
const OWNER_ID = process.env.OWNER_ID || '';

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
  console.log(`[BOT] Briellprstt | Bot aktif sebagai ${client.user.tag}`);
  console.log(`[BOT] Memantau ${client.guilds.cache.size} server(s)`);
  console.log(`[BOT] Owner ID: ${OWNER_ID || '(belum diset di .env)'}`);
  client.user.setPresence({
    activities: [{ name: '-Briell help | Melindungi Server', type: 3 }],
    status: 'online',
  });
});

// ═══════════════════════════════════════════════════════════
//  MESSAGE HANDLER
// ═══════════════════════════════════════════════════════════
client.on('messageCreate', async (message) => {
  if (message.author.bot) return;
  if (!message.guild)     return;

  const content = message.content;
  const lower   = content.toLowerCase().trim();

  if (lower.startsWith(PREFIX)) {
    await handleCommand(message, content, lower);
    return;
  }

  const member = message.member;
  if (member?.permissions?.has(PermissionFlagsBits.Administrator)) return;

  const cryptoViolation = checkCryptoImage(message);
  if (cryptoViolation) {
    await handleCryptoViolation(message, member, cryptoViolation);
    return;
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
  if (violation) await handleViolation(message, member, violation);
});

// ═══════════════════════════════════════════════════════════
//  COMMAND ROUTER
// ═══════════════════════════════════════════════════════════
async function handleCommand(message, raw, lower) {
  const body  = raw.slice(PREFIX.length).trim();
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
  if (cmd === 'help')       return cmdHelp(message, args, isOwner, canMod);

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
          .setDescription('**saya gak ngerti wiwok detok**\nKetik `-Briell help` untuk lihat daftar command!')
          .setFooter({ text: 'Briellprstt | Bot' }),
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

  const logCh = message.guild.channels.cache.find(
    c => c.name === 'mod-log' || c.name === 'modlog' || c.name === 'logs'
  );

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
              .setFooter({ text: 'Briellprstt | Bot — Auto Moderation' }),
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
              .setFooter({ text: 'Briellprstt | Bot — Auto Moderation' }),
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
              .setFooter({ text: 'Briellprstt | Bot — Auto Moderation' }),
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
          .setTitle('Briellprstt | Bot — Laporan Phishing / Invite')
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
          .setFooter({ text: 'Briellprstt | Bot Auto-Mod' }),
      ],
    }).catch(() => {});
  }
}

// ═══════════════════════════════════════════════════════════
//  HANDLER GAMBAR TRADING CRYPTO
//  Pelanggaran ke-1 : hapus gambar + notif channel + DM peringatan
//  Pelanggaran ke-2+: langsung KICK
// ═══════════════════════════════════════════════════════════
async function handleCryptoViolation(message, member, violation) {
  const { type, reason } = violation;
  const userId  = member.user.id;
  const guildId = message.guild.id;

  try { await message.delete(); } catch {}

  await logViolation(userId, guildId, type, reason);
  const count       = await getViolationCount(userId, guildId);
  const cryptoCount = incrementCryptoCount(userId, guildId);

  const logCh = message.guild.channels.cache.find(
    c => c.name === 'mod-log' || c.name === 'modlog' || c.name === 'logs'
  );

  let action = '';
  let color  = 0xFF8C00;

  try {
    if (cryptoCount >= 2) {
      await member.kick(`[AutoMod] ${reason}`);
      action = 'KICKED (spam gambar crypto berulang)';
      color  = 0xFF4500;

      try {
        await member.user.send({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF4500)
              .setTitle('Kamu telah di-kick dari server')
              .setDescription(`Kamu di-kick dari **${message.guild.name}** karena mengirim gambar trading crypto secara berulang.`)
              .addFields({ name: 'Alasan', value: reason })
              .setTimestamp()
              .setFooter({ text: 'Briellprstt | Bot — Auto Moderation' }),
          ],
        });
      } catch {}

    } else {
      action = 'Peringatan (gambar dihapus)';
      color  = 0xFF8C00;

      try {
        await message.channel.send({
          content: `<@${userId}>`,
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF8C00)
              .setTitle('Gambar Trading Crypto Dilarang')
              .setDescription('Gambar trading crypto dilarang di server ini. Gambar kamu telah dihapus.\nPelanggaran berikutnya akan dikenai **kick**.')
              .setTimestamp()
              .setFooter({ text: 'Briellprstt | Bot — Auto Moderation' }),
          ],
        });
      } catch {}

      try {
        await member.user.send({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF8C00)
              .setTitle('Peringatan — Gambar Trading Crypto Dilarang')
              .setDescription(`Gambar yang kamu kirim di **${message.guild.name}** telah dihapus karena mengandung konten trading atau crypto.`)
              .addFields(
                { name: 'Alasan',     value: reason },
                { name: 'Peringatan', value: 'Jika kamu mengulangi ini, kamu akan **di-kick** dari server.' },
              )
              .setTimestamp()
              .setFooter({ text: 'Briellprstt | Bot — Auto Moderation' }),
          ],
        });
      } catch {}
    }
  } catch (e) {
    console.error('[AUTOMOD] Crypto action error:', e.message);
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
          .setTitle('Briellprstt | Bot — Laporan Gambar Crypto')
          .setThumbnail(message.author.displayAvatarURL())
          .addFields(
            { name: 'User',        value: `<@${userId}> (${message.author.tag})`, inline: true },
            { name: 'Aksi',        value: action,                                  inline: true },
            { name: 'Pelanggaran', value: type,                                    inline: false },
            { name: 'Alasan',      value: reason,                                  inline: false },
            { name: 'Channel',     value: `<#${message.channel.id}>`,              inline: true },
            { name: 'Crypto ke',   value: `${cryptoCount}x`,                       inline: true },
          )
          .setTimestamp()
          .setFooter({ text: 'Briellprstt | Bot Auto-Mod' }),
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

  const logCh = message.guild.channels.cache.find(
    c => c.name === 'mod-log' || c.name === 'modlog' || c.name === 'logs'
  );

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
              .setFooter({ text: 'Briellprstt | Bot — Auto Moderation' }),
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
              .setFooter({ text: 'Briellprstt | Bot — Auto Moderation' }),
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
              .setFooter({ text: 'Briellprstt | Bot — Auto Moderation' }),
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
              .setFooter({ text: 'Briellprstt | Bot — Auto Moderation' }),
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
          .setTitle('Briellprstt | Bot — Laporan Promosi')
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
          .setFooter({ text: 'Briellprstt | Bot Auto-Mod' }),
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
          .setTitle('Peringatan dari Briellprstt | Bot')
          .setDescription(`Kamu melanggar aturan di **${message.guild.name}**`)
          .addFields(
            { name: 'Jenis',  value: type,        inline: true },
            { name: 'Total',  value: `${count}x`, inline: true },
            { name: 'Alasan', value: reason },
          )
          .setTimestamp()
          .setFooter({ text: 'Briellprstt | Bot — Auto Moderation' }),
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
  const logCh = guild.channels.cache.find(
    c => c.name === 'mod-log' || c.name === 'modlog' || c.name === 'logs'
  );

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
          .setTitle('Briellprstt | Bot — Laporan Auto-Mod')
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
          .setFooter({ text: 'Briellprstt | Bot Auto-Mod' }),
      ],
    }).catch(() => {});
  }
}

// ═══════════════════════════════════════════════════════════
//  ANTI-RAID JOIN MONITOR
// ═══════════════════════════════════════════════════════════
const recentJoins = new Map();
client.on('guildMemberAdd', async (member) => {
  const guildId = member.guild.id;
  const now     = Date.now();
  if (!recentJoins.has(guildId)) recentJoins.set(guildId, []);
  const joins = recentJoins.get(guildId).filter(t => now - t < 10_000);
  joins.push(now);
  recentJoins.set(guildId, joins);

  if (joins.length >= 5) {
    const logCh = member.guild.channels.cache.find(
      c => c.name === 'mod-log' || c.name === 'modlog' || c.name === 'logs'
    );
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

// ═══════════════════════════════════════════════════════════
//  SLASH COMMAND
// ═══════════════════════════════════════════════════════════
client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName === 'status') {
    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x00FF88)
          .setTitle('Briellprstt | Bot — Status')
          .addFields(
            { name: 'Status', value: 'Online & Aktif',             inline: true },
            { name: 'Server', value: `${client.guilds.cache.size}`, inline: true },
            { name: 'Ping',   value: `${client.ws.ping}ms`,         inline: true },
            { name: 'Prefix', value: '`-Briell`',                   inline: true },
          )
          .setTimestamp(),
      ],
      ephemeral: true,
    });
  }
});

async function registerSlashCommands() {
  const commands = [
    new SlashCommandBuilder().setName('status').setDescription('Lihat status Briellprstt | Bot'),
  ].map(c => c.toJSON());
  const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
  try {
    await rest.put(Routes.applicationCommands(process.env.CLIENT_ID), { body: commands });
    console.log('[BOT] Slash commands terdaftar!');
  } catch (e) {
    console.error('[BOT] Slash command error:', e.message);
  }
}

registerSlashCommands();
client.login(process.env.DISCORD_TOKEN);
