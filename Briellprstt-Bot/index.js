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

// ── Auto-mod engine
const { checkSpam, checkPhishing, checkRaidPattern } = require('./src/detector');
const { logViolation, getViolationCount }            = require('./src/database');

// ── Commands
const { cmdProfile, cmdAvatar, cmdUserInfo, cmdServerInfo, cmdPing, cmdSay, cmdHelp } = require('./src/commands/public');
const { cmdKick, cmdBan, cmdUnban, cmdMute, cmdUnmute, cmdWarn, cmdWarnings, cmdClear, cmdSlowmode, cmdLock, cmdUnlock } = require('./src/commands/moderation');
const { cmdWhitelist, cmdReset, cmdAnnounce } = require('./src/commands/owner');

// ── Whitelist
const { isWhitelisted } = require('./src/whitelist');

// ── Config
const PREFIX   = '-briell';
const OWNER_ID = process.env.OWNER_ID || '';

// ═══════════════════════════════════════════════════════════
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
  console.log(`✅ Briellprstt | Bot aktif sebagai ${client.user.tag}`);
  console.log(`📡 Memantau ${client.guilds.cache.size} server(s)`);
  console.log(`👑 Owner ID: ${OWNER_ID || '(belum diset di .env)'}`);
  client.user.setPresence({
    activities: [{ name: '🛡️ -Briell help | Melindungi Server', type: 3 }],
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

  // Auto-Mod
  const member = message.member;
  if (member?.permissions?.has(PermissionFlagsBits.Administrator)) return;

  const violation = checkSpam(message) || checkPhishing(content) || checkRaidPattern(message);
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

  // PUBLIC
  if (cmd === 'profile')    return cmdProfile(message, args);
  if (cmd === 'avatar')     return cmdAvatar(message, args);
  if (cmd === 'userinfo')   return cmdUserInfo(message, args);
  if (cmd === 'serverinfo') return cmdServerInfo(message);
  if (cmd === 'ping')       return cmdPing(message);
  if (cmd === 'say')        return cmdSay(message, args);
  if (cmd === 'help')       return cmdHelp(message, args, isOwner, canMod);

  // MODERASI
  const modCmds = ['kick','ban','unban','mute','unmute','warn','warnings','clear','slowmode','lock','unlock'];
  if (modCmds.includes(cmd)) {
    if (!canMod) {
      return message.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xFF0000)
            .setDescription('❌ Kamu tidak punya akses command moderasi!\nHanya **whitelist** dan **owner** yang bisa menggunakan ini.'),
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

  // OWNER ONLY
  const ownerCmds = ['whitelist','reset','announce'];
  if (ownerCmds.includes(cmd)) {
    if (!isOwner) {
      return message.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xFF0000)
            .setDescription('❌ Command ini **khusus owner bot** saja!'),
        ],
      });
    }
    if (cmd === 'whitelist') return cmdWhitelist(message, args);
    if (cmd === 'reset')     return cmdReset(message, args);
    if (cmd === 'announce')  return cmdAnnounce(message, args);
  }

  // TIDAK DIKENAL
  if (cmd !== '') {
    await message.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0xFF6B6B)
          .setDescription('😅 **saya gak ngerti wiwok detok**\nKetik `-Briell help` untuk lihat daftar command!')
          .setFooter({ text: 'Briellprstt | Bot' }),
      ],
    });
  }
}

// ═══════════════════════════════════════════════════════════
//  AUTO-MOD HANDLER
// ═══════════════════════════════════════════════════════════
async function handleViolation(message, member, violation) {
  const { type, reason, severity } = violation;
  const userId  = member.user.id;
  const guildId = message.guild.id;

  await logViolation(userId, guildId, type, reason);
  const count = await getViolationCount(userId, guildId);

  try { await message.delete(); } catch {}

  try {
    await member.user.send({
      embeds: [
        new EmbedBuilder()
          .setColor(severity === 'critical' ? 0xFF0000 : 0xFF8C00)
          .setTitle('⚠️ Peringatan dari Briellprstt | Bot')
          .setDescription(`Kamu melanggar aturan di **${message.guild.name}**`)
          .addFields(
            { name: '📋 Jenis',  value: type,        inline: true },
            { name: '📊 Total',  value: `${count}x`, inline: true },
            { name: '📝 Alasan', value: reason },
          )
          .setTimestamp()
          .setFooter({ text: 'Briellprstt | Bot • Auto Moderation' }),
      ],
    });
  } catch {}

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
      action = '🔨 **BANNED** (permanen)'; color = 0xFF0000;
    } else if (count >= 3) {
      await member.kick(`[AutoMod] ${reason}`);
      action = '👢 **KICKED**'; color = 0xFF4500;
    } else if (count >= 2) {
      await member.timeout(3_600_000, `[AutoMod] ${reason}`);
      action = '⏳ **TIMEOUT** 1 jam'; color = 0xFF8C00;
    } else {
      action = '⚠️ **PERINGATAN** (pesan dihapus)'; color = 0xFFFF00;
    }
  } catch (e) {
    console.error('AutoMod action error:', e.message);
  }

  if (logCh) {
    await logCh.send({
      embeds: [
        new EmbedBuilder()
          .setColor(color)
          .setTitle('🛡️ Briellprstt | Bot — Laporan Auto-Mod')
          .setThumbnail(message.author.displayAvatarURL())
          .addFields(
            { name: '👤 User',        value: `<@${message.author.id}> (${message.author.tag})`, inline: true },
            { name: '🎯 Aksi',        value: action,                                             inline: true },
            { name: '📋 Pelanggaran', value: type,                                               inline: false },
            { name: '📝 Alasan',      value: reason,                                             inline: false },
            { name: '💬 Channel',     value: `<#${message.channel.id}>`,                         inline: true },
            { name: '📊 Total',       value: `${count}x`,                                        inline: true },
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
  const now = Date.now();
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
            .setTitle('🚨 PERINGATAN RAID TERDETEKSI!')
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
          .setTitle('🛡️ Briellprstt | Bot — Status')
          .addFields(
            { name: '🟢 Status',  value: 'Online & Aktif',            inline: true },
            { name: '📡 Server',  value: `${client.guilds.cache.size}`, inline: true },
            { name: '⚡ Ping',   value: `${client.ws.ping}ms`,         inline: true },
            { name: '🔍 Prefix', value: '`-Briell`',                   inline: true },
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
    console.log('✅ Slash commands terdaftar!');
  } catch (e) {
    console.error('Slash command error:', e.message);
  }
}

registerSlashCommands();
client.login(process.env.DISCORD_TOKEN);
