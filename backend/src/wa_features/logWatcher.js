const fs = require('fs');
const { Tail } = require('tail');
const { exec } = require('child_process');
const logger = require('../utils/logger');

const attackCache = new Map();
const MAX_ATTEMPTS = 3;
const CACHE_TIMEOUT = 10 * 60 * 1000;
const tails = [];
let started = false;

const patterns = [
    {
        type: 'SSH Brute Force',
        regex: /Failed password for .* from ((?:[0-9]{1,3}\.){3}[0-9]{1,3})/
    },
    {
        type: 'Web Vulnerability Probe',
        regex: /^((?:[0-9]{1,3}\.){3}[0-9]{1,3}).*"(?:GET|POST)\s+\/(?:\.env|wp-admin|phpmyadmin|config)/i
    }
];

const banIP = async (gateway, ip, type) => {
    logger.warn(`[IPS] Memblokir IP ${ip} karena ${type}`);

    exec(`ufw deny from ${ip} comment 'Auto-IPS: ${type}'`, async (err) => {
        if (err) {
            logger.error(`[IPS-ERROR] Gagal blokir IP ${ip}: ${err.message}`);
            return;
        }

        const alertMsg = `
🚨 *CYBERLEX IPS ALERT* 🚨
Sistem mendeteksi dan memblokir serangan aktif!

🎯 *Target:* Server CyberLex
🛑 *IP Diblokir:* \`${ip}\`
🔪 *Tipe Serangan:* ${type}

_Sistem Firewall telah mengisolasi IP ini secara permanen._`.trim();

        try {
            await gateway.sendAdminAlert(alertMsg);
        } catch (error) {
            logger.error(`[IPS-ERROR] Gagal kirim alert IPS: ${error.message}`);
        }
    });
};

const processLogLine = (gateway, line) => {
    for (const { type, regex } of patterns) {
        const match = line.match(regex);
        if (!match) continue;

        const ip = match[1];
        if (ip.startsWith('192.168.') || ip.startsWith('10.') || ip === '127.0.0.1') return;

        const attempts = (attackCache.get(ip) || 0) + 1;
        attackCache.set(ip, attempts);

        logger.info(`[IPS-TRACK] ${ip} mencoba menyerang (${type}) - ${attempts}/${MAX_ATTEMPTS}`);

        if (attempts >= MAX_ATTEMPTS) {
            banIP(gateway, ip, type);
            attackCache.delete(ip);
        }

        setTimeout(() => {
            if (attackCache.has(ip)) attackCache.delete(ip);
        }, CACHE_TIMEOUT);

        break;
    }
};

const startIPS = (gateway) => {
    if (started) return;
    started = true;

    const logFiles = [
        '/var/log/auth.log',
        '/var/log/nginx/access.log',
        '/var/log/apache2/access.log'
    ];

    logger.info('[IPS] Inisialisasi Modul Auto-Block...');

    logFiles.forEach((file) => {
        if (fs.existsSync(file)) {
            const tail = new Tail(file);
            tail.on('line', (data) => processLogLine(gateway, data));
            tail.on('error', (error) => logger.error(`[IPS] Error membaca ${file}: ${error.message}`));
            tails.push(tail);
            console.log(`[+] CyberLex IPS Aktif memantau: ${file}`);
        } else {
            console.log(`[-] File log tidak ada (diabaikan): ${file}`);
        }
    });
};

module.exports = { startIPS };
