const TRUE_VALUES = new Set(["1", "true", "yes", "y", "on"]);
const SUPPORTED_PLATFORMS = ["whatsapp", "telegram", "discord"];

function isTrue(value) {
    return TRUE_VALUES.has(String(value || "").trim().toLowerCase());
}

function normalizePlatform(value) {
    const normalized = String(value || "").trim().toLowerCase();
    return SUPPORTED_PLATFORMS.includes(normalized) ? normalized : "";
}

function getEnabledPlatformFlags() {
    return {
        whatsapp: isTrue(process.env.ENABLE_WHATSAPP),
        telegram: isTrue(process.env.ENABLE_TELEGRAM),
        discord: isTrue(process.env.ENABLE_DISCORD)
    };
}

function getEnabledPlatforms() {
    const flags = getEnabledPlatformFlags();
    const explicitEnabled = SUPPORTED_PLATFORMS.filter((platform) => flags[platform]);
    if (explicitEnabled.length > 0) {
        return explicitEnabled;
    }

    const legacyPlatform = normalizePlatform(process.env.INTEGRATION_PLATFORM);
    return legacyPlatform ? [legacyPlatform] : [];
}

function getPrimaryPlatform(enabledPlatforms = getEnabledPlatforms()) {
    const preferred = normalizePlatform(process.env.INTEGRATION_PLATFORM);
    if (preferred && enabledPlatforms.includes(preferred)) {
        return preferred;
    }

    return enabledPlatforms[0] || null;
}

module.exports = {
    isTrue,
    normalizePlatform,
    getEnabledPlatformFlags,
    getEnabledPlatforms,
    getPrimaryPlatform,
    SUPPORTED_PLATFORMS
};

