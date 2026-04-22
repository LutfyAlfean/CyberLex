
function createGateway({ platform, appName, logger }) {
    switch ((platform || 'whatsapp').toLowerCase()) {
        case 'telegram':
            return require('./telegramGateway').createTelegramGateway({ appName, logger });
        case 'discord':
            return require('./discordGateway').createDiscordGateway({ appName, logger });
        case 'whatsapp':
        default:
            return require('./whatsappGateway').createWhatsAppGateway({ appName, logger });
    }
}

module.exports = { createGateway };
