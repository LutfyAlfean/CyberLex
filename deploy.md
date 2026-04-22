# Deploy CyberLex dari Nol

Panduan ini menjelaskan instalasi **CyberLex** di VPS Ubuntu sampai bot aktif di **WhatsApp**, **Telegram**, atau **Discord**, dengan pilihan runtime **PM2**, **systemd**, atau **Docker**.

## 1) Ringkasan opsi runtime

### Opsi A — PM2
Paling cocok jika:
- Anda menjalankan aplikasi Node.js langsung di VPS
- ingin restart mudah
- ingin log dan process manager yang nyaman
- ingin setup cepat tanpa container

**Rekomendasi utama untuk mayoritas user.**

### Opsi B — systemd
Paling cocok jika:
- Anda ingin service native Linux
- tidak ingin tambahan process manager seperti PM2
- ingin integrasi rapi dengan `systemctl` dan `journalctl`
- server Anda cenderung minimalis

**Rekomendasi untuk admin Linux yang suka stack sederhana dan stabil.**

### Opsi C — Docker
Paling cocok jika:
- Anda ingin deployment portable
- ingin isolasi dependency
- Anda biasa pakai container
- ingin gampang pindah antar server

**Rekomendasi untuk tim devops atau lingkungan yang sudah container-first.**

