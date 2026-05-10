// ─────────────────────────────────────────────────────────
//  commands/owner.js — Command OWNER ONLY
// ─────────────────────────────────────────────────────────
const { EmbedBuilder } = require('discord.js');
const { resetViolations } = require('../database');
const { loadWhitelist, saveWhitelist } = require('../whitelist');

// -Briell whitelist add/remove/list [@]
async function cmdWhitelist(message, args) {
  const sub    = (args[0] || '').toLowerCase();
  const target = message.mentions.users.first();

  const whitelist = loadWhitelist();

  if (sub === 'list') {
    const embed = new EmbedBuilder()
      .setColor('#5865F2')
      .setTitle('📋 Daftar Whitelist Moderator')
      .setDescription(
        whitelist.length
          ? whitelist.map((id, i) => `**${i + 1}.** <@${id}> (\`${id}\`)`).join('\n')
          : '❌ Belum ada yang di-whitelist.'
      )
      .setFooter({ text: 'Briellprstt | Bot • Whitelist' })
      .setTimestamp();
    return message.reply({ embeds: [embed] });
  }

  if (!target) return message.reply('❌ Mention user yang mau di-whitelist!\nContoh: `-Briell whitelist add @user`');

  if (sub === 'add') {
    if (whitelist.includes(target.id))
      return message.reply(`ℹ️ **${target.tag}** sudah ada di whitelist!`);
    whitelist.push(target.id);
    saveWhitelist(whitelist);
    return message.reply(`✅ **${target.tag}** berhasil ditambahkan ke whitelist moderator!`);
  }

  if (sub === 'remove') {
    const idx = whitelist.indexOf(target.id);
    if (idx === -1)
      return message.reply(`ℹ️ **${target.tag}** tidak ada di whitelist.`);
    whitelist.splice(idx, 1);
    saveWhitelist(whitelist);
    return message.reply(`✅ **${target.tag}** berhasil dihapus dari whitelist.`);
  }

  return message.reply('❌ Sub-command tidak valid!\nGunakan: `add`, `remove`, atau `list`');
}

// -Briell reset [@]
async function cmdReset(message, args) {
  const target = message.mentions.users.first();
  if (!target) return message.reply('❌ Mention user yang mau di-reset pelanggarannya!');

  const ok = await resetViolations(target.id, message.guild.id);
  if (ok) {
    await message.reply(`✅ Semua riwayat pelanggaran **${target.tag}** di server ini telah direset.`);
  } else {
    await message.reply('❌ Gagal mereset data. Coba lagi!');
  }
}

// -Briell announce [pesan]
async function cmdAnnounce(message, args) {
  if (!args.length)
    return message.reply('❌ Tulis isi pengumuman!\nContoh: `-Briell announce Server akan maintenance jam 8 malam!`');

  const text = args.join(' ');
  await message.delete().catch(() => {});

  const embed = new EmbedBuilder()
    .setColor('#FFD700')
    .setTitle('📢 Pengumuman')
    .setDescription(text)
    .setThumbnail(message.guild.iconURL())
    .setFooter({ text: `Briellprstt | Bot • ${message.guild.name}` })
    .setTimestamp();

  await message.channel.send({ content: '@everyone', embeds: [embed] });
}

module.exports = { cmdWhitelist, cmdReset, cmdAnnounce };
