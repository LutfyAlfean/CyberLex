# Deploy CyberLex dari Nol

Panduan ini menjelaskan instalasi **CyberLex** di VPS Ubuntu sampai bot aktif di **WhatsApp**, **Telegram**, dan **Discord**. Versi repo ini sekarang mendukung mode **single platform** maupun **multi platform** sekaligus.

## 1. Gambaran singkat

CyberLex punya dua lapisan:
- **API + engine keamanan** di backend Node.js
- **gateway chat** untuk WhatsApp, Telegram, dan Discord

Aplikasi bisa dijalankan walau `.env` belum lengkap. Jika belum ada platform yang aktif, API tetap hidup dalam mode `standby` sehingga PM2 tidak langsung `errored`.

## 2. Struktur file penting
- source: `/opt/cyberlex`
- backend: `/opt/cyberlex/backend`
- env: `/opt/cyberlex/backend/.env`
- contoh env: `/opt/cyberlex/backend/.env.example`
- firebase credential: `/opt/cyberlex/backend/firebase-service-account.json`
- pm2 config: `/opt/cyberlex/backend/ecosystem.config.cjs`
- logs: `/opt/cyberlex/backend/logs`

## 3. Instalasi cepat
```bash
unzip CyberLex-main.zip
cd CyberLex-main
chmod +x installer.sh
sudo ./installer.sh
```

## 4. Jika ingin start manual tanpa installer
```bash
cd backend
cp .env.example .env
npm ci
pm2 start ecosystem.config.cjs
pm2 save
```

## 5. Mengisi `.env`
Contoh mode Telegram saja:

```env
APP_NAME=CyberLex
APP_ENV=production
PORT=3008
SERVER_IP=1.2.3.4
PROTECTED_DIR=/var/www/html
BACKUP_DIR=/root/backup_vault
GEMINI_API_KEYS=
ENABLE_FIREBASE=false
INTEGRATION_PLATFORM=telegram
INTEGRATION_LABEL=Telegram
ENABLE_WHATSAPP=false
ENABLE_TELEGRAM=true
ENABLE_DISCORD=false
TELEGRAM_BOT_TOKEN=123456789:AA...
TELEGRAM_CHAT_ID=-1001234567890
TELEGRAM_ADMIN_ID=123456789
```

Contoh mode multi platform:

```env
APP_NAME=CyberLex
APP_ENV=production
PORT=3008
SERVER_IP=1.2.3.4
PROTECTED_DIR=/var/www/html
BACKUP_DIR=/root/backup_vault
GEMINI_API_KEYS=key1,key2
ENABLE_FIREBASE=true
INTEGRATION_PLATFORM=telegram
INTEGRATION_LABEL=Telegram
ENABLE_WHATSAPP=true
ENABLE_TELEGRAM=true
ENABLE_DISCORD=true
WHATSAPP_SESSION_NAME=cyberlex-session
PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium
ADMIN_NUMBER=6281234567890
TELEGRAM_BOT_TOKEN=123456789:AA...
TELEGRAM_CHAT_ID=-1001234567890
TELEGRAM_ADMIN_ID=123456789
DISCORD_BOT_TOKEN=MTk...
DISCORD_CHANNEL_ID=123456789012345678
DISCORD_GUILD_ID=123456789012345678
DISCORD_ADMIN_ID=123456789012345678
```

### Penjelasan field penting
- `ENABLE_WHATSAPP`, `ENABLE_TELEGRAM`, `ENABLE_DISCORD`: mengaktifkan gateway masing-masing.
- `INTEGRATION_PLATFORM`: platform utama untuk fallback API lama.
- `ADMIN_NUMBER`: nomor admin WhatsApp format `628xxxx` tanpa `+`.
- `TELEGRAM_CHAT_ID`: tujuan alert channel / grup / private chat Telegram.
- `DISCORD_CHANNEL_ID`: channel alert Discord.
- `ENABLE_FIREBASE=true`: aktifkan Firestore.

## 6. Cara ambil ID Telegram

### Ambil bot token
1. Buka BotFather di Telegram.
2. Jalankan `/newbot`.
3. Simpan token yang diberikan ke `TELEGRAM_BOT_TOKEN`.

### Ambil chat ID private
1. Kirim pesan ke bot Anda.
2. Jalankan:
```bash
curl "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/getUpdates"
```
3. Cari `message.chat.id`.

### Ambil chat ID grup / supergroup
1. Tambahkan bot ke grup.
2. Kirim pesan di grup.
3. Jalankan `getUpdates` lagi.
4. Ambil `message.chat.id`, biasanya diawali `-100...` untuk supergroup.

