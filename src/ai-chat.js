const SESSION_TIMEOUT_MS = 60_000;
const HISTORY_LIMIT = 12;

function createChatSessions({ timeoutMs = SESSION_TIMEOUT_MS, now = Date.now } = {}) {
  const sessions = new Map();

  function keyFor(guildId, channelId) {
    return `${guildId}:${channelId}`;
  }

  function get(guildId, channelId) {
    const key = keyFor(guildId, channelId);
    const session = sessions.get(key);

    if (!session) return null;
    if (session.expiresAt <= now()) {
      sessions.delete(key);
      return null;
    }

    return session;
  }

  return {
    start(guildId, channelId) {
      const key = keyFor(guildId, channelId);
      sessions.set(key, { history: [], expiresAt: now() + timeoutMs, busy: false });
    },
    get,
    refresh(guildId, channelId) {
      const session = get(guildId, channelId);
      if (!session) return null;
      session.expiresAt = now() + timeoutMs;
      return session;
    },
    stop(guildId, channelId) {
      return sessions.delete(keyFor(guildId, channelId));
    },
    clear() {
      sessions.clear();
    },
  };
}

function splitMessage(text, limit = 1900) {
  const chunks = [];
  let remaining = String(text || '').trim();

  while (remaining.length > limit) {
    let splitAt = remaining.lastIndexOf('\n', limit);
    if (splitAt < Math.floor(limit / 2)) splitAt = remaining.lastIndexOf(' ', limit);
    if (splitAt < Math.floor(limit / 2)) splitAt = limit;
    chunks.push(remaining.slice(0, splitAt).trim());
    remaining = remaining.slice(splitAt).trim();
  }

  if (remaining) chunks.push(remaining);
  return chunks;
}

async function generateAnswer(history, apiKey, model) {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({
        contents: history,
        generationConfig: { maxOutputTokens: 600, temperature: 0.7 },
      }),
    }
  );

  const payload = await response.json();
  if (!response.ok) {
    const message = payload.error?.message || `HTTP ${response.status}`;
    throw new Error(`Gemini API: ${message}`);
  }

  const answer = payload.candidates?.[0]?.content?.parts
    ?.map(part => part.text || '')
    .join('')
    .trim();
  if (!answer) throw new Error('Gemini API tidak mengembalikan jawaban teks.');
  return answer;
}

async function replyToMessage(message, sessions, config) {
  if (!config.geminiApiKey) return false;

  const session = sessions.refresh(message.guild.id, message.channel.id);
  if (!session) return false;
  if (session.busy) {
    await message.reply({
      content: 'Pesan sebelumnya masih diproses. Tunggu sebentar sebelum mengirim pesan lagi.',
      allowedMentions: { repliedUser: false },
    });
    return true;
  }

  const prompt = message.content.trim();
  if (!prompt) return false;

  session.busy = true;
  try {
    const history = [...session.history, { role: 'user', parts: [{ text: prompt }] }];
    const answer = await generateAnswer(history, config.geminiApiKey, config.geminiModel);
    session.history.push(
      { role: 'user', parts: [{ text: prompt }] },
      { role: 'model', parts: [{ text: answer }] }
    );
    if (session.history.length > HISTORY_LIMIT) {
      session.history.splice(0, session.history.length - HISTORY_LIMIT);
    }

    for (const chunk of splitMessage(answer)) {
      await message.reply({ content: chunk, allowedMentions: { repliedUser: false } });
    }
  } finally {
    session.busy = false;
  }

  return true;
}

module.exports = { createChatSessions, generateAnswer, replyToMessage, splitMessage };
