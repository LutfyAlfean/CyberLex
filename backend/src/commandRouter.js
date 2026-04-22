const logger = require('./utils/logger');
const { handleAIPrompt } = require('./wa_features/aiHandler');
const { handleReport } = require('./wa_features/reportHandler');
const { handleStatusCheck } = require('./wa_features/statusHandler');
const { handleSystemInfo } = require('./wa_features/systemHandler');
const { handleNetworkScan } = require('./wa_features/scanHandler');
const { handleBanIP, handleRecap } = require('./wa_features/firewallHandler');
const { handleVirtualPatch, deployHoneyToken } = require('./wa_features/virtualPatch');
const { handleMaintenance, requestMaintenance, verifyMaintenanceOTP } = require('./wa_features/autoRestore');

function normalizeText(text) {
    const trimmed = String(text || '').trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('/')) {
        const [command, ...rest] = trimmed.slice(1).split(/\s+/);
        return `!${command.toLowerCase()}${rest.length ? ` ${rest.join(' ')}` : ''}`;
    }
    return trimmed;
}

function buildMenuText({ appName, platformLabel, port }) {
    return `
*🤖 ${appName.toUpperCase()} MENU*
_Status: Shield Active | Platform: ${platformLabel} | Port: ${port}_

📝 *OPERASIONAL:*
• \`!ai <tanya>\` : Konsultasi Tech & OSINT.
• \`!lapor <info>\` : Simpan log ke Database.
• \`!cekstatus\` : Lihat riwayat laporan.

🛡️ *SECURITY & FIREWALL:*
• \`!vpatch <nginx/apache/nodejs>\` : Tanam Perisai WAF.
• \`!token\` : Tanam Ranjau.
• \`!scan <target>\` : Audit Port (Nmap).
• \`!ban <IP>\` : Blacklist IP Manual.
• \`!rekap\` : Lihat Daftar Blacklist.
• \`!mt on/off\` : Mode Perawatan.
• \`!otp <kode>\` : Verifikasi OTP Maintenance.

📊 *MONITORING:*
• \`!sysinfo\` : Cek Resource Server.
• \`!ping\` : Tes koneksi sistem.

_Untuk Telegram, Anda juga bisa memakai format slash seperti /menu atau /ai._
_Gunakan tombol interaktif jika tersedia di platform Anda._

© Copyright ${appName}`.trim();
}

function buildInteractiveMenu() {
    return {
        text: 'Panel cepat CyberLex. Klik tombol di bawah untuk aksi cepat atau kirim command manual untuk fitur lanjutan.',
        buttons: [
            [
                { id: 'ping', text: '🏓 Ping' },
                { id: 'sysinfo', text: '📊 Sysinfo' }
            ],
            [
                { id: 'cekstatus', text: '📁 Cek Status' },
                { id: 'rekap', text: '🛡️ Rekap Firewall' }
            ],
            [
                { id: 'menu', text: '🔄 Refresh Menu' }
            ]
        ]
    };
}

async function sendMenu(context, config) {
    const menu = buildMenuText(config);
    await context.reply(menu);
    if (context.supportsInteractiveMenu) {
        await context.replyInteractiveMenu?.(buildInteractiveMenu());
    }
}

async function executeCommand(context, text, { appName, platformLabel, port }) {
    const senderId = context.senderId;

    if (text === '!menu' || text === '!help' || text === '!start') {
        await sendMenu(context, { appName, platformLabel, port });
    } else if (text.startsWith('!ai ')) {
        await handleAIPrompt(context, senderId, text.substring(4));
    } else if (text.startsWith('!lapor ')) {
        await handleReport(context, senderId, text.substring(7));
    } else if (text === '!cekstatus') {
        await handleStatusCheck(context, senderId);
    } else if (text === '!sysinfo') {
        await handleSystemInfo(context);
    } else if (text.startsWith('!scan ')) {
        await handleNetworkScan(context, text.substring(6).trim());
    } else if (text.startsWith('!ban ')) {
        await handleBanIP(context, text.substring(5).trim());
    } else if (text === '!rekap') {
        await handleRecap(context);
    } else if (text.startsWith('!vpatch ')) {
        await handleVirtualPatch(context, text.substring(8).trim().toLowerCase());
    } else if (text === '!token') {
        await deployHoneyToken(context);
    } else if (text === '!mt on') {
        await requestMaintenance(context);
    } else if (text.startsWith('!otp ')) {
        await verifyMaintenanceOTP(context, text.substring(5).trim());
    } else if (text === '!mt off') {
        await handleMaintenance(context, false);
    } else if (text === '!ping') {
        await context.reply(`🏓 *Pong!* ${appName} aktif dan responsif di ${platformLabel}.`);
    }
}

async function routeMessage(context, { appName, platformLabel, port }) {
    const text = normalizeText(context.rawText);
    if (!text) return;

    try {
        await executeCommand(context, text, { appName, platformLabel, port });
    } catch (err) {
        logger.error(`Error processing message on ${platformLabel}: ${err.message}`);
        await context.reply(`❌ Terjadi error saat memproses perintah: ${err.message}`);
    } finally {
        await context.clearProcessing?.();
    }
}

module.exports = {
    routeMessage,
    normalizeText,
    buildMenuText,
    buildInteractiveMenu,
    executeCommand
};