## 2) Kebutuhan awal
- VPS Ubuntu 22.04 atau 24.04
- akses root atau user dengan `sudo`
- port aplikasi, default `3008`
- token sesuai platform:
  - WhatsApp: tidak perlu token, nanti scan QR
  - Telegram: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TELEGRAM_ADMIN_ID`
  - Discord: `DISCORD_BOT_TOKEN`, `DISCORD_CHANNEL_ID`, `DISCORD_GUILD_ID`, `DISCORD_ADMIN_ID`
- opsional:
  - `GEMINI_API_KEYS`
  - Firebase service account

## 3) Upload file ZIP ke VPS
Contoh dengan SCP:

```bash
scp CyberLex-native-ops-fast.zip root@IP_SERVER:/root/
```

## 4) Extract source
```bash
cd /root
unzip CyberLex-native-ops-fast.zip
cd CyberLex
chmod +x installer.sh
```

## 5) Jalankan installer interaktif
```bash
sudo ./installer.sh
```

Installer akan menanyakan dua hal utama:
1. **integrasi platform**: WhatsApp / Telegram / Discord
2. **runtime mode**: PM2 / systemd / Docker

Lalu installer akan:
- install paket sistem yang memang dibutuhkan
- install dependency runtime yang dibutuhkan
- copy source ke `/opt/cyberlex`
- membuat `.env`
- start aplikasi sesuai runtime yang dipilih

## 6) Kenapa tahap install dependency kadang lama?
Yang paling sering bikin terasa lama ada tiga hal:

1. **Browser headless untuk WhatsApp**. Jika Anda pilih WhatsApp, `whatsapp-web.js` memerlukan browser Chromium/Chrome. Versi installer baru akan mencoba pakai browser sistem dulu supaya **tidak download browser lagi** saat `npm ci`.
2. **Dependency lintas platform**. Sekarang jika Anda pilih **Telegram** atau **Discord**, installer akan **melewati dependency WhatsApp** dan package optional yang berat. Hasilnya install jauh lebih cepat.
3. **Perintah install**. Installer sekarang memakai `npm ci` (lebih cepat dan reproducible) dan mematikan `audit/fund/progress` yang tidak perlu.

### Tentang warning deprecated
Pesan seperti ini umumnya **warning**, bukan error fatal:
- `rimraf@2`
- `inflight`
- `glob@7`
- `fstream`
- `fluent-ffmpeg`

Untuk mode **Telegram/Discord**, warning itu sekarang umumnya tidak muncul lagi karena dependency WhatsApp dilewati. Untuk mode **WhatsApp**, sebagian warning masih bisa muncul karena berasal dari dependency transitif library WA, tetapi aplikasi tetap bisa jalan.

## 7) Prompt yang akan muncul

### Prompt umum
- `Port aplikasi` → contoh `3008`
- `IP server / VPS` → IP publik server
- `Direktori yang dipantau` → contoh `/var/www/html`
- `Direktori backup` → contoh `/root/backup_vault`
- `Gemini API Keys` → boleh kosong jika belum dipakai
- `Aktifkan Firebase?` → `true` atau `false`

### Jika pilih WhatsApp
- `Nomor admin WhatsApp` → format `628xxxxxxxxxx`

### Jika pilih Telegram
- `Telegram Bot Token`
- `Telegram Chat ID`
- `Telegram Admin ID`

### Jika pilih Discord
- `Discord Bot Token`
- `Discord Channel ID`
- `Discord Guild ID`
- `Discord Admin ID`

## 8) Struktur file penting setelah install
- source app: `/opt/cyberlex`
- backend: `/opt/cyberlex/backend`
- env: `/opt/cyberlex/backend/.env`
- logs: `/opt/cyberlex/backend/logs`
- docker compose: `/opt/cyberlex/docker-compose.yml`

## 9) Verifikasi file `.env`
```bash
nano /opt/cyberlex/backend/.env
```

Contoh minimal Telegram:

```env
APP_NAME=CyberLex
PORT=3008
INTEGRATION_PLATFORM=telegram
INTEGRATION_LABEL=Telegram
SERVER_IP=1.2.3.4
PROTECTED_DIR=/var/www/html
BACKUP_DIR=/root/backup_vault
ENABLE_FIREBASE=false
TELEGRAM_BOT_TOKEN=xxxxx
TELEGRAM_CHAT_ID=-1001234567890
TELEGRAM_ADMIN_ID=123456789
```

Jika mode WhatsApp memakai browser sistem, Anda juga akan melihat:

```env
PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium
```

## 10) Opsi runtime secara detail

### 10.1 PM2
Cek status:
```bash
pm2 status
pm2 logs CyberLex --raw
curl http://127.0.0.1:3008/api/status
```

Restart setelah edit `.env`:
```bash
cd /opt/cyberlex/backend
pm2 restart CyberLex --update-env
```

Stop:
```bash
pm2 stop CyberLex
```

### 10.2 systemd
Cek status:
```bash
systemctl status cyberlex
journalctl -u cyberlex -f
curl http://127.0.0.1:3008/api/status
```

Restart:
```bash
systemctl restart cyberlex
```

Enable saat boot:
```bash
systemctl enable cyberlex
```

Stop:
```bash
systemctl stop cyberlex
```

### 10.3 Docker
Masuk ke direktori aplikasi:
```bash
cd /opt/cyberlex
```

Build dan jalan:
```bash
export CYBERLEX_PLATFORM=telegram   # atau discord / whatsapp
export CYBERLEX_PORT=3008
docker compose up -d --build
```

Cek status:
```bash
docker compose ps
docker compose logs -f
curl http://127.0.0.1:3008/api/status
```

Restart:
```bash
docker compose restart
```

Stop:
```bash
docker compose down
```

## 11) Kapan sebaiknya pilih yang mana?

### Pilih PM2 jika:
- Anda ingin paling cepat jadi
- Anda nyaman dengan Node.js native
- Anda ingin debugging gampang

### Pilih systemd jika:
- Anda tidak butuh PM2
- Anda ingin service native Linux
- Anda ingin pengelolaan standar server melalui `systemctl`

### Pilih Docker jika:
- Anda ingin environment rapi dan konsisten
- Anda mungkin deploy ke beberapa mesin
- Anda ingin dependency sistem tidak bercampur

## 12) Fitur interaktif bot
CyberLex mendukung **interactive quick panel** untuk:
- Telegram
- Discord

Saat user kirim `/menu`, `!menu`, atau `/start`, bot akan mengirim:
- menu command biasa
- panel tombol cepat untuk:
  - `Ping`
  - `Sysinfo`
  - `Cek Status`
  - `Rekap Firewall`
  - `Refresh Menu`

Catatan:
- command yang butuh input seperti `!scan <target>` dan `!ban <ip>` tetap dikirim manual lewat teks
- notifikasi alert bahaya akan dikirim **real-time** ke target admin/channel yang aktif

## 13) Aktivasi per platform

### WhatsApp
1. buka log runtime
2. scan QR
3. kirim `!menu`

Contoh:
```bash
pm2 logs CyberLex --raw
```
atau jika systemd:
```bash
journalctl -u cyberlex -f
```

### Telegram
1. buat bot lewat BotFather
2. isi token di `.env`
3. klik **Start** pada bot
4. kirim `/menu`
5. tombol interaktif akan muncul

### Discord
1. buat bot di Discord Developer Portal
2. aktifkan **Message Content Intent**
3. invite bot ke server
4. isi token + channel/guild/admin ID di `.env`
5. kirim `!menu`
6. tombol interaktif akan muncul

## 14) Uninstall CyberLex

### Mode interaktif
```bash
sudo ./installer.sh --uninstall
```
Anda akan diberi pilihan:
- **App only**: hapus source, env, log, service, session, container/image CyberLex
- **App + runtime**: tambah hapus Node.js / PM2 / browser headless yang dipakai CyberLex
- **Full purge**: tambah hapus Docker CyberLex + tools tambahan seperti `nmap`, `clamav`, dan `chromium`

### Full purge langsung
```bash
sudo ./installer.sh --uninstall --purge
```

### Catatan uninstall
- Jika server Anda juga dipakai aplikasi lain, **jangan pilih full purge sembarangan**.
- Installer akan **melewati penghapusan paket Docker** jika mendeteksi container lain selain `cyberlex`, supaya service lain tidak rusak.
- `ufw` **tidak dihapus otomatis** demi menjaga keamanan dasar server.

## 15) Troubleshooting singkat

### Install berhenti lama di tahap dependency
- Jika mode WhatsApp: tunggu sampai browser selesai siap, terutama pada VPS dengan bandwidth kecil.
- Jika tidak ingin komponen WA ikut terpasang, pilih **Telegram** atau **Discord** sejak awal agar installer melewati dependency optional WA.
- Jalankan ulang installer setelah putus koneksi; source lama akan dibackup otomatis.

### Bot tidak membalas
Cek:
```bash
curl http://127.0.0.1:3008/api/status
```
Lalu cek log sesuai runtime.

### WhatsApp tidak muncul QR
Cek apakah `PUPPETEER_EXECUTABLE_PATH` valid dan browser tersedia:
```bash
which chromium
which chromium-browser
```

### Discord menyala tapi command teks tidak kebaca
Pastikan **Message Content Intent** aktif di Discord Developer Portal.
