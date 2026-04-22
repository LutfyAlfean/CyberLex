const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    Client,
    GatewayIntentBits,
    Partials
} = require('discord.js');

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function sendDiscordText(channelOrUser, text, extra = {}) {
    const chunks = String(text || '').match(/([\s\S]{1,1800})(?:\n|$|\b)/g) || [String(text || '')];
    let lastMessage = null;
    for (const [index, chunk] of chunks.entries()) {
        const payload = { content: chunk.trim() || chunk };
        if (index === chunks.length - 1 && extra.components) payload.components = extra.components;
        lastMessage = await channelOrUser.send(payload);
    }
    return lastMessage;
}

async function resolveDiscordTarget(client, target) {
    const trimmed = String(target || '').trim();
    if (!trimmed) throw new Error('Target Discord kosong.');
    try { return await client.channels.fetch(trimmed); } catch (_) {}
    return client.users.fetch(trimmed);
}

function mapDiscordAction(actionId) {
    const mapping = {
        menu: '!menu',
        ping: '!ping',
        sysinfo: '!sysinfo',
        cekstatus: '!cekstatus',
        rekap: '!rekap'
    };
    return mapping[actionId] || '!menu';
}

function buildDiscordButtons(menu) {
    return (menu.buttons || []).map((row) => new ActionRowBuilder().addComponents(
        ...row.map((button) => new ButtonBuilder()
            .setCustomId(`cx:${button.id}`)
            .setLabel(button.text.replace(/^[^\p{L}\p{N}]+/u, '').trim() || button.text)
            .setStyle(button.id === 'menu' ? ButtonStyle.Primary : ButtonStyle.Secondary))
    ));
}

function createDiscordGateway({ appName, logger }) {
    let discordClient = null;
    let ready = false;

    return {
        platform: 'discord',
        label: 'Discord',
        get client() {
            return discordClient;
        },
        isReady() {
            return ready;
        },
        async start({ onReady, onMessage, onDisconnect }) {
            const token = process.env.DISCORD_BOT_TOKEN;
            if (!token) throw new Error('DISCORD_BOT_TOKEN belum diisi di file .env.');

            discordClient = new Client({
                intents: [
                    GatewayIntentBits.Guilds,
                    GatewayIntentBits.GuildMessages,
                    GatewayIntentBits.DirectMessages,
                    GatewayIntentBits.MessageContent
                ],
                partials: [Partials.Channel]
            });

            discordClient.once('ready', async () => {
                ready = true;
                logger.info(`${appName} tersambung ke Discord sebagai ${discordClient.user?.tag || 'bot'}.`);
                await onReady?.();
            });

            discordClient.on('error', async (error) => {
                ready = false;
                logger.error(`[DISCORD] Client error: ${error.message}`);
                await onDisconnect?.(error.message);
            });

            discordClient.on('messageCreate', async (message) => {
                if (message.author?.bot) return;
                const text = (message.content || '').trim();
                if (!text) return;
                logger.info(`[INBOX][discord] Dari ${message.author?.id || 'unknown'}: ${text}`);

                const context = {
                    platform: 'discord',
                    senderId: String(message.author?.id || 'unknown'),
                    chatId: String(message.channel?.id || 'unknown'),
                    rawText: text,
                    source: message,
                    supportsInteractiveMenu: true,
                    reply: async (responseText) => sendDiscordText(message.channel, `${message.author} ${responseText}`),
                    replyInteractiveMenu: async (menu) => sendDiscordText(message.channel, `${message.author} ${menu.text}`, {
                        components: buildDiscordButtons(menu)
                    }),
                    indicateProcessing: async (ms = 1000) => {
                        try {
                            await message.channel.sendTyping();
                            await delay(ms);
                        } catch (error) {
                            logger.warn(`[DISCORD] Gagal mengirim typing indicator: ${error.message}`);
                        }
                    },
                    clearProcessing: async () => Promise.resolve()
                };

                await onMessage?.(context);
            });

            discordClient.on('interactionCreate', async (interaction) => {
                if (!interaction.isButton()) return;
                const action = String(interaction.customId || '').replace(/^cx:/, '');
                const commandText = mapDiscordAction(action);
                try {
                    if (!interaction.deferred && !interaction.replied) {
                        await interaction.deferReply({ ephemeral: true });
                    }
                    const context = {
                        platform: 'discord',
                        senderId: String(interaction.user?.id || 'unknown'),
                        chatId: String(interaction.channel?.id || 'unknown'),
                        rawText: commandText,
                        source: interaction,
                        supportsInteractiveMenu: true,
                        reply: async (responseText) => interaction.followUp({ content: responseText, ephemeral: true }),
                        replyInteractiveMenu: async (menu) => interaction.followUp({
                            content: menu.text,
                            components: buildDiscordButtons(menu),
                            ephemeral: true
                        }),
                        indicateProcessing: async () => Promise.resolve(),
                        clearProcessing: async () => Promise.resolve()
                    };
                    await onMessage?.(context);
                } catch (error) {
                    logger.error(`[DISCORD] Interaction error: ${error.message}`);
                    if (!interaction.replied && !interaction.deferred) {
                        await interaction.reply({ content: `❌ ${error.message}`, ephemeral: true }).catch(() => null);
                    }
                }
            });

            await discordClient.login(token);
        },
        async sendTextToTarget(target, text) {
            if (!discordClient) throw new Error('Discord client belum diinisialisasi.');
            const destination = await resolveDiscordTarget(discordClient, target);
            return sendDiscordText(destination, text);
        },
        async sendAdminAlert(text) {
            const target = process.env.DISCORD_CHANNEL_ID || process.env.DISCORD_ADMIN_ID;
            if (!target) throw new Error('DISCORD_CHANNEL_ID atau DISCORD_ADMIN_ID belum diatur.');
            return this.sendTextToTarget(target, `🚨 **Realtime Alert**\n\n${text}`);
        },
        async sendAdminPrivate(text) {
            const target = process.env.DISCORD_ADMIN_ID || process.env.DISCORD_CHANNEL_ID;
            if (!target) throw new Error('DISCORD_ADMIN_ID atau DISCORD_CHANNEL_ID belum diatur.');
            return this.sendTextToTarget(target, text);
        },
        async destroy() {
            ready = false;
            if (discordClient) await discordClient.destroy();
        }
    };
}

module.exports = { createDiscordGateway };
