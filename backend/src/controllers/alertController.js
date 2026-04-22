const db = require('../config/firebase');
const admin = require('firebase-admin');
const { formatPhoneNumber } = require('../utils/formatter');
const logger = require('../utils/logger');

const pickTarget = (integrationPlatform, payload) => {
    if (integrationPlatform === 'whatsapp') {
        return payload.number ? formatPhoneNumber(payload.number) : '';
    }

    return payload.target || payload.chatId || payload.channelId || payload.userId || '';
};

const sendAlert = (gateway) => async (req, res) => {
    const { number, alertLevel, message } = req.body;
    const integrationPlatform = (process.env.INTEGRATION_PLATFORM || 'whatsapp').toLowerCase();
    const target = pickTarget(integrationPlatform, req.body);

    if (!target || !message) {
        logger.warn('[API-ALERT] Pengiriman ditolak: target/number atau message kosong.');
        return res.status(400).json({ status: 'error', message: 'Parameter target (atau number) dan message wajib diisi.' });
    }

    if (!gateway?.isReady?.()) {
        const reason = `Integrasi ${integrationPlatform} belum siap atau belum terhubung.`;
        logger.warn(`[API-ALERT] ${reason}`);
        return res.status(503).json({ status: 'unavailable', message: reason });
    }

    try {
        const level = alertLevel || 'INFO';
        const channelLabel = integrationPlatform.toUpperCase();
        const outboundMessage = `*[🚨 CYBERLEX ALERT: ${level} | ${channelLabel}]*\n\n${message}`;

        await gateway.sendTextToTarget(target, outboundMessage);
        await db.collection('alert_history').add({
            target,
            level,
            message,
            integrationPlatform,
            timestamp: admin.firestore.FieldValue.serverTimestamp()
        });

        logger.info(`[API-ALERT] TERKIRIM ke ${target} | Level: ${level} | Pesan: ${message}`);
        return res.status(200).json({ status: 'success', message: 'Alert terkirim dan tercatat.' });
    } catch (error) {
        logger.error(`[API-ALERT] SISTEM ERROR saat kirim ke ${target}: ${error.message}`);
        return res.status(500).json({ status: 'error', message: 'Gagal memproses alert', error: error.message });
    }
};

module.exports = { sendAlert };
