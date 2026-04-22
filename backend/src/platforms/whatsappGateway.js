
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function normalizeTarget(target) {
    const value = String(target || '').trim();
    if (!value) return '';
    if (value.includes('@')) return value;
    return `${value.replace(/\D/g, '')}@c.us`;
}

function loadWhatsAppDeps() {
    try {
        const qrcode = require('qrcode-terminal');
        const { Client, LocalAuth } = require('whatsapp-web.js');
        return { qrcode, Client, LocalAuth };
    } catch (error) {
        throw new Error(
            'Dependency WhatsApp belum terpasang. Jalankan installer dan pilih integrasi WhatsApp, atau install ulang backend tanpa --omit=optional.'
        );
    }
}

function createWhatsAppGateway({ appName, logger }) {
    let client = null;
    let ready = false;

    return {
        platform: 'whatsapp',
        label: 'WhatsApp',
        get client() {
            return client;
        },
        isReady() {
            return ready;
        },
        async start({ onReady, onMessage, onDisconnect }) {
            const { qrcode, Client, LocalAuth } = loadWhatsAppDeps();
            const puppeteerOptions = {
                headless: true,
                handleSIGINT: false,
                args: [
                    '--no-sandbox',
                    '--disable-setuid-sandbox',
                    '--disable-dev-shm-usage',
                    '--disable-accelerated-2d-canvas',
                    '--no-first-run',
                    '--no-zygote',
                    '--disable-gpu',
                    '--js-flags="--max-old-space-size=512"'
                ]
            };

            if (process.env.PUPPETEER_EXECUTABLE_PATH) {
                puppeteerOptions.executablePath = process.env.PUPPETEER_EXECUTABLE_PATH;
            }

            client = new Client({
                authStrategy: new LocalAuth({ clientId: process.env.WHATSAPP_SESSION_NAME || 'cyberlex-session' }),
                puppeteer: puppeteerOptions
            });

            client.on('qr', (qr) => {
                console.log('\n[!] AUTHENTICATION REQUIRED. SCAN QR CODE DI BAWAH:');
                qrcode.generate(qr, { small: true });
            });

            client.on('ready', async () => {
                ready = true;
                const msg = `${appName} tersambung ke WhatsApp.`;
                logger.info(msg);
                await onReady?.();
            });

            client.on('auth_failure', (msg) => {
                ready = false;
                logger.error(`AUTH FAILURE: ${msg}`);
            });

            client.on('disconnected', async (reason) => {
                ready = false;
                logger.warn(`WARNING: WhatsApp client terputus. Alasan: ${reason}`);
                await onDisconnect?.(reason);
            });

            client.on('message', async (msg) => {
                const text = msg.body ? msg.body.trim() : '';
                if (!text) return;

                const senderId = msg.from.replace(/@c\.us$|@g\.us$/g, '');
                logger.info(`[INBOX][whatsapp] Dari ${senderId}: ${text}`);

                const context = {
                    platform: 'whatsapp',
                    senderId,
                    chatId: msg.from,
                    rawText: text,
                    source: msg,
                    reply: async (responseText) => msg.reply(responseText),
                    indicateProcessing: async (ms = 1200) => {
                        try {
                            const chat = await msg.getChat();
                            await chat.sendSeen();
                            await delay(500);
                            await chat.sendStateTyping();
                            await delay(ms);
                            await chat.clearState();
                        } catch (error) {
                            logger.warn(`[WA] Gagal mengirim indikator typing: ${error.message}`);
                        }
                    },
                    clearProcessing: async () => {
                        try {
                            const chat = await msg.getChat();
                            await chat.clearState();
                        } catch (error) {
                            logger.warn(`[WA] Gagal membersihkan indikator typing: ${error.message}`);
                        }
                    }
                };

                await onMessage?.(context);
            });

            await client.initialize();
        },
        async sendTextToTarget(target, text) {
            if (!client) throw new Error('WhatsApp client belum diinisialisasi.');
            const chatId = normalizeTarget(target);
            if (!chatId) throw new Error('Target WhatsApp tidak valid.');
            return client.sendMessage(chatId, text);
        },
        async sendAdminAlert(text) {
            const adminNumber = process.env.ADMIN_NUMBER;
            if (!adminNumber) throw new Error('ADMIN_NUMBER belum diatur.');
            return this.sendTextToTarget(adminNumber, text);
        },
        async sendAdminPrivate(text) {
            return this.sendAdminAlert(text);
        },
        async destroy() {
            if (client) {
                await client.destroy();
            }
            ready = false;
        }
    };
}

module.exports = { createWhatsAppGateway };
