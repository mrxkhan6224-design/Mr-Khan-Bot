const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const ffmpeg = require('fluent-ffmpeg');
const { PassThrough } = require('stream');

async function femvoiceCommand(sock, chatId, message) {
    try {
        const ctx = message.message?.extendedTextMessage?.contextInfo;
        const quoted = ctx?.quotedMessage;

        if (!quoted || !quoted.audioMessage) {
            return sock.sendMessage(chatId, {
                text: '❌ Kisi ki *voice note* par reply karke `.girlvoice` bhejein.'
            }, { quoted: message });
        }

        try { await sock.sendMessage(chatId, { react: { text: '🎙️', key: message.key } }); } catch (e) {}

        // 1. Voice note download karein
        const stream = await downloadContentFromMessage(quoted.audioMessage, 'audio');
        const chunks = [];
        for await (const chunk of stream) chunks.push(chunk);
        const inputBuffer = Buffer.concat(chunks);

        if (!inputBuffer.length) throw new Error('Audio download fail');

        // 2. Young Female Voice (Aunty Fix)
        const outputBuffer = await new Promise((resolve, reject) => {
            const inputStream = new PassThrough();
            inputStream.end(inputBuffer);

            const outputStream = new PassThrough();
            const outputChunks = [];
            outputStream.on('data', (chunk) => outputChunks.push(chunk));
            outputStream.on('end', () => resolve(Buffer.concat(outputChunks)));
            outputStream.on('error', reject);

            ffmpeg(inputStream)
                .inputFormat('ogg')
                .audioFilters([
                    // 1. Pitch: 1.38x (Patli awaz, lekin chipmunk se kam)
                    'asetrate=44100*1.38',
                    'aresample=44100',
                    // 2. Speed: 0.90 (Thori tez, taake awaz energetic aur young lage)
                    'atempo=0.90', 
                    // 3. Bass Cut: Mardon wali bhari awaz ko khatam kiya
                    'equalizer=f=100:width_type=h:width=100:g=-15',
                    // 4. Presence Boost: Awaz ko sharp aur clear kiya (Young girls have clear voices)
                    'equalizer=f=4000:width_type=h:width=2000:g=8',
                    // 5. Bandpass: Sirf insaani female frequency rakhi
                    'highpass=f=150',
                    'lowpass=f=8000'
                ])
                .format('ogg')
                .audioCodec('libopus')
                .outputOptions(['-avoid_negative_ts make_zero'])
                .on('error', reject)
                .pipe(outputStream, { end: true });
        });

        // 3. Send the processed voice note
        await sock.sendMessage(chatId, {
            audio: outputBuffer,
            mimetype: 'audio/ogg; codecs=opus',
            ptt: true
        }, { quoted: message });

        try { await sock.sendMessage(chatId, { react: { text: '✅', key: message.key } }); } catch(e){}

    } catch (error) {
        console.error('❌ femvoiceCommand Error:', error.message);
        try { await sock.sendMessage(chatId, { react: { text: '❌', key: message.key } }); } catch(e){}
        await sock.sendMessage(chatId, {
            text: `❌ Voice change nahi ho saki: ${error.message}`
        }, { quoted: message });
    }
}

module.exports = femvoiceCommand;
