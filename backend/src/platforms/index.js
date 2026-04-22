const { getEnabledPlatforms, getPrimaryPlatform, normalizePlatform } = require('../config/env');

const gatewayFactories = {
    whatsapp: ({ appName, logger }) => require('./whatsappGateway').createWhatsAppGateway({ appName, logger }),
    telegram: ({ appName, logger }) => require('./telegramGateway').createTelegramGateway({ appName, logger }),
    discord: ({ appName, logger }) => require('./discordGateway').createDiscordGateway({ appName, logger })
};

function createGateway({ platform, appName, logger }) {
    const normalizedPlatform = normalizePlatform(platform || '');
    const factory = gatewayFactories[normalizedPlatform] || gatewayFactories.whatsapp;
    return factory({ appName, logger });
}

function createGatewayManager({ appName, logger }) {
    const enabledPlatforms = getEnabledPlatforms();
    const primaryPlatform = getPrimaryPlatform(enabledPlatforms);
    const instances = new Map();
    const states = new Map();

    for (const platform of enabledPlatforms) {
        const gateway = createGateway({ platform, appName, logger });
        instances.set(platform, gateway);
        states.set(platform, {
            platform,
            label: gateway.label || platform,
            enabled: true,
            ready: false,
            lastError: null
        });
    }

    const markState = (platform, nextState = {}) => {
        const currentState = states.get(platform) || { platform, label: platform, enabled: true, ready: false, lastError: null };
        states.set(platform, { ...currentState, ...nextState });
    };

    const resolveTargetGateway = (platformHint) => {
        const requested = normalizePlatform(platformHint);
        if (requested && instances.has(requested)) {
            return instances.get(requested);
        }

        if (primaryPlatform && instances.has(primaryPlatform)) {
            return instances.get(primaryPlatform);
        }

        for (const platform of enabledPlatforms) {
            const gateway = instances.get(platform);
            if (gateway?.isReady?.()) return gateway;
        }

        return enabledPlatforms.length > 0 ? instances.get(enabledPlatforms[0]) : null;
    };

    const broadcast = async (methodName, text, options = {}) => {
        const requested = normalizePlatform(options.platform);
        const candidates = requested
            ? [instances.get(requested)].filter(Boolean)
            : enabledPlatforms.map((platform) => instances.get(platform)).filter(Boolean);

        if (candidates.length === 0) {
            throw new Error('Tidak ada gateway aktif yang dikonfigurasi.');
        }

        const readyGateways = candidates.filter((gateway) => gateway?.isReady?.());
        const targetGateways = readyGateways.length > 0 ? readyGateways : candidates;
        const results = await Promise.allSettled(targetGateways.map((gateway) => gateway[methodName](text)));
        const failed = results.filter((result) => result.status === 'rejected');

        if (failed.length === results.length) {
            throw failed[0].reason || new Error(`Gagal menjalankan ${methodName} ke semua gateway.`);
        }

        return results;
    };

    return {
        platform: enabledPlatforms.length > 1 ? 'multi' : (primaryPlatform || 'standby'),
        label: enabledPlatforms.length > 1 ? 'Multi Platform' : (primaryPlatform || 'Standby'),
        get client() {
            return resolveTargetGateway(primaryPlatform)?.client || null;
        },
        getEnabledPlatforms() {
            return [...enabledPlatforms];
        },
        getPrimaryPlatform() {
            return primaryPlatform;
        },
        getStatus() {
            return enabledPlatforms.map((platform) => ({ ...states.get(platform) }));
        },
        hasEnabledPlatforms() {
            return enabledPlatforms.length > 0;
        },
        isReady(platform) {
            const requested = normalizePlatform(platform);
            if (requested) {
                return Boolean(instances.get(requested)?.isReady?.());
            }
            return enabledPlatforms.some((name) => instances.get(name)?.isReady?.());
        },
        async start({ onMessage, onDisconnect }) {
            if (enabledPlatforms.length === 0) {
                logger.warn('[BOOT] Tidak ada platform yang diaktifkan. API tetap online dalam mode standby. Isi .env lalu aktifkan ENABLE_WHATSAPP/ENABLE_TELEGRAM/ENABLE_DISCORD.');
                return;
            }

            for (const platform of enabledPlatforms) {
                const gateway = instances.get(platform);
                try {
                    await gateway.start({
                        onReady: async () => {
                            markState(platform, { ready: true, lastError: null });
                        },
                        onDisconnect: async (reason) => {
                            markState(platform, { ready: false, lastError: String(reason || 'disconnect') });
                            await onDisconnect?.(platform, reason);
                        },
                        onMessage
                    });
                } catch (error) {
                    markState(platform, { ready: false, lastError: error.message });
                    logger.error(`[BOOT] Gateway ${platform} gagal start: ${error.message}`);
                }
            }
        },
        async sendTextToTarget(target, text, options = {}) {
            const targetValue = typeof target === 'object' && target !== null ? target.target : target;
            const platformHint = options.platform || (typeof target === 'object' && target !== null ? target.platform : '');
            const gateway = resolveTargetGateway(platformHint);
            if (!gateway) {
                throw new Error('Tidak ada gateway yang tersedia untuk mengirim pesan.');
            }
            return gateway.sendTextToTarget(targetValue, text);
        },
        async sendAdminAlert(text, options = {}) {
            return broadcast('sendAdminAlert', text, options);
        },
        async sendAdminPrivate(text, options = {}) {
            return broadcast('sendAdminPrivate', text, options);
        },
        async destroy() {
            await Promise.allSettled(enabledPlatforms.map((platform) => instances.get(platform)?.destroy?.()));
        }
    };
}

module.exports = { createGateway, createGatewayManager };
