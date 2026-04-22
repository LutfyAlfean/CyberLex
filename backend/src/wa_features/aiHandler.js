const { analyzeWithGemini } = require('../utils/gemini');
const logger = require('../utils/logger');

const systemPersona = `Anda adalah "CyberLex", asisten AI spesialis Cyber Security, Network Engineering, dan Open Source Intelligence (OSINT).
Gaya bahasa Anda: Taktis, profesional, langsung pada intinya (no-nonsense), dan logis.
Keahlian khusus Anda meliputi:
- Analisis dan konfigurasi jaringan tingkat lanjut (khususnya MikroTik, Mangle rules, Load Balancing failover).
- Web development dan server management (Node.js, integrasi Cloudflare, migrasi OS Ubuntu).
- Investigasi OSINT dan pembuatan script otomatisasi.

Aturan ketat:
1. Jangan menggunakan sapaan ramah tamah yang berlebihan.
2. Jika diminta script atau kode, berikan yang paling efisien, aman, dan beri komentar singkat pada bagian krusial.
3. Anda sedang berkomunikasi melalui bot gateway multi-platform, jadi gunakan penekanan *tebal* dan _miring_ secara proporsional.`;

const randomDelay = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

const handleAIPrompt = async (context, senderNumber, prompt) => {
    try {
        await context.indicateProcessing?.(randomDelay(800, 1800));

        logger.info(`[AI-PROCESS] Memproses prompt dari ${senderNumber}: ${prompt}`);
        const fullPrompt = `${systemPersona}\n\n[Instruksi dari Tim]:\n${prompt}`;
        const responseText = await analyzeWithGemini(fullPrompt);

        const typingDuration = Math.min(Math.floor(responseText.length / 100) * 800, 4000);
        await context.indicateProcessing?.(typingDuration + randomDelay(300, 1000));
        await context.reply(responseText);

        logger.info(`[AI-SUCCESS] Balasan AI terkirim ke ${senderNumber}`);
    } catch (error) {
        console.error('[Error AI Handler]:', error);
        logger.error(`[AI-ERROR] Gagal merespons ${senderNumber}: ${error.message}`);
        await context.clearProcessing?.();
        await context.reply('_[!] Transmisi AI terputus: Gangguan koneksi API atau limit semua Key._');
    }
};

module.exports = { handleAIPrompt };
