# 🛡️ Discord Briellprstt | Bot

Bot moderasi otomatis untuk Discord — melindungi server dari **spam**, **phishing**, dan **raid** 24/7 tanpa perlu PC menyala.

---

##  Fitur Utama

| Fitur | Detail |
|-------|--------|
| Anti-Phishing | Deteksi link berbahaya, scam nitro, IP grabber |
| Anti-Spam | Rate limit, pesan berulang, emoji spam, caps lock |
| Anti-Mention Spam | Blokir @everyone/@here tidak sah, mass mention |
| Anti-Raid | Deteksi join massal & pola pesan serangan |
| Auto-Moderasi | Warn → Timeout → Kick → Ban otomatis |
| Mod-Log | Laporan lengkap ke channel `#mod-log` |
| DM Warning | User langsung dapat peringatan via DM |
| Tracking | Database SQLite untuk riwayat pelanggaran |
| Slash Command | `/status` dan `/violations` |

---

##  Cara Deploy ke Railway (GRATIS, 24/7)

### Langkah 1 — Buat Bot Discord

1. Buka [Discord Developer Portal](https://discord.com/developers/applications)
2. Klik **"New Application"** → beri nama → **Create**
3. Pergi ke tab **"Bot"** → klik **"Add Bot"**
4. Di bagian **Privileged Gateway Intents**, aktifkan:
   -  **Server Members Intent**
   -  **Message Content Intent**
5. Klik **"Reset Token"** → **salin token-nya** (simpan, jangan dibagikan!)
6. Salin juga **Application ID** dari tab **General Information**

### Langkah 2 — Undang Bot ke Server

Ganti `YOUR_CLIENT_ID` dengan Application ID bot kamu:

```
https://discord.com/api/oauth2/authorize?client_id=YOUR_CLIENT_ID&permissions=1374927060086&scope=bot%20applications.commands
```

Bot perlu permission: **Ban Members**, **Kick Members**, **Moderate Members**, **Manage Messages**, **Send Messages**, **View Channels**.

### Langkah 3 — Upload ke GitHub

```bash
# Di VS Code, buka Terminal → Ctrl+` 
git init
git add .
git commit -m "Initial commit: Briellprstt | Bot"

# Buat repo baru di github.com, lalu:
git remote add origin https://github.com/USERNAME/briellprstt-bot.git
git push -u origin main
```

### Langkah 4 — Deploy ke Railway

1. Buka [railway.app](https://railway.app) → **Login with GitHub**
2. Klik **"New Project"** → **"Deploy from GitHub repo"**
3. Pilih repo `briellprstt-bot`
4. Railway otomatis detect dan deploy!

### Langkah 5 — Set Environment Variables di Railway

Di Railway dashboard → project kamu → tab **"Variables"** → tambahkan:

```
DISCORD_TOKEN   = token_bot_kamu
CLIENT_ID       = application_id_kamu
```

Klik **Deploy** → bot akan otomatis jalan 24/7! 🎉

---

##  Struktur Project

```
briellprstt-bot/
├── index.js          # Entry point utama
├── src/
│   ├── detector.js   # Engine deteksi spam & phishing
│   ├── database.js   # SQLite — tracking pelanggaran
│   └── logger.js     # Logging ke console
├── data/             # Database (auto-dibuat)
├── .env.example      # Template environment variables
├── railway.toml      # Konfigurasi Railway
├── Procfile          # Start command
└── package.json
```

---

##  Sistem Moderasi Otomatis

| Pelanggaran | Severity | Aksi |
|-------------|----------|------|
| 1x | Low/Medium |  Peringatan + hapus pesan |
| 2x | Medium |  Timeout 1 jam |
| 3–4x | High |  Kick dari server |
| 5x+ atau Critical | Critical |  Ban permanen |

**Severity Critical** (langsung ban): Phishing link, Raid pattern, IP grabber

---

##  Buat Channel Mod-Log

1. Buat channel bernama `#mod-log` di server Discord kamu
2. Bot otomatis mendeteksi dan mengirim laporan ke sana

---

##  Jalankan Lokal (Development)

```bash
# Install dependencies
npm install

# Salin .env.example → .env dan isi token
cp .env.example .env

# Jalankan
npm run dev
```

---

## Slash Commands

| Command | Deskripsi |
|---------|-----------|
| `/status` | Cek status bot (semua user) |
| `/violations @user` | Cek pelanggaran user (mod only) |

---

##  Keamanan

- Bot **tidak akan** memoderasi Admin & Server Owner
- Token bot bersifat **rahasia** — jangan pernah commit file `.env`
- Database `.db` sudah di-ignore oleh `.gitignore`

--NOTE SKRIPT DI BUAT OLEH BRIELLPRSTT join discord jika ingin mencoba bot ( https://discord.gg/n2FyrVNPuW ).--