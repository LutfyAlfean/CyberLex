const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function normalizeTarget(target) {
    const value = String(target || '').trim();
    if (!value) return '';
    if (value.includes('@')) return value;
    return `${value.replace(/\D/g, '')}@c.us`;
}

function mapWhatsAppAction(actionId) {
    const normalized = String(actionId || '').replace(/^cx:/, '').trim();
    const mapping = {
        menu: '!menu',
        ping: '!ping',
        sysinfo: '!sysinfo',
        cekstatus: '!cekstatus',
        rekap: '!rekap'
    };
    return mapping[normalized] || '!menu';
}

function getWhatsAppCommandText(msg) {
    const actionId = msg?.selectedButtonId || msg?.selectedRowId || msg?.selectedId || '';
    if (actionId) {
        return mapWhatsAppAction(actionId);
    }
    return (msg?.body || '').trim();
}

function buildFallbackMenuText(menu) {
    const lines = [menu.text || 'Panel cepat CyberLex'];
    for (const row of menu.buttons || []) {
        for (const button of row) {
            lines.push(`• ${button.text} → ketik ${mapWhatsAppAction(button.id)}`);
        }
    }
    return lines.join('\n');
}

function loadWhatsAppDeps() {
    try {
        const qrcode = require('qrcode-terminal');
        const wa = require('whatsapp-web.js');
        return {
            qrcode,
            Client: wa.Client,
            LocalAuth: wa.LocalAuth,
            Buttons: wa.Buttons,
            List: wa.List
        };
    } catch (error) {
        throw new Error(
            'Dependency WhatsApp belum terpasang. Jalankan installer dan aktifkan WhatsApp, atau install ulang backend tanpa --omit=optional.'
        );
    }
}

function createWhatsAppGateway({ appName, logger }) {
    let client = null;
    let ready = false;
    let Buttons = null;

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
            const loaded = loadWhatsAppDeps();
            const { qrcode, Client, LocalAuth } = loaded;
            Buttons = loaded.Buttons || null;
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
                const text = getWhatsAppCommandText(msg);
                if (!text) return;

                const senderId = String((msg.author || msg.from || '').replace(/@c\.us$|@g\.us$/g, '')) || 'unknown';
                logger.info(`[INBOX][whatsapp] Dari ${senderId}: ${text}`);

                const context = {
                    platform: 'whatsapp',
                    senderId,
                    chatId: msg.from,
                    rawText: text,
                    source: msg,
                    supportsInteractiveMenu: true,
                    reply: async (responseText) => msg.reply(responseText),
                    replyInteractiveMenu: async (menu) => {
                        const fallbackText = buildFallbackMenuText(menu);
                        if (!Buttons) {
                            return client.sendMessage(msg.from, fallbackText);
                        }

                        try {
                            const flatButtons = (menu.buttons || [])
                                .flat()
                                .slice(0, 3)
                                .map((button) => ({ body: String(button.text || '').slice(0, 20), id: `cx:${button.id}` }));

                            if (flatButtons.length === 0) {
                                return client.sendMessage(msg.from, fallbackText);
                            }

                            const buttonPayload = new Buttons(menu.text, flatButtons, appName, 'CyberLex Quick Panel');
                            return client.sendMessage(msg.from, buttonPayload);
                        } catch (error) {
                            logger.warn(`[WA] Gagal mengirim tombol interaktif, fallback ke teks: ${error.message}`);
                            return client.sendMessage(msg.from, fallbackText);
                        }
                    },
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

