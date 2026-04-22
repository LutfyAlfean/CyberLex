require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');

const logger = require('./utils/logger');
const wafMiddleware = require('./wa_features/wafMiddleware');
const apiRoutes = require('./routes/apiRoutes');
const { startIPS } = require('./wa_features/logWatcher');
const { startFIM } = require('./wa_features/autoRestore');
const { handleHoneyTokenTrigger } = require('./wa_features/honeyToken');
const { routeMessage } = require('./commandRouter');
const { createGateway } = require('./platforms');

const app = express();
const APP_NAME = process.env.APP_NAME || 'CyberLex';
const PORT = process.env.PORT || 3000;
const INTEGRATION_PLATFORM = (process.env.INTEGRATION_PLATFORM || 'whatsapp').toLowerCase();
const STATUS_LABEL = process.env.INTEGRATION_LABEL || INTEGRATION_PLATFORM;

app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(wafMiddleware);

const gateway = createGateway({
    platform: INTEGRATION_PLATFORM,
    appName: APP_NAME,
    logger
});

let backgroundModulesStarted = false;

async function bootBackgroundModules() {
    if (backgroundModulesStarted) return;
    backgroundModulesStarted = true;

    startIPS(gateway);
    startFIM(gateway);

    const msg = `${APP_NAME} is ONLINE! Sistem pertahanan berlapis diaktifkan pada ${STATUS_LABEL}.`;
    console.log(`\n[+] ${msg}`);
    logger.info(msg);
}

const cleanShutdown = async (signal) => {
    logger.info(`[SYSTEM] Sinyal ${signal}. Mematikan semua engine secara aman...`);
    try {
        await gateway.destroy?.();
        console.log('[+] Gateway berhasil dihentikan.');
    } catch (err) {
        console.error('[!] Gagal shutdown bersih:', err.message);
    } finally {
        process.exit(0);
    }
};

process.on('SIGINT', () => cleanShutdown('SIGINT'));
process.on('SIGTERM', () => cleanShutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
    logger.error(`[FATAL] Unhandled Rejection: ${reason}`);
});

app.get('/assets/css/theme-dark-cache.css', async (req, res) => {
    if (gateway?.isReady?.()) {
        handleHoneyTokenTrigger(gateway, req);
    }
    res.set('Content-Type', 'text/css');
    res.send('/* Theme Cache Initialized - CyberLex */');
});

app.use('/api', apiRoutes(gateway));

app.listen(PORT, () => {
    const startMsg = `${APP_NAME} API & WAF engine running on port ${PORT} [${STATUS_LABEL}]`;
    console.log(`\n[+] ${startMsg}`);
    logger.info(startMsg);
});

(async () => {
    try {
        await gateway.start({
            onReady: bootBackgroundModules,
            onDisconnect: async (reason) => {
                logger.warn(`[BOOT] Gateway ${STATUS_LABEL} terputus: ${reason}`);
            },
            onMessage: async (context) => routeMessage(context, {
                appName: APP_NAME,
                platformLabel: STATUS_LABEL,
                port: PORT
            })
        });
    } catch (err) {
        logger.error(`[FATAL] Gagal start ${STATUS_LABEL} gateway: ${err.message}`);
        process.exit(1);
    }
})();
