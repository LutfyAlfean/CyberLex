# 🛡️ CyberLex Gateway

CyberLex adalah gateway keamanan multi-platform yang mendukung **WhatsApp**, **Telegram**, dan **Discord** dalam satu backend.

## Highlight
- Nama proyek direbrand penuh menjadi **CyberLex**.
- `installer.sh` interaktif dan otomatis membuat `.env`.
- Bisa jalan **single platform** atau **multi platform sekaligus**.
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
- Telegram dan Discord mendukung panel tombol interaktif.
- WhatsApp memakai tombol interaktif bila library mendukung, dan otomatis fallback ke menu teks bila tombol tidak tersedia.
- FIM, IPS, honey-token, dan alert admin bisa broadcast ke semua platform yang aktif.

## Quick start
```bash
unzip CyberLex-main.zip
cd CyberLex-main
chmod +x installer.sh
sudo ./installer.sh
```

## File penting
- Direktori app: `/opt/cyberlex`
- Env file: `/opt/cyberlex/backend/.env`
- Contoh env: `backend/.env.example`
- Firebase credential: `/opt/cyberlex/backend/firebase-service-account.json`
- PM2 config: `/opt/cyberlex/backend/ecosystem.config.cjs`
- Log app: `/opt/cyberlex/backend/logs/`

## API status
```bash
curl http://127.0.0.1:3008/api/status
```

## PM2 commands
```bash
pm2 status
pm2 logs CyberLex --raw
pm2 restart CyberLex --update-env
pm2 delete CyberLex
```

## Dokumentasi deploy
Baca file [`deploy.md`](deploy.md) untuk tutorial deploy langkah demi langkah, cara ambil ID Telegram/Discord, setup Firebase, dan isi `.env`.
