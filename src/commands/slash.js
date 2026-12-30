const {
  EmbedBuilder,
  SlashCommandBuilder,
} = require('discord.js');
const { getHistory, getViolationCount } = require('../database');
const { loadWhitelist, saveWhitelist } = require('../whitelist');
const { createChatSessions } = require('../ai-chat');

const chatSessions = createChatSessions();

const commands = [
  new SlashCommandBuilder()
    .setName('discord-bot')
    .setDescription('Perintah Discord-bot')
    .addSubcommand(command => command.setName('chat').setDescription('Aktifkan chat AI selama satu menit'))
    .addSubcommand(command => command.setName('stop').setDescription('Hentikan chat AI di channel ini'))
    .addSubcommand(command => command.setName('status').setDescription('Lihat status bot'))
    .addSubcommand(command => command.setName('profile').setDescription('Lihat profil anggota server')
      .addUserOption(option => option.setName('user').setDescription('Anggota yang ingin dilihat')))
    .addSubcommand(command => command.setName('violations').setDescription('Lihat catatan moderasi')
      .addUserOption(option => option.setName('user').setDescription('Anggota yang ingin diperiksa')))
    .addSubcommand(command => command.setName('grant').setDescription('Beri akses moderasi (owner)')
      .addUserOption(option => option.setName('user').setDescription('Anggota yang diberi akses').setRequired(true)))
    .addSubcommand(command => command.setName('revoke').setDescription('Cabut akses moderasi (owner)')
      .addUserOption(option => option.setName('user').setDescription('Anggota yang aksesnya dicabut').setRequired(true)))
    .addSubcommand(command => command.setName('access-list').setDescription('Lihat daftar akses moderasi (owner)')),
  new SlashCommandBuilder()
    .setName('status')
    .setDescription('Lihat status Discord-bot'),
].map(command => command.toJSON());

