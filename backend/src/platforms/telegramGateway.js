const TelegramBot = require('node-telegram-bot-api');

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function sendMessageSafe(bot, chatId, text, options = {}) {
    try {
        return await bot.sendMessage(chatId, text, { parse_mode: 'Markdown', ...options });
    } catch (error) {
        return bot.sendMessage(chatId, text, options);
    }
}

function mapTelegramAction(actionId) {
    const mapping = {
        menu: '!menu',
        ping: '!ping',
        sysinfo: '!sysinfo',
        cekstatus: '!cekstatus',
        rekap: '!rekap'
    };
    return mapping[actionId] || '!menu';
}

function buildKeyboard(menu) {
    return {
        reply_markup: {
            inline_keyboard: (menu.buttons || []).map((row) => row.map((button) => ({
                text: button.text,
                callback_data: `cx:${button.id}`
            })))
        }
    };
}

function createTelegramGateway({ appName, logger }) {
    let bot = null;
    let ready = false;

    return {
        platform: 'telegram',
        label: 'Telegram',
        get client() {
            return bot;
        },
        isReady() {
            return ready;
        },
        async start({ onReady, onMessage, onDisconnect }) {
            const token = process.env.TELEGRAM_BOT_TOKEN;
            if (!token) throw new Error('TELEGRAM_BOT_TOKEN belum diisi di file .env.');

            bot = new TelegramBot(token, { polling: true });

            bot.on('polling_error', async (error) => {
                ready = false;
                logger.error(`[TELEGRAM] Polling error: ${error.message}`);
                await onDisconnect?.(error.message);
            });

            bot.on('message', async (message) => {
                const text = (message.text || '').trim();
                if (!text || message.from?.is_bot) return;
                const senderId = String(message.from?.id || 'unknown');
                logger.info(`[INBOX][telegram] Dari ${senderId}: ${text}`);

                const context = {
                    platform: 'telegram',
                    senderId,
                    chatId: String(message.chat.id),
                    rawText: text,
                    source: message,
                    supportsInteractiveMenu: true,
                    reply: async (responseText) => sendMessageSafe(bot, message.chat.id, responseText),
                    replyInteractiveMenu: async (menu) => sendMessageSafe(bot, message.chat.id, menu.text, buildKeyboard(menu)),
                    indicateProcessing: async (ms = 1000) => {
                        try {
                            await bot.sendChatAction(message.chat.id, 'typing');
                            await delay(ms);
                        } catch (error) {
                            logger.warn(`[TELEGRAM] Gagal mengirim typing action: ${error.message}`);
                        }
                    },
                    clearProcessing: async () => Promise.resolve()
                };

                await onMessage?.(context);
            });

            bot.on('callback_query', async (query) => {
                const action = String(query.data || '').replace(/^cx:/, '');
                const commandText = mapTelegramAction(action);
                try {
                    await bot.answerCallbackQuery(query.id, { text: `Menjalankan ${commandText}` });
                } catch (_) {}

                const context = {
                    platform: 'telegram',
                    senderId: String(query.from?.id || 'unknown'),
                    chatId: String(query.message?.chat?.id || 'unknown'),
                    rawText: commandText,
                    source: query,
                    supportsInteractiveMenu: true,
                    reply: async (responseText) => sendMessageSafe(bot, query.message.chat.id, responseText),
                    replyInteractiveMenu: async (menu) => sendMessageSafe(bot, query.message.chat.id, menu.text, buildKeyboard(menu)),
                    indicateProcessing: async (ms = 500) => {
                        try {
                            await bot.sendChatAction(query.message.chat.id, 'typing');
                            await delay(ms);
                        } catch (error) {
                            logger.warn(`[TELEGRAM] Gagal mengirim typing action: ${error.message}`);
                        }
                    },
                    clearProcessing: async () => Promise.resolve()
                };

                await onMessage?.(context);
            });

            await bot.setMyCommands([
                { command: 'start', description: `Mulai ${appName}` },
                { command: 'menu', description: `Tampilkan menu ${appName}` },
                { command: 'help', description: 'Bantuan perintah' },
                { command: 'ai', description: 'Konsultasi AI' },
                { command: 'lapor', description: 'Kirim laporan ke database' },
                { command: 'cekstatus', description: 'Cek status laporan' },
                { command: 'sysinfo', description: 'Lihat status sistem' },
                { command: 'scan', description: 'Scan host dengan Nmap' },
                { command: 'ban', description: 'Blacklist IP lewat firewall' },
                { command: 'rekap', description: 'Lihat daftar blacklist' },
                { command: 'vpatch', description: 'Deploy virtual patch' },
                { command: 'token', description: 'Deploy honey-token' },
                { command: 'ping', description: 'Tes respon bot' }
            ]).catch((error) => logger.warn(`[TELEGRAM] Gagal set commands: ${error.message}`));

            await bot.getMe();
            ready = true;
            logger.info(`${appName} tersambung ke Telegram.`);
            await onReady?.();
        },
        async sendTextToTarget(target, text) {
            if (!bot) throw new Error('Telegram bot belum diinisialisasi.');
            return sendMessageSafe(bot, target, text);
        },
        async sendAdminAlert(text) {
            const target = process.env.TELEGRAM_CHAT_ID || process.env.TELEGRAM_ADMIN_ID;
            if (!target) throw new Error('TELEGRAM_CHAT_ID atau TELEGRAM_ADMIN_ID belum diatur.');
            return this.sendTextToTarget(target, `🚨 *Realtime Alert*\n\n${text}`);
        },
        async sendAdminPrivate(text) {
            const target = process.env.TELEGRAM_ADMIN_ID || process.env.TELEGRAM_CHAT_ID;
            if (!target) throw new Error('TELEGRAM_ADMIN_ID atau TELEGRAM_CHAT_ID belum diatur.');
            return this.sendTextToTarget(target, text);
        },
        async destroy() {
            ready = false;
            if (bot) await bot.stopPolling();
        }
    };
}

module.exports = { createTelegramGateway };