### Ambil admin ID Telegram
1. Kirim pesan private ke bot.
2. Pada hasil `getUpdates`, ambil `message.from.id`.
3. Masukkan ke `TELEGRAM_ADMIN_ID`.

## 7. Cara ambil ID Discord

### Ambil bot token
1. Buka Discord Developer Portal.
2. Buat application.
3. Masuk ke menu **Bot**.
4. Klik reset/copy token.
5. Simpan ke `DISCORD_BOT_TOKEN`.

### Aktifkan intent penting
Di menu **Bot**, aktifkan:
- `MESSAGE CONTENT INTENT`
- `SERVER MEMBERS INTENT` jika nanti butuh fitur member

### Ambil Guild ID / Channel ID / User ID
1. Buka Discord Settings.
2. Aktifkan **Developer Mode**.
3. Klik kanan server → **Copy Server ID** → isi `DISCORD_GUILD_ID`.
4. Klik kanan channel → **Copy Channel ID** → isi `DISCORD_CHANNEL_ID`.
5. Klik kanan user admin → **Copy User ID** → isi `DISCORD_ADMIN_ID`.

## 8. Cara setup WhatsApp

Repo ini memakai **whatsapp-web.js**, jadi tidak perlu token resmi Meta untuk mode dasarnya.

### Langkah
1. Pastikan `ENABLE_WHATSAPP=true`.
2. Isi `ADMIN_NUMBER=628xxxx`.
3. Jalankan app.
4. Buka log PM2:
```bash
pm2 logs CyberLex --raw
```
5. Scan QR yang muncul.
6. Session akan disimpan di folder `.wwebjs_auth`.

### Catatan interaktif WhatsApp
- Jika library mendukung tombol, menu cepat akan tampil sebagai tombol.
- Jika tidak, bot otomatis kirim menu teks beserta command yang bisa diketik manual.

## 9. Cara bikin Firebase

### Buat project
1. Buka Firebase Console.
2. Klik **Create a project**.
3. Buat project baru.
4. Aktifkan **Firestore Database**.

### Buat service account
1. Masuk ke **Project settings**.
2. Buka tab **Service accounts**.
3. Klik **Generate new private key**.
4. Download JSON.
5. Simpan sebagai:
```bash
/opt/cyberlex/backend/firebase-service-account.json
```

### Aktifkan di env
```env
ENABLE_FIREBASE=true
```

Jika `ENABLE_FIREBASE=false` atau file JSON belum ada, CyberLex otomatis memakai mock database agar aplikasi tetap jalan.

## 10. Menjalankan dengan PM2
```bash
cd /opt/cyberlex/backend
pm2 start ecosystem.config.cjs
pm2 save
pm2 status
pm2 logs CyberLex --raw
```

Restart setelah edit env:
```bash
cd /opt/cyberlex/backend
pm2 restart CyberLex --update-env
```

## 11. Cek status aplikasi
```bash
curl http://127.0.0.1:3008/api/status
```

Contoh respons:
```json
{
  "service": "CyberLex gateway",
  "platform_mode": "multi",
  "status": "online",
  "enabled_platforms": ["whatsapp", "telegram", "discord"],
  "platforms": [
    {"platform":"whatsapp","label":"WhatsApp","enabled":true,"ready":true,"lastError":null},
    {"platform":"telegram","label":"Telegram","enabled":true,"ready":true,"lastError":null},
    {"platform":"discord","label":"Discord","enabled":true,"ready":true,"lastError":null}
  ]
}
```

## 12. Jika PM2 sebelumnya `errored`
Cek log dulu:
```bash
pm2 logs CyberLex --raw --lines 200
```

Perbaikan cepat:
```bash
cd /opt/cyberlex/backend
cp -n .env.example .env
nano .env
pm2 delete CyberLex || true
pm2 start ecosystem.config.cjs
```

Masalah paling sering:
- `.env` belum ada
- token Telegram / Discord kosong tapi platform diaktifkan
- Chromium belum ada saat WhatsApp aktif
- permission firewall / log file server belum sesuai

## 13. Perintah bot yang tersedia
- `!menu`
- `!help`
- `!ping`
- `!ai <prompt>`
- `!lapor <isi>`
- `!cekstatus`
- `!sysinfo`
- `!scan <host>`
- `!ban <ip>`
- `!rekap`
- `!vpatch <nginx|apache|nodejs>`
- `!token`
- `!mt on`
- `!otp <kode>`
- `!mt off`

## 14. Catatan penting
- Telegram dan Discord support panel tombol interaktif.
- WhatsApp support tombol jika library/runtime memungkinkan, dan fallback aman ke menu teks jika tidak.
- API tetap hidup walau semua platform belum aktif, supaya proses deploy dan debugging tidak mandek.
