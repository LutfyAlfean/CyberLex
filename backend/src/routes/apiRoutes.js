const express = require('express');
const { sendAlert } = require('../controllers/alertController');

module.exports = (gateway) => {
    const router = express.Router();
    const platform = (process.env.INTEGRATION_PLATFORM || 'whatsapp').toLowerCase();
    const appName = process.env.APP_NAME || 'CyberLex';

    router.post('/send-alert', sendAlert(gateway));

    router.get('/status', (req, res) => {
        const isConnected = Boolean(gateway?.isReady?.());
        res.json({
            service: `${appName} ${platform} gateway`,
            platform,
            status: isConnected ? 'online' : 'standby'
        });
    });

    return router;
};
