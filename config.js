const config = {
  name: 'Discord-bot',
  token: (process.env.DISCORD_TOKEN || '').trim(),
  clientId: (process.env.CLIENT_ID || '').trim(),
  ownerId: (process.env.OWNER_ID || '').trim(),
  prefix: process.env.BOT_PREFIX || '-discord',
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
  welcomeMessage: process.env.WELCOME_MESSAGE || 'Selamat datang, {user}, di {server}!',
  leaveMessage: process.env.LEAVE_MESSAGE || '{username} telah meninggalkan {server}.',
  server: {
    guildId: (process.env.GUILD_ID || '').trim(),
    logChannelId: (process.env.LOG_CHANNEL_ID || '').trim(),
    aiChannelId: (process.env.AI_CHANNEL_ID || '').trim(),
    welcomeChannelId: (process.env.WELCOME_CHANNEL_ID || '').trim(),
    leaveChannelId: (process.env.LEAVE_CHANNEL_ID || '').trim(),
  },
};

function validateConfig() {
  const missing = [
    ['DISCORD_TOKEN', config.token],
    ['CLIENT_ID', config.clientId],
    ['OWNER_ID', config.ownerId],
  ].filter(([, value]) => !value).map(([name]) => name);

  if (missing.length) {
    throw new Error(`Environment variable wajib belum diisi: ${missing.join(', ')}`);
  }
}

module.exports = { config, validateConfig };
