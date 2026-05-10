// ─────────────────────────────────────────────────────────
//  commands/moderation.js — Command MODERASI (Whitelist + Owner)
// ─────────────────────────────────────────────────────────
const { EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { addWarning, getViolationCount, resetViolations, getHistory } = require('../database');

// ── Helper: parse durasi (10m, 1h, 2d) → ms ──────────────
function parseDuration(str) {
  if (!str) return null;
  const match = str.match(/^(\d+)(s|m|h|d)$/i);
  if (!match) return null;
  const val  = parseInt(match[1]);
  const unit = match[2].toLowerCase();
  const map  = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  return val * map[unit];
}

function durationLabel(ms) {
  if (ms >= 86_400_000) return `${ms / 86_400_000} hari`;
  if (ms >= 3_600_000)  return `${ms / 3_600_000} jam`;
  if (ms >= 60_000)     return `${ms / 60_000} menit`;
  return `${ms / 1000} detik`;
}

// ── Helper: ambil target member ───────────────────────────
async function getMember(message, args) {
  const mention = message.mentions.members.first();
  if (mention) return mention;
  if (args[0] && /^\d{17,20}$/.test(args[0])) {
    return message.guild.members.fetch(args[0]).catch(() => null);
  }
  return null;
}

// ── Helper: log ke mod-log channel ───────────────────────
async function modLog(guild, embed) {
  const ch = guild.channels.cache.find(
    c => c.name === 'mod-log' || c.name === 'modlog' || c.name === 'logs'
  );
  if (ch) await ch.send({ embeds: [embed] }).catch(() => {});
}

// ══════════════════════════════════════════════════════════
//  MODERATION COMMANDS
// ══════════════════════════════════════════════════════════

// -Briell kick [@] [alasan]
async function cmdKick(message, args) {
  const member = await getMember(message, args);
  if (!member) return message.reply('❌ Sebutkan siapa yang mau di-kick! Mention atau tulis ID-nya.');
  if (!member.kickable) return message.reply('❌ Aku tidak bisa kick member ini (role terlalu tinggi atau owner).');

  const reason = args.filter(a => !a.match(/^<@|^\d{17,20}$/)).join(' ') || 'Tidak ada alasan';

  await member.kick(`[Briellprstt|Bot] ${reason} — oleh ${message.author.tag}`);

  const embed = new EmbedBuilder()
    .setColor(0xFF4500)
    .setTitle('👢 Member Di-Kick')
    .setThumbnail(member.user.displayAvatarURL())
    .addFields(
      { name: '👤 User',     value: `${member.user.tag} (${member.id})`, inline: true },
      { name: '🛡️ Mod',     value: message.author.tag,                  inline: true },
      { name: '📝 Alasan',  value: reason,                               inline: false },
    )
    .setTimestamp()
    .setFooter({ text: 'Briellprstt | Bot • Kick' });

  await message.reply({ embeds: [embed] });
  await modLog(message.guild, embed);

  // DM ke user yang di-kick
  await member.user.send({
    embeds: [
      new EmbedBuilder()
        .setColor(0xFF4500)
        .setTitle(`👢 Kamu Di-Kick dari ${message.guild.name}`)
        .addFields({ name: '📝 Alasan', value: reason })
        .setTimestamp(),
    ],
  }).catch(() => {});
}

// -Briell ban [@] [alasan]
async function cmdBan(message, args) {
  const member = await getMember(message, args);
  if (!member) return message.reply('❌ Sebutkan siapa yang mau di-ban!');
  if (!member.bannable) return message.reply('❌ Aku tidak bisa ban member ini.');

  const reason = args.filter(a => !a.match(/^<@|^\d{17,20}$/)).join(' ') || 'Tidak ada alasan';

  await member.ban({ reason: `[Briellprstt|Bot] ${reason}`, deleteMessageSeconds: 86400 });

  const embed = new EmbedBuilder()
    .setColor(0xFF0000)
    .setTitle('🔨 Member Di-Ban')
    .setThumbnail(member.user.displayAvatarURL())
    .addFields(
      { name: '👤 User',    value: `${member.user.tag} (${member.id})`, inline: true },
      { name: '🛡️ Mod',    value: message.author.tag,                  inline: true },
      { name: '📝 Alasan', value: reason,                               inline: false },
    )
    .setTimestamp()
    .setFooter({ text: 'Briellprstt | Bot • Ban' });

  await message.reply({ embeds: [embed] });
  await modLog(message.guild, embed);

  await member.user.send({
    embeds: [
      new EmbedBuilder()
        .setColor(0xFF0000)
        .setTitle(`🔨 Kamu Di-Ban dari ${message.guild.name}`)
        .addFields({ name: '📝 Alasan', value: reason })
        .setTimestamp(),
    ],
  }).catch(() => {});
}

// -Briell unban [ID]
async function cmdUnban(message, args) {
  const userId = args[0];
  if (!userId || !/^\d{17,20}$/.test(userId))
    return message.reply('❌ Masukkan User ID yang valid!\nContoh: `-Briell unban 123456789012345678`');

  try {
    const ban = await message.guild.bans.fetch(userId);
    await message.guild.members.unban(userId, `[Briellprstt|Bot] Unban oleh ${message.author.tag}`);

    const embed = new EmbedBuilder()
      .setColor(0x00FF88)
      .setTitle('✅ User Di-Unban')
      .addFields(
        { name: '👤 User',   value: `${ban.user.tag} (${userId})`, inline: true },
        { name: '🛡️ Mod',   value: message.author.tag,            inline: true },
      )
      .setTimestamp()
      .setFooter({ text: 'Briellprstt | Bot • Unban' });

    await message.reply({ embeds: [embed] });
    await modLog(message.guild, embed);
  } catch {
    await message.reply('❌ User tidak ditemukan di daftar ban.');
  }
}

// -Briell mute [@] [durasi: 10m/1h/1d]
async function cmdMute(message, args) {
  const member = await getMember(message, args);
  if (!member) return message.reply('❌ Sebutkan siapa yang mau di-mute!');
  if (!member.moderatable) return message.reply('❌ Aku tidak bisa mute member ini.');

  const durationStr = args.find(a => /^\d+(s|m|h|d)$/i.test(a)) || '10m';
  const ms = parseDuration(durationStr);
  if (!ms || ms > 2_419_200_000) return message.reply('❌ Durasi tidak valid! Contoh: `10m`, `1h`, `1d` (max 28 hari)');

  const reason = args.filter(a => !a.match(/^<@|^\d{17,20}$/) && !/^\d+(s|m|h|d)$/i.test(a)).join(' ') || 'Tidak ada alasan';

  await member.timeout(ms, `[Briellprstt|Bot] ${reason}`);

  const embed = new EmbedBuilder()
    .setColor(0xFF8C00)
    .setTitle('⏳ Member Di-Mute (Timeout)')
    .setThumbnail(member.user.displayAvatarURL())
    .addFields(
      { name: '👤 User',      value: `${member.user.tag}`, inline: true },
      { name: '⏱️ Durasi',   value: durationLabel(ms),    inline: true },
      { name: '🛡️ Mod',      value: message.author.tag,   inline: true },
      { name: '📝 Alasan',   value: reason,                inline: false },
    )
    .setTimestamp()
    .setFooter({ text: 'Briellprstt | Bot • Mute' });

  await message.reply({ embeds: [embed] });
  await modLog(message.guild, embed);
}

// -Briell unmute [@]
async function cmdUnmute(message, args) {
  const member = await getMember(message, args);
  if (!member) return message.reply('❌ Sebutkan siapa yang mau di-unmute!');
  if (!member.isCommunicationDisabled()) return message.reply('ℹ️ Member ini tidak sedang di-mute.');

  await member.timeout(null, `[Briellprstt|Bot] Unmute oleh ${message.author.tag}`);

  const embed = new EmbedBuilder()
    .setColor(0x00FF88)
    .setTitle('🔊 Member Di-Unmute')
    .addFields(
      { name: '👤 User', value: member.user.tag, inline: true },
      { name: '🛡️ Mod',  value: message.author.tag, inline: true },
    )
    .setTimestamp()
    .setFooter({ text: 'Briellprstt | Bot • Unmute' });

  await message.reply({ embeds: [embed] });
  await modLog(message.guild, embed);
}

// -Briell warn [@] [alasan]
async function cmdWarn(message, args) {
  const member = await getMember(message, args);
  if (!member) return message.reply('❌ Sebutkan siapa yang mau diwarnin!');

  const reason = args.filter(a => !a.match(/^<@|^\d{17,20}$/)).join(' ') || 'Tidak ada alasan';
  await addWarning(member.id, message.guild.id, message.author.id, reason);
  const count = await getViolationCount(member.id, message.guild.id);

  const embed = new EmbedBuilder()
    .setColor(0xFFFF00)
    .setTitle('⚠️ Peringatan Diberikan')
    .addFields(
      { name: '👤 User',           value: member.user.tag, inline: true },
      { name: '📊 Total Warn',     value: `${count}x`,     inline: true },
      { name: '🛡️ Mod',           value: message.author.tag, inline: true },
      { name: '📝 Alasan',         value: reason,          inline: false },
    )
    .setTimestamp()
    .setFooter({ text: 'Briellprstt | Bot • Warn' });

  await message.reply({ embeds: [embed] });
  await modLog(message.guild, embed);

  await member.user.send({
    embeds: [
      new EmbedBuilder()
        .setColor(0xFFFF00)
        .setTitle(`⚠️ Kamu Mendapat Peringatan di ${message.guild.name}`)
        .addFields(
          { name: '📝 Alasan', value: reason },
          { name: '📊 Total', value: `${count}x peringatan` },
        )
        .setTimestamp(),
    ],
  }).catch(() => {});
}

// -Briell warnings [@]
async function cmdWarnings(message, args) {
  const target = message.mentions.users.first() || message.author;
  const history = await getHistory(target.id, message.guild.id);
  const count   = await getViolationCount(target.id, message.guild.id);

  const embed = new EmbedBuilder()
    .setColor(0xFF8C00)
    .setTitle(`📋 Riwayat Pelanggaran — ${target.username}`)
    .setThumbnail(target.displayAvatarURL())
    .setDescription(
      history.length
        ? history.map((h, i) => `**${i + 1}.** \`${h.type}\` — ${h.reason}\n┗ ${h.date}`).join('\n\n')
        : '✅ Tidak ada pelanggaran.'
    )
    .addFields({ name: '📊 Total (30 hari)', value: `${count}x`, inline: true })
    .setFooter({ text: 'Briellprstt | Bot • Violations' })
    .setTimestamp();

  await message.reply({ embeds: [embed] });
}

// -Briell clear [jumlah]
async function cmdClear(message, args) {
  const amount = parseInt(args[0]);
  if (isNaN(amount) || amount < 1 || amount > 100)
    return message.reply('❌ Masukkan angka antara 1–100!\nContoh: `-Briell clear 10`');

  await message.delete().catch(() => {});
  const deleted = await message.channel.bulkDelete(amount, true).catch(() => null);

  const reply = await message.channel.send(
    `🗑️ **${deleted?.size || 0}** pesan berhasil dihapus oleh ${message.author}.`
  );
  setTimeout(() => reply.delete().catch(() => {}), 4000);
}

// -Briell slowmode [detik]
async function cmdSlowmode(message, args) {
  const seconds = parseInt(args[0]);
  if (isNaN(seconds) || seconds < 0 || seconds > 21600)
    return message.reply('❌ Masukkan detik antara 0–21600!\nContoh: `-Briell slowmode 5` | `-Briell slowmode 0` untuk off');

  await message.channel.setRateLimitPerUser(seconds, `[Briellprstt|Bot] oleh ${message.author.tag}`);
  await message.reply(
    seconds === 0
      ? '✅ Slowmode **dinonaktifkan**.'
      : `✅ Slowmode diset ke **${seconds} detik**.`
  );
}

// -Briell lock
async function cmdLock(message) {
  await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, {
    SendMessages: false,
  });
  await message.reply('🔒 Channel ini **dikunci**. Hanya moderator yang bisa mengirim pesan.');
}

// -Briell unlock
async function cmdUnlock(message) {
  await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, {
    SendMessages: null,
  });
  await message.reply('🔓 Channel ini **dibuka** kembali.');
}

module.exports = {
  cmdKick, cmdBan, cmdUnban,
  cmdMute, cmdUnmute,
  cmdWarn, cmdWarnings,
  cmdClear, cmdSlowmode,
  cmdLock, cmdUnlock,
};
