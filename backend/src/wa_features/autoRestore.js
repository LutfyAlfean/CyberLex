const fs = require('fs');
const path = require('path');
const chokidar = require('chokidar');
const logger = require('../utils/logger');

const PROTECTED_DIR = process.env.PROTECTED_DIR || '/var/www/html';
const BACKUP_DIR = process.env.BACKUP_DIR || '/root/backup_vault';

let isRestoring = false;
let isMaintenance = false;
let pendingOTP = null;
let otpTimeout = null;
let platformGateway = null;
let watcherStarted = false;

const sendAlert = async (gateway, type, file, action) => {
    if (!gateway) return;

    const alertMsg = `
🛡️ *CYBERLEX AUTO-RESTORE AKTIF* 🛡️
⚠️ *Deteksi Perubahan Ilegal!*

📂 *File:* \`${file}\`
🚨 *Kejadian:* ${type}
✅ *Tindakan Bot:* ${action}

_Sistem telah mengembalikan file ke kondisi aman._`.trim();

    try {
        await gateway.sendAdminAlert(alertMsg);
    } catch (error) {
        logger.error(`[FIM] Gagal kirim alert perubahan file: ${error.message}`);
    }
};

const createInitialBackup = () => {
    if (!fs.existsSync(PROTECTED_DIR)) return false;

    if (!fs.existsSync(BACKUP_DIR)) {
        logger.info(`[FIM] Membuat brankas backup baru di ${BACKUP_DIR}...`);
        fs.cpSync(PROTECTED_DIR, BACKUP_DIR, { recursive: true });
    }
    return true;
};

const requestMaintenance = async (msg) => {
    if (!platformGateway) {
        return msg.reply('⚠️ *Sistem Error:* Gateway integrasi belum siap.');
    }

    pendingOTP = Math.floor(100000 + Math.random() * 900000).toString();

    const otpSecretMsg = `
🔐 *SECURITY ALERT: 2FA REQUIRED* 🔐
Seseorang mencoba mematikan perisai FIM (Mode Maintenance).

🔑 *Kode OTP:* \`${pendingOTP}\`

Balas dengan perintah berikut untuk mengonfirmasi:
\`!otp ${pendingOTP}\`

_Kode ini bersifat rahasia dan akan hangus dalam 3 menit._`.trim();

    try {
        await platformGateway.sendAdminPrivate(otpSecretMsg);
        logger.info('[FIM] OTP 2FA Maintenance dikirim secara privat ke admin.');
        await msg.reply('🔒 *Akses 2FA Aktif:* Kode OTP rahasia telah dikirim ke akun admin. Minta admin memasukkan kode tersebut untuk melanjutkan.');
    } catch (err) {
        logger.error(`[FIM] Gagal mengirim OTP privat: ${err.message}`);
        return msg.reply('❌ *Gagal mengirim OTP.* Periksa konfigurasi admin di file .env.');
    }

    if (otpTimeout) clearTimeout(otpTimeout);
    otpTimeout = setTimeout(async () => {
        pendingOTP = null;
        try {
            await platformGateway.sendAdminPrivate('⏳ *Sesi OTP Kedaluwarsa.* Permintaan Mode Maintenance dibatalkan secara otomatis.');
        } catch (_) {}
        logger.warn('[FIM] Sesi OTP 2FA kedaluwarsa.');
    }, 3 * 60 * 1000);
};

const verifyMaintenanceOTP = async (msg, userOtp) => {
    if (!pendingOTP) {
        return msg.reply('⚠️ *Sesi Invalid:* Tidak ada permintaan Maintenance yang aktif atau OTP sudah hangus. Silakan ketik `!mt on` lagi.');
    }

    if (userOtp === pendingOTP) {
        clearTimeout(otpTimeout);
        pendingOTP = null;
        await handleMaintenance(msg, true);
    } else {
        logger.warn('[SECURITY] Upaya 2FA Maintenance gagal! OTP yang dimasukkan salah.');
        msg.reply('❌ *OTP SALAH!* Akses ditolak. Tameng FIM tetap menyala.');
    }
};

const handleMaintenance = async (msg, status) => {
    isMaintenance = status;

    if (status) {
        logger.info('[FIM] Mode Maintenance DIAKTIFKAN melalui otentikasi 2FA.');
        await msg.reply('🛠️ *MODE MAINTENANCE AKTIF*\n\nOtentikasi berhasil! Sistem FIM & Auto-Restore ditangguhkan (PAUSED). Anda bebas mengedit, mengunggah, atau menghapus file di server saat ini tanpa diganggu bot.');
        return;
    }

    logger.info('[FIM] Mode Maintenance DINONAKTIFKAN. Memperbarui brankas backup...');
    await msg.reply('⏳ *Menyimpan Perubahan Anda...*\nSistem sedang menyalin kode terbaru Anda ke brankas rahasia...');

    try {
        fs.rmSync(BACKUP_DIR, { recursive: true, force: true });
        fs.cpSync(PROTECTED_DIR, BACKUP_DIR, { recursive: true });
        await msg.reply('🛡️ *MODE MAINTENANCE NONAKTIF*\n\nBrankas Backup berhasil diperbarui dengan kode terbaru Anda. Sistem FIM kembali aktif menjaga server 24/7!');
    } catch (err) {
        logger.error(`[FIM] Gagal update brankas: ${err.message}`);
        await msg.reply(`❌ *Gagal memperbarui brankas:* ${err.message}`);
    }
};

const startFIM = (gateway) => {
    if (watcherStarted) return;
    platformGateway = gateway;

    if (!createInitialBackup()) {
        logger.warn(`[FIM] PROTECTED_DIR tidak ditemukan: ${PROTECTED_DIR}. Modul FIM dilewati.`);
        return;
    }

    watcherStarted = true;

    const watcher = chokidar.watch(PROTECTED_DIR, {
        ignored: /(^|[\/\\])\../,
        persistent: true,
        ignoreInitial: true
    });

    watcher
        .on('add', async (filePath) => {
            if (isRestoring || isMaintenance) return;
            isRestoring = true;

            try {
                fs.unlinkSync(filePath);
                await sendAlert(gateway, 'Penyusupan File Baru', filePath, 'Menghapus file ilegal');
            } catch (_) {}

            setTimeout(() => { isRestoring = false; }, 1000);
        })
        .on('change', async (filePath) => {
            if (isRestoring || isMaintenance) return;
            isRestoring = true;

            try {
                const relativePath = path.relative(PROTECTED_DIR, filePath);
                const backupFilePath = path.join(BACKUP_DIR, relativePath);

                if (fs.existsSync(backupFilePath)) {
                    fs.copyFileSync(backupFilePath, filePath);
                    await sendAlert(gateway, 'Modifikasi Ilegal (Deface/Inject)', filePath, 'Menimpa (Restore) dari Backup');
                }
            } catch (_) {}

            setTimeout(() => { isRestoring = false; }, 1000);
        })
        .on('unlink', async (filePath) => {
            if (isRestoring || isMaintenance) return;
            isRestoring = true;

            try {
                const relativePath = path.relative(PROTECTED_DIR, filePath);
                const backupFilePath = path.join(BACKUP_DIR, relativePath);

                if (fs.existsSync(backupFilePath)) {
                    fs.copyFileSync(backupFilePath, filePath);
                    await sendAlert(gateway, 'Penghapusan File Ilegal', filePath, 'Memulihkan file dari Backup');
                }
            } catch (_) {}

            setTimeout(() => { isRestoring = false; }, 1000);
        });
};

module.exports = { startFIM, handleMaintenance, requestMaintenance, verifyMaintenanceOTP };
