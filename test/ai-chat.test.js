const test = require('node:test');
const assert = require('node:assert/strict');
const { createChatSessions, splitMessage } = require('../src/ai-chat');

test('chat session remains active after activity and expires after inactivity', () => {
  let now = 1_000;
  const sessions = createChatSessions({ timeoutMs: 60, now: () => now });

  sessions.start('guild', 'channel');
  assert.ok(sessions.get('guild', 'channel'));

  now += 50;
  assert.ok(sessions.refresh('guild', 'channel'));
  now += 50;
  assert.ok(sessions.get('guild', 'channel'));

  now += 11;
  assert.equal(sessions.get('guild', 'channel'), null);
});

test('stopping a chat session removes it', () => {
  const sessions = createChatSessions();
  sessions.start('guild', 'channel');

  assert.equal(sessions.stop('guild', 'channel'), true);
  assert.equal(sessions.get('guild', 'channel'), null);
});

test('AI responses are split into Discord-sized messages', () => {
  const text = 'x'.repeat(4_001);
  const chunks = splitMessage(text);

  assert.deepEqual(chunks.map(chunk => chunk.length), [1_900, 1_900, 201]);
  assert.equal(chunks.join(''), text);
});
