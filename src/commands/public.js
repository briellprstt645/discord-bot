// ─────────────────────────────────────────────────────────
//  commands/public.js — Command untuk SEMUA ORANG
//  Prefix: -discord
// ─────────────────────────────────────────────────────────
const { EmbedBuilder } = require('discord.js');

function getTarget(message, args) {
  if (message.mentions.users.first()) return message.mentions.users.first();
  if (message.reference) {
    const replied = message.channel.messages.cache.get(message.reference.messageId);
    if (replied) return replied.author;
  }
  if (args[0] && /^\d{17,20}$/.test(args[0])) {
    return message.client.users.cache.get(args[0]) || null;
  }
  return message.author;
}

// -discord profile [@user / reply]
async function cmdProfile(message, args) {
  const target = getTarget(message, args);
  if (!target) return message.reply('User tidak ditemukan!');

  await target.fetch();

  const member = message.guild.members.cache.get(target.id);
  const avatarUrl = target.displayAvatarURL({ size: 4096, extension: 'png' });
  const bannerUrl = target.bannerURL?.({ size: 4096, extension: 'png' });

  const embed = new EmbedBuilder()
    .setColor(member?.displayHexColor || '#5865F2')
    .setTitle(`Profil — ${target.username}`)
    .setThumbnail(avatarUrl)
    .addFields(
      { name: 'Username',      value: target.tag,                                                                         inline: true },
      { name: 'User ID',       value: target.id,                                                                          inline: true },
      { name: 'Bot?',          value: target.bot ? 'Ya' : 'Tidak',                                                        inline: true },
      { name: 'Akun Dibuat',   value: `<t:${Math.floor(target.createdTimestamp / 1000)}:D>`,                              inline: true },
      { name: 'Join Server',   value: member ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:D>` : 'N/A',             inline: true },
      { name: 'Role Tertinggi',value: member?.roles?.highest?.toString() || 'N/A',                                       inline: true },
    )
    .setImage(bannerUrl || null)
    .setFooter({ text: 'Discord-bot — Profile Viewer' })
    .setTimestamp();

  await message.reply({ embeds: [embed] });
  await message.channel.send({ content: `Avatar ${target.username}: ${avatarUrl}` });
}

// -discord avatar [@user / reply]
async function cmdAvatar(message, args) {
  const target = getTarget(message, args);
  if (!target) return message.reply('User tidak ditemukan!');

  const avatarUrl = target.displayAvatarURL({ size: 4096, extension: 'png' });
  const embed = new EmbedBuilder()
    .setColor('#5865F2')
    .setTitle(`Avatar — ${target.username}`)
    .setImage(avatarUrl)
    .setFooter({ text: 'Klik gambar untuk buka ukuran penuh' })
    .setTimestamp();

  await message.reply({ embeds: [embed] });
}

// -discord userinfo [@user / reply]
async function cmdUserInfo(message, args) {
  const target = getTarget(message, args);
  if (!target) return message.reply('User tidak ditemukan!');

  const member = message.guild.members.cache.get(target.id);
  const roles  = member?.roles.cache
    .filter(r => r.id !== message.guild.id)
    .sort((a, b) => b.position - a.position)
    .map(r => r.toString())
    .slice(0, 10)
    .join(' ') || 'Tidak ada role';

  const embed = new EmbedBuilder()
    .setColor(member?.displayHexColor || '#5865F2')
    .setTitle(`Info User — ${target.username}`)
    .setThumbnail(target.displayAvatarURL({ size: 256 }))
    .addFields(
      { name: 'Tag',           value: target.tag,                                                                    inline: true },
      { name: 'ID',            value: target.id,                                                                     inline: true },
      { name: 'Bot',           value: target.bot ? 'Ya' : 'Tidak',                                                  inline: true },
      { name: 'Akun Dibuat',   value: `<t:${Math.floor(target.createdTimestamp / 1000)}:R>`,                        inline: true },
      { name: 'Gabung Server', value: member ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : 'N/A',       inline: true },
      { name: 'Boost?',        value: member?.premiumSince ? 'Ya' : 'Tidak',                                        inline: true },
      { name: 'Roles',         value: roles,                                                                         inline: false },
    )
    .setFooter({ text: 'Discord-bot' })
    .setTimestamp();

  await message.reply({ embeds: [embed] });
}

// -discord serverinfo
async function cmdServerInfo(message) {
  const g = message.guild;
  await g.fetch();

  const embed = new EmbedBuilder()
    .setColor('#5865F2')
    .setTitle(`Info Server — ${g.name}`)
    .setThumbnail(g.iconURL({ size: 256 }))
    .addFields(
      { name: 'Server ID',    value: g.id,                                                  inline: true },
      { name: 'Owner',        value: `<@${g.ownerId}>`,                                     inline: true },
      { name: 'Dibuat',       value: `<t:${Math.floor(g.createdTimestamp / 1000)}:D>`,      inline: true },
      { name: 'Total Member', value: `${g.memberCount}`,                                    inline: true },
      { name: 'Channel',      value: `${g.channels.cache.size}`,                            inline: true },
      { name: 'Emoji',        value: `${g.emojis.cache.size}`,                              inline: true },
      { name: 'Role',         value: `${g.roles.cache.size}`,                               inline: true },
      { name: 'Boost Level',  value: `Level ${g.premiumTier}`,                              inline: true },
      { name: 'Verifikasi',   value: g.verificationLevel.toString(),                         inline: true },
    )
    .setImage(g.bannerURL({ size: 1024 }) || null)
    .setFooter({ text: 'Discord-bot' })
    .setTimestamp();

  await message.reply({ embeds: [embed] });
}

// -discord ping
async function cmdPing(message) {
  const sent = await message.reply('Mengukur ping...');
  const latency = sent.createdTimestamp - message.createdTimestamp;
  await sent.edit({
    content: null,
    embeds: [
      new EmbedBuilder()
        .setColor('#00FF88')
        .setTitle('Pong!')
        .addFields(
          { name: 'Bot Latency', value: `${latency}ms`,                            inline: true },
          { name: 'API Latency', value: `${Math.round(message.client.ws.ping)}ms`, inline: true },
        )
        .setFooter({ text: 'Discord-bot' }),
    ],
  });
}

// -discord say [pesan]
async function cmdSay(message, args) {
  if (!args.length) return message.reply('Tulis pesan yang mau dikirim!\nContoh: `-discord say Halo semua!`');
  const text = args.join(' ');
  await message.delete().catch(() => {});
  await message.channel.send(text);
}

// -discord help
async function cmdHelp(message, args, isOwner, isWhitelist, prefix = '-discord') {
  const publicCmds = [
    { cmd: `${prefix} profile [@/reply]`,  desc: 'Tampilkan profil lengkap anggota' },
    { cmd: `${prefix} avatar [@/reply]`,   desc: 'Tampilkan avatar anggota' },
    { cmd: `${prefix} userinfo [@/reply]`, desc: 'Lihat informasi anggota' },
    { cmd: `${prefix} serverinfo`,         desc: 'Lihat informasi server' },
    { cmd: `${prefix} ping`,               desc: 'Periksa latensi bot' },
    { cmd: `${prefix} say [pesan]`,        desc: 'Kirim pesan melalui bot' },
    { cmd: `${prefix} help`,               desc: 'Tampilkan daftar perintah' },
  ];

  const modCmds = [
    { cmd: `${prefix} kick [@] [alasan]`,  desc: 'Kick anggota dari server' },
    { cmd: `${prefix} ban [@] [alasan]`,   desc: 'Ban anggota dari server' },
    { cmd: `${prefix} unban [ID]`,         desc: 'Unban user berdasarkan ID' },
    { cmd: `${prefix} mute [@] [durasi]`,  desc: 'Timeout anggota (contoh: 10m / 1h / 1d)' },
    { cmd: `${prefix} unmute [@]`,         desc: 'Hapus timeout anggota' },
    { cmd: `${prefix} warn [@] [alasan]`,  desc: 'Beri peringatan kepada anggota' },
    { cmd: `${prefix} warnings [@]`,       desc: 'Lihat catatan moderasi' },
    { cmd: `${prefix} clear [jumlah]`,     desc: 'Hapus hingga 100 pesan' },
    { cmd: `${prefix} slowmode [detik]`,   desc: 'Atur slowmode channel' },
    { cmd: `${prefix} lock`,               desc: 'Kunci channel' },
    { cmd: `${prefix} unlock`,             desc: 'Buka kunci channel' },
  ];

  const ownerCmds = [
    { cmd: `${prefix} whitelist add [@]`,    desc: 'Beri akses perintah moderasi' },
    { cmd: `${prefix} whitelist remove [@]`, desc: 'Cabut akses perintah moderasi' },
    { cmd: `${prefix} whitelist list`,       desc: 'Lihat daftar moderator berakses' },
    { cmd: `${prefix} reset [@]`,            desc: 'Hapus catatan moderasi anggota' },
    { cmd: `${prefix} announce [pesan]`,     desc: 'Kirim pengumuman server' },
  ];

  const embed = new EmbedBuilder()
    .setColor('#5865F2')
    .setTitle('Discord-bot — Perintah')
    .setThumbnail(message.client.user.displayAvatarURL())
    .setDescription(`Prefix: **\`${prefix}\`**\n\`[@]\` berarti mention atau balas pesan`)
    .addFields({
      name: 'Public — Semua Orang',
      value: publicCmds.map(c => `\`${c.cmd}\`\n┗ ${c.desc}`).join('\n'),
      inline: false,
    });

  if (isOwner || isWhitelist) {
    embed.addFields({
      name: 'Moderasi — Whitelist & Owner',
      value: modCmds.map(c => `\`${c.cmd}\`\n┗ ${c.desc}`).join('\n'),
      inline: false,
    });
  }

  if (isOwner) {
    embed.addFields({
      name: 'Owner Only — Hanya Kamu',
      value: ownerCmds.map(c => `\`${c.cmd}\`\n┗ ${c.desc}`).join('\n'),
      inline: false,
    });
  }

  embed
    .setFooter({ text: 'Discord-bot' })
    .setTimestamp();

  await message.reply({ embeds: [embed] });
}

module.exports = { cmdProfile, cmdAvatar, cmdUserInfo, cmdServerInfo, cmdPing, cmdSay, cmdHelp };
