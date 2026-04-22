# 🛡️ CyberLex Gateway

CyberLex adalah gateway keamanan multi-platform yang sekarang mendukung **WhatsApp native**, **Telegram native**, dan **Discord native** dalam satu backend.

## Highlight custom
- Nama proyek direbrand penuh menjadi **CyberLex**.
- `installer.sh` interaktif dan otomatis membuat `.env`.
- Installer deploy langsung dari source lokal hasil extract ZIP.
- Backend native untuk:
  - WhatsApp (`whatsapp-web.js`)
  - Telegram (`node-telegram-bot-api`)
  - Discord (`discord.js`)
- Fitur command utama tersedia lintas platform:
  - `!menu`, `!help`, `!ping`
  - `!ai <prompt>`
  - `!lapor <isi>`
  - `!cekstatus`
  - `!sysinfo`
  - `!scan <host>`
  - `!ban <ip>`
  - `!rekap`
  - `!vpatch <nginx|apache|nodejs>`
  - `!token`
  - `!mt on`, `!otp <kode>`, `!mt off`
- Untuk Telegram, alias slash juga aktif, misalnya `/menu`, `/ai`, `/sysinfo`.
- FIM, IPS, honey-token, dan alert admin sudah bisa kirim notifikasi ke platform aktif.

## Quick start
```bash
unzip CyberLex-custom-v2.zip
cd CyberLex
chmod +x installer.sh
sudo ./installer.sh
```

## File penting
- Direktori app: `/opt/cyberlex`
- Env file: `/opt/cyberlex/backend/.env`
- Firebase credential: `/opt/cyberlex/backend/firebase-service-account.json`
- Log app: `/opt/cyberlex/backend/logs/`

## API status
```bash
curl http://127.0.0.1:3008/api/status
```

## PM2 commands
```bash
pm2 status
pm2 logs CyberLex --raw
pm2 restart CyberLex
pm2 delete CyberLex
```

## Dokumentasi deploy
Baca file [`deploy.md`](deploy.md) untuk tutorial deploy langkah demi langkah dari nol.
