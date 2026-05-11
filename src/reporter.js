// ─────────────────────────────────────────────
//  src/reporter.js — Webhook Violation Reporter
// ─────────────────────────────────────────────

const WEBHOOK_URL = process.env.VIOLATION_WEBHOOK_URL || '';

async function getAccountCountry(userId) {
  try {
    const snowflake = BigInt(userId);
    const discordEpoch = BigInt(1420070400000);
    const createdAt = new Date(Number((snowflake >> BigInt(22)) + discordEpoch));

    // Gunakan ipapi.co untuk mendapatkan negara berdasarkan IP server (bukan user)
    // Ini hanya menunjukkan negara registrasi server/bot, bukan user
    // Discord tidak mengekspos IP user ke bot
    return {
      country: 'Tidak tersedia',
      note: 'Discord tidak mengekspos lokasi/IP pengguna ke bot',
      accountCreated: createdAt,
    };
  } catch {
    return {
      country: 'Tidak tersedia',
      note: '-',
      accountCreated: null,
    };
  }
}

function getAccountAge(userId) {
  try {
    const snowflake = BigInt(userId);
    const discordEpoch = BigInt(1420070400000);
    const createdAt = new Date(Number((snowflake >> BigInt(22)) + discordEpoch));
    const now = new Date();
    const diffMs = now - createdAt;
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays >= 365) {
      const years = Math.floor(diffDays / 365);
      const months = Math.floor((diffDays % 365) / 30);
      return `${years} tahun ${months} bulan`;
    } else if (diffDays >= 30) {
      return `${Math.floor(diffDays / 30)} bulan ${diffDays % 30} hari`;
    } else {
      return `${diffDays} hari`;
    }
  } catch {
    return 'Tidak diketahui';
  }
}

function getAccountCreatedDate(userId) {
  try {
    const snowflake = BigInt(userId);
    const discordEpoch = BigInt(1420070400000);
    const createdAt = new Date(Number((snowflake >> BigInt(22)) + discordEpoch));
    return createdAt.toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
  } catch {
    return 'Tidak diketahui';
  }
}

function getSeverityLabel(severity) {
  const map = {
    low:      'Rendah',
    medium:   'Sedang',
    high:     'Tinggi',
    critical: 'Kritis',
  };
  return map[severity] || severity;
}

function getSeverityColor(severity) {
  const map = {
    low:      0xFFFF00,
    medium:   0xFF8C00,
    high:     0xFF4500,
    critical: 0xFF0000,
  };
  return map[severity] || 0xAAAAAA;
}

async function sendViolationReport({ user, guild, channel, violation, count, actionTaken }) {
  if (!WEBHOOK_URL) return;

  const accountAge     = getAccountAge(user.id);
  const accountCreated = getAccountCreatedDate(user.id);
  const color          = getSeverityColor(violation.severity);
  const severityLabel  = getSeverityLabel(violation.severity);
  const timestamp      = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });

  const embed = {
    title: 'VIOLATION REPORT',
    color,
    thumbnail: { url: user.displayAvatarURL ? user.displayAvatarURL({ size: 256 }) : '' },
    fields: [
      {
        name: 'USER INFORMATION',
        value: [
          `Username   : ${user.tag || user.username}`,
          `User ID    : ${user.id}`,
          `Akun Dibuat: ${accountCreated}`,
          `Umur Akun  : ${accountAge}`,
        ].join('\n'),
        inline: false,
      },
      {
        name: 'VIOLATION INFORMATION',
        value: [
          `Jenis      : ${violation.type}`,
          `Alasan     : ${violation.reason}`,
          `Severity   : ${severityLabel}`,
          `Total      : ${count}x (30 hari terakhir)`,
          `Aksi       : ${actionTaken}`,
        ].join('\n'),
        inline: false,
      },
      {
        name: 'SERVER INFORMATION',
        value: [
          `Server     : ${guild.name}`,
          `Server ID  : ${guild.id}`,
          `Channel    : #${channel.name}`,
          `Channel ID : ${channel.id}`,
        ].join('\n'),
        inline: false,
      },
      {
        name: 'CATATAN',
        value: 'Discord tidak mengekspos IP atau lokasi pengguna ke bot manapun demi privasi.',
        inline: false,
      },
    ],
    footer: {
      text: `Briellprstt | Bot — Violation Reporter | ${timestamp}`,
    },
    timestamp: new Date().toISOString(),
  };

  try {
    await fetch(WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ embeds: [embed] }),
    });
  } catch (e) {
    console.error('[REPORTER] Gagal kirim webhook:', e.message);
  }
}

module.exports = { sendViolationReport };