function createProfileEmbed(user, member) {
  const createdAt = Math.floor(user.createdTimestamp / 1000);
  const joinedAt = member?.joinedTimestamp
    ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>`
    : 'Tidak tersedia';

  return new EmbedBuilder()
    .setColor(member?.displayHexColor || 0x5865f2)
    .setTitle(`Profil — ${user.globalName || user.username}`)
    .setThumbnail(user.displayAvatarURL({ size: 256 }))
    .addFields(
      { name: 'Username', value: user.tag || user.username, inline: true },
      { name: 'User ID', value: user.id, inline: true },
      { name: 'Akun dibuat', value: `<t:${createdAt}:R>`, inline: true },
      { name: 'Bergabung', value: joinedAt, inline: true },
      { name: 'Role tertinggi', value: member?.roles.highest?.toString() || 'Tidak tersedia', inline: true }
    )
    .setFooter({ text: 'Discord-bot' })
    .setTimestamp();
}

function createStatusEmbed(client, config) {
  return new EmbedBuilder()
    .setColor(0x2ecc71)
    .setTitle('Discord-bot — Status')
    .addFields(
      { name: 'Status', value: client.isReady() ? 'Online' : 'Menghubungkan', inline: true },
      { name: 'Server', value: String(client.guilds.cache.size), inline: true },
      { name: 'Ping', value: `${Math.max(0, Math.round(client.ws.ping))} ms`, inline: true },
      { name: 'Chat AI', value: config.geminiApiKey ? 'Tersedia' : 'Belum dikonfigurasi', inline: true }
    )
    .setTimestamp();
}

async function handleSlashCommand(interaction, client, config) {
  if (!interaction.isChatInputCommand()) return false;
  if (interaction.commandName === 'status') {
    await interaction.reply({ embeds: [createStatusEmbed(client, config)], ephemeral: true });
    return true;
  }
  if (interaction.commandName !== 'discord-bot') return false;

  if (!interaction.inGuild()) {
    await interaction.reply({ content: 'Perintah ini hanya dapat digunakan di server.', ephemeral: true });
    return true;
  }
  if (config.server.guildId && interaction.guildId !== config.server.guildId) {
    await interaction.reply({ content: 'Bot belum dikonfigurasi untuk server ini.', ephemeral: true });
    return true;
  }

  const subcommand = interaction.options.getSubcommand();
  const isOwner = interaction.user.id === config.ownerId;
  const accessList = loadWhitelist();
  const hasAccess = isOwner || accessList.includes(interaction.user.id);

  if (subcommand === 'status') {
    await interaction.reply({ embeds: [createStatusEmbed(client, config)], ephemeral: true });
    return true;
  }

  if (subcommand === 'profile') {
    const user = interaction.options.getUser('user') || interaction.user;
    const member = interaction.guild.members.cache.get(user.id) || null;
    await interaction.reply({ embeds: [createProfileEmbed(user, member)], ephemeral: true });
    return true;
  }

  if (subcommand === 'violations') {
    const user = interaction.options.getUser('user') || interaction.user;
    if (user.id !== interaction.user.id && !hasAccess) {
      await interaction.reply({ content: 'Catatan anggota lain hanya dapat dilihat owner atau moderator yang diberi akses.', ephemeral: true });
      return true;
    }

    const [count, history] = await Promise.all([
      getViolationCount(user.id, interaction.guildId),
      getHistory(user.id, interaction.guildId),
    ]);
    const description = history.length
      ? history.map((entry, index) => `**${index + 1}.** \`${entry.type}\` — ${entry.reason || 'Tanpa alasan'}\n\`${entry.date}\``).join('\n\n')
      : 'Tidak ada catatan pelanggaran.';
    const embed = new EmbedBuilder()
      .setColor(0xf39c12)
      .setTitle(`Catatan Moderasi — ${user.username}`)
      .setDescription(description.slice(0, 4000))
      .addFields({ name: 'Total 30 hari terakhir', value: `${count}`, inline: true })
      .setFooter({ text: 'Discord-bot' })
      .setTimestamp();
    await interaction.reply({ embeds: [embed], ephemeral: true });
    return true;
  }

  if (subcommand === 'chat' || subcommand === 'stop') {
    if (!config.geminiApiKey) {
      await interaction.reply({ content: 'Chat AI belum aktif. Isi `GEMINI_API_KEY` pada environment deployment terlebih dahulu.', ephemeral: true });
      return true;
    }
    if (config.server.aiChannelId && interaction.channelId !== config.server.aiChannelId) {
      await interaction.reply({ content: `Chat AI hanya tersedia di <#${config.server.aiChannelId}>.`, ephemeral: true });
      return true;
    }

    if (subcommand === 'chat') {
      chatSessions.start(interaction.guildId, interaction.channelId);
      await interaction.reply({
        content: 'Chat AI aktif di channel ini. Kirim pesan untuk melanjutkan percakapan; sesi berakhir setelah satu menit tanpa aktivitas.',
        ephemeral: true,
      });
    } else {
      const stopped = chatSessions.stop(interaction.guildId, interaction.channelId);
      await interaction.reply({
        content: stopped ? 'Chat AI dihentikan.' : 'Tidak ada sesi chat AI yang aktif.',
        ephemeral: true,
      });
    }
    return true;
  }

  if (subcommand === 'grant' || subcommand === 'revoke' || subcommand === 'access-list') {
    if (!isOwner) {
      await interaction.reply({ content: 'Perintah ini hanya dapat digunakan owner bot.', ephemeral: true });
      return true;
    }

    if (subcommand === 'access-list') {
      await interaction.reply({
        content: accessList.length
          ? accessList.map((id, index) => `${index + 1}. <@${id}> (\`${id}\`)`).join('\n')
          : 'Belum ada anggota yang diberi akses.',
        ephemeral: true,
      });
      return true;
    }

    const user = interaction.options.getUser('user', true);
    if (user.id === config.ownerId) {
      await interaction.reply({ content: 'Owner sudah memiliki akses penuh.', ephemeral: true });
      return true;
    }

    if (subcommand === 'grant') {
      if (accessList.includes(user.id)) {
        await interaction.reply({ content: `${user.tag || user.username} sudah memiliki akses.`, ephemeral: true });
        return true;
      }
      accessList.push(user.id);
      saveWhitelist(accessList);
      await interaction.reply({ content: `Akses moderasi diberikan kepada ${user}.`, ephemeral: true });
    } else {
      const index = accessList.indexOf(user.id);
      if (index === -1) {
        await interaction.reply({ content: `${user.tag || user.username} tidak memiliki akses.`, ephemeral: true });
        return true;
      }
      accessList.splice(index, 1);
      saveWhitelist(accessList);
      await interaction.reply({ content: `Akses moderasi ${user} dicabut.`, ephemeral: true });
    }
    return true;
  }

  return false;
}

module.exports = { chatSessions, commands, handleSlashCommand };
