# Discord-bot

Bot Discord untuk moderasi otomatis, informasi anggota, dan chat AI opsional. Dibuat dengan Node.js 20+ dan discord.js 14.

## Fitur

- Deteksi spam, phishing, invite tidak sah, promosi, dan pola raid.
- Moderasi bertahap, riwayat pelanggaran, serta laporan ke channel log.
- Perintah slash untuk status, profil, catatan moderasi, dan pengaturan akses owner.
- Chat AI yang hanya aktif setelah `/discord-bot chat` dijalankan; sesi berakhir setelah satu menit tanpa aktivitas.
- Pesan sambutan dan perpisahan dapat diaktifkan dengan mengisi ID channel.
- Database SQLite untuk menyimpan riwayat moderasi.

Fitur berbasis server tidak ditautkan ke server tertentu di repository ini. Isi ID server dan channel hanya pada environment deployment yang Anda kelola.

## Persiapan Discord

1. Buat aplikasi di [Discord Developer Portal](https://discord.com/developers/applications), lalu tambahkan bot.
2. Atur username bot menjadi **Discord-bot** pada Developer Portal.
3. Aktifkan **Server Members Intent** dan **Message Content Intent** di bagian *Privileged Gateway Intents*.
4. Undang bot dengan scope `bot` dan `applications.commands`. Berikan izin sesuai fitur yang dipakai:
   - View Channels, Send Messages, Embed Links, Read Message History
   - Manage Messages, Moderate Members, Kick Members, Ban Members
   - Manage Channels untuk perintah lock, unlock, dan slowmode
5. Simpan token bot dan Application ID. Jangan masukkan token ke GitHub.

## Konfigurasi

Salin `.env.example` menjadi `.env`, lalu isi hanya nilai yang diperlukan:

```powershell
Copy-Item .env.example .env
```

| Variabel | Wajib | Keterangan |
|---|---:|---|
| `DISCORD_TOKEN` | Ya | Token bot dari Developer Portal |
| `CLIENT_ID` | Ya | Application ID bot |
| `OWNER_ID` | Ya | User ID Discord pemilik bot |
| `BOT_PREFIX` | Tidak | Prefix perintah teks; default `-discord` |
| `GUILD_ID` | Tidak | Kosongkan untuk mendaftarkan slash command secara global |
| `LOG_CHANNEL_ID` | Tidak | ID channel laporan moderasi; kosong berarti mencari `#mod-log`, `#modlog`, atau `#logs` |
| `AI_CHANNEL_ID` | Tidak | Batasi chat AI ke satu channel; kosong berarti mengikuti channel tempat sesi dimulai |
| `WELCOME_CHANNEL_ID` | Tidak | Channel sambutan; kosong untuk menonaktifkan |
| `LEAVE_CHANNEL_ID` | Tidak | Channel pesan perpisahan; kosong untuk menonaktifkan |
| `GEMINI_API_KEY` | Tidak | Mengaktifkan chat AI melalui Gemini |
| `GEMINI_MODEL` | Tidak | Model Gemini; default `gemini-2.0-flash` |
| `ANTHROPIC_API_KEY` | Tidak | Analisis gambar AI untuk moderasi; penggunaan API dapat dikenai biaya |
| `DB_PATH` | Tidak | Lokasi database; default `./data/violations.db` |

Semua nilai server pada `.env.example` sengaja dikosongkan. Jika `GUILD_ID` diisi, bot membatasi fitur server dan slash command ke server itu. Jika kosong, bot memproses semua server tempat bot bergabung, slash command didaftarkan global, dan command dapat memerlukan waktu untuk muncul.

Chat AI dan analisis gambar mengirim konten terkait ke penyedia API masing-masing. Keduanya opsional dan tidak aktif tanpa API key.

## Menjalankan lokal

```powershell
npm ci
npm start
```

Untuk pengembangan, jalankan `npm run dev`. Perintah `npm test` menjalankan pengujian otomatis.

## Deploy ke Railway

1. Push repository ke GitHub dan hubungkan repository tersebut ke Railway.
2. Buat service dari repository. Railway menggunakan `npm start` sebagai perintah start.
3. Tambahkan `DISCORD_TOKEN`, `CLIENT_ID`, dan `OWNER_ID` di **Variables**. Tambahkan konfigurasi lain hanya jika fiturnya dibutuhkan.
4. Deploy dan periksa log sampai terlihat `Discord-bot` online.
5. Untuk mempertahankan riwayat moderasi setelah redeploy, pasang Railway Volume pada `/app/data` dan set `DB_PATH=/app/data/violations.db`.

Jangan mengandalkan penyimpanan filesystem sementara untuk database produksi. Jika volume persisten tidak tersedia, data lokal dapat hilang saat service dibuat ulang.

## Perintah

### Slash command

| Perintah | Keterangan |
|---|---|
| `/discord-bot status` | Status koneksi, jumlah server, dan ketersediaan chat AI |
| `/discord-bot profile [user]` | Informasi profil anggota |
| `/discord-bot violations [user]` | Riwayat moderasi; riwayat anggota lain hanya untuk owner atau moderator berakses |
| `/discord-bot chat` | Aktifkan sesi chat AI pada channel ini |
| `/discord-bot stop` | Hentikan sesi chat AI |
| `/discord-bot grant user` | Beri akses perintah moderasi (owner) |
| `/discord-bot revoke user` | Cabut akses perintah moderasi (owner) |
| `/discord-bot access-list` | Lihat daftar moderator berakses (owner) |
| `/status` | Alias status bot |

### Perintah teks

Prefix default `-discord`; alias lama `-briell` tetap tersedia.

| Contoh | Keterangan |
|---|---|
| `-discord help` | Daftar perintah |
| `-discord profile @user` | Profil anggota |
| `-discord ping` | Latensi bot |
| `-discord kick @user alasan` | Kick anggota |
| `-discord ban @user alasan` | Ban anggota |
| `-discord mute @user 10m` | Timeout anggota |
| `-discord warn @user alasan` | Catat peringatan |
| `-discord warnings @user` | Riwayat pelanggaran |
| `-discord clear 10` | Hapus hingga 100 pesan terbaru |
| `-discord slowmode 5` | Atur slowmode channel |
| `-discord lock` / `-discord unlock` | Kunci atau buka channel |

Perintah moderasi hanya dapat dipakai owner dan pengguna yang diberi akses. Pastikan role bot berada di atas role anggota yang akan dimoderasi.

## Struktur

```text
.
├── config.js
├── index.js
├── src/
│   ├── ai-chat.js
│   ├── commands/
│   ├── database.js
│   ├── detector.js
│   └── reporter.js
├── .env.example
├── package.json
└── railway.toml
```

## Keamanan

- `.env`, database lokal, dan log tidak boleh di-commit.
- Jangan menaruh token, API key, atau ID server pribadi dalam source code.
- Jika token pernah masuk ke repository, reset token tersebut di Developer Portal; menghapusnya dari file terbaru tidak menghapus riwayat Git.
- Moderasi otomatis membutuhkan izin Discord yang sesuai dan tetap mengikuti hierarki role server.

## Kredit

Dibuat oleh Briellprstt. Jangan diperjualbelikan ulang.
