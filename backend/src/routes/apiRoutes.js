const express = require('express');
const { sendAlert } = require('../controllers/alertController');

module.exports = (gateway) => {
    const router = express.Router();
    const appName = process.env.APP_NAME || 'CyberLex';

    router.post('/send-alert', sendAlert(gateway));

    router.get('/status', (req, res) => {
        const platforms = gateway?.getStatus?.() || [];
        const enabledPlatforms = gateway?.getEnabledPlatforms?.() || [];
        res.json({
            service: `${appName} gateway`,
            platform_mode: enabledPlatforms.length > 1 ? 'multi' : (enabledPlatforms[0] || 'standby'),
            status: gateway?.isReady?.() ? 'online' : 'standby',
            enabled_platforms: enabledPlatforms,
            platforms
        });
    });

    return router;
};

