const { downloadContentFromMessage } = require('@whiskeysockets/baileys');

async function vsendCommand(sock, chatId, message) {
    try {
        const text = message.message?.conversation ||
                     message.message?.extendedTextMessage?.text ||
                     '';

        const parts = text.trim().split(/\s+/);
        const targetNumber = parts[1] ? parts[1].replace(/[^0-9]/g, '') : null;

        if (!targetNumber) {
            return sock.sendMessage(chatId, {
                text: '❌ *Usage:* Kisi ki voice note par reply karein aur likhein:\n`.vsend 923XXXXXXXXX`'
            }, { quoted: message });
        }

        const ctx = message.message?.extendedTextMessage?.contextInfo;
        const quoted = ctx?.quotedMessage;

        if (!quoted || !quoted.audioMessage) {
            return sock.sendMessage(chatId, {
                text: '❌ Kisi ki *voice note* par reply karke `.vsend number` bhejein.'
            }, { quoted: message });
        }

        try { await sock.sendMessage(chatId, { react: { text: '⏳', key: message.key } }); } catch (e) {}

        // Download the audio
        const stream = await downloadContentFromMessage(quoted.audioMessage, 'audio');
        const chunks = [];
        for await (const chunk of stream) chunks.push(chunk);
        const buffer = Buffer.concat(chunks);

        if (!buffer.length) throw new Error('Audio download fail ho gaya');

        const targetJid = targetNumber + '@s.whatsapp.net';

        // 🔥 NEW: "Recording..." status bhejein
        try {
            await sock.sendPresenceUpdate('recording', targetJid);
            // Thora wait karein taake recording ka effect dikhe (1.5 seconds)
            await new Promise(r => setTimeout(r, 1500)); 
        } catch (e) {
            console.log('Presence update failed:', e.message);
        }

        // Fake waveform (64 values) taake voice note real lage
        const fakeWaveform = new Uint8Array(64);
        for (let i = 0; i < 64; i++) {
            fakeWaveform[i] = Math.floor(Math.random() * 90) + 5;
        }

        // Voice note send karein
        await sock.sendMessage(targetJid, {
            audio: buffer,
            mimetype: 'audio/ogg; codecs=opus',
            ptt: true,
            waveform: fakeWaveform
        });

        // 🔥 NEW: Status wapas normal karein (recording band)
        try {
            await sock.sendPresenceUpdate('paused', targetJid);
        } catch (e) {}

        try { await sock.sendMessage(chatId, { react: { text: '✅', key: message.key } }); } catch(e){}

        await sock.sendMessage(chatId, {
            text: `✅ Voice note send ho gaya!\n📞 *To:* ${targetNumber}`
        }, { quoted: message });

    } catch (error) {
        console.error('❌ vsendCommand Error:', error.message);
        try { await sock.sendMessage(chatId, { react: { text: '❌', key: message.key } }); } catch(e){}
        await sock.sendMessage(chatId, {
            text: `❌ Voice send nahi ho saka: ${error.message}`
        }, { quoted: message });
    }
}

module.exports = vsendCommand;
