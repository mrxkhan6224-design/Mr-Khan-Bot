const baileys = require('@whiskeysockets/baileys');
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const isOwnerOrSudo = require('../lib/isOwner');
const webpmux = require('node-webpmux');
const crypto = require('crypto');

const PACK_NAME = '➻‖ꜰꜰ‖⦕🅜🅡☠︎︎🅚🅗🅐🅝⦕‖ꜰꜰ‖➻'; // naam yahan badlein
const MAX_SECONDS = 30; // RAM bachane ke liye hadd

const { proto, downloadMediaMessage, prepareWAMessageMedia, generateMessageIDV2 } = baileys;

// ---- protobuf helpers ----
function varint(n) {
    const out = [];
    while (n > 127) { out.push((n % 128) | 128); n = Math.floor(n / 128); }
    out.push(n);
    return Buffer.from(out);
}
// length-delimited field
const field = (num, data) => Buffer.concat([varint(num * 8 + 2), varint(data.length), Buffer.from(data)]);

// Message{134: {1: Message{26: StickerMessage{..., 26: AudioMessage}}}}
const pending = new WeakMap();
const originalEncode = proto.Message.encode;
// Sound sticker wale bytes banata hai
function build(msg, audio) {
    const sticker = Buffer.concat([
        proto.Message.StickerMessage.encode(msg.stickerMessage).finish(),
        field(26, proto.Message.AudioMessage.encode(audio).finish())
    ]);
    const wrapped = field(134, field(1, field(26, sticker)));
    // messageContextInfo jaisi baqi cheezein mehfooz rakhein
    const { stickerMessage, ...rest } = msg;
    return Buffer.concat([originalEncode.call(proto.Message, rest).finish(), wrapped]);
}

proto.Message.encode = function (msg, writer) {
    if (writer) return originalEncode.apply(this, arguments);

    // Saamne wale ko jane wala message
    const direct = msg?.stickerMessage && pending.get(msg.stickerMessage);
    if (direct) {
        const bytes = build(msg, direct);
        console.log(`🔊 ssticker: awaz jori gayi (${bytes.length} bytes)`);
        return { finish: () => bytes };
    }

    // Aap ke apne phone ki copy (deviceSentMessage, field 31)
    const inner = msg?.deviceSentMessage?.message;
    const own = inner?.stickerMessage && pending.get(inner.stickerMessage);
    if (own) {
        const { deviceSentMessage, ...rest } = msg;
        const { message, ...info } = deviceSentMessage;
        const device = Buffer.concat([
            proto.Message.DeviceSentMessage.encode(info).finish(),
            field(2, build(inner, own))
        ]);
        const bytes = Buffer.concat([originalEncode.call(this, rest).finish(), field(31, device)]);
        console.log('📱 ssticker: apne phone ki copy mein bhi awaz jori gayi');
        return { finish: () => bytes };
    }

    return originalEncode.apply(this, arguments);
};

const ffmpeg = (args) => new Promise((resolve, reject) =>
    execFile('ffmpeg', ['-y', ...args], (err, _o, stderr) => err ? reject(new Error(stderr.slice(-300))) : resolve()));

// Sticker par pack ka naam lagata hai (.crop jaisa)
async function addPackName(buffer) {
    const img = new webpmux.Image();
    await img.load(buffer);
    const json = Buffer.from(JSON.stringify({
        'sticker-pack-id': crypto.randomBytes(32).toString('hex'),
        'sticker-pack-name': PACK_NAME,
        'emojis': ['🔊']
    }), 'utf8');
    const head = Buffer.from([0x49, 0x49, 0x2A, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00]);
    const exif = Buffer.concat([head, json]);
    exif.writeUIntLE(json.length, 14, 4);
    img.exif = exif;
    return img.save(null);
}

// Video lambi ho to quality kam karta hai taake sticker 1MB ke andar rahe
async function makeWebp(input, output, seconds) {
    for (const [size, fps, quality] of [[512, 10, 40], [512, 8, 25], [320, 8, 20], [256, 6, 10]]) {
        await ffmpeg(['-i', input, '-t', String(seconds), '-an',
            '-vf', `fps=${fps}:start_time=0,crop=min(iw\\,ih):min(iw\\,ih),scale=${size}:${size},scale=512:512:flags=neighbor,format=rgba`,
            '-c:v', 'libwebp', '-loop', '0', '-quality', String(quality), '-pix_fmt', 'yuva420p', output]);
        if (fs.statSync(output).size <= 1000 * 1024) break;
    }
    const kb = Math.round(fs.statSync(output).size / 1024);
    console.log(`🖼️ sticker size: ${kb} KB`);
    return fs.readFileSync(output);
}

async function sstickerCommand(sock, chatId, message) {
    const reply = (text) => sock.sendMessage(chatId, { text }, { quoted: message });
    const senderId = message.key.participant || message.key.remoteJid;
    if (!message.key.fromMe && !(await isOwnerOrSudo(senderId, sock, chatId))) {
        return reply('❌ Ye command sirf owner ke liye hai.');
    }

    const ctx = message.message?.extendedTextMessage?.contextInfo;
    const video = ctx?.quotedMessage?.videoMessage;
    if (!video) return reply('Kisi video par reply karke .ssticker likhein.');

    let dir;
    try {
        const buffer = await downloadMediaMessage(
            { key: { remoteJid: chatId, id: ctx.stanzaId, participant: ctx.participant }, message: ctx.quotedMessage },
            'buffer', {}, { reuploadRequest: sock.updateMediaMessage });

        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-'));
        const input = path.join(dir, 'in.mp4');
        const webp = path.join(dir, 'out.webp');
        const ogg = path.join(dir, 'out.ogg');
        fs.writeFileSync(input, buffer);

        // Awaz aur video dono ek hi waqt (0) se shuru
        const seconds = Math.min(MAX_SECONDS, video.seconds || MAX_SECONDS);
        const sticker = await addPackName(await makeWebp(input, webp, MAX_SECONDS));
        await ffmpeg(['-i', input, '-t', String(MAX_SECONDS), '-vn',
            '-af', 'aresample=async=1:first_pts=0',
            '-c:a', 'libopus', '-b:a', '48k', '-ac', '1', ogg]);

        const upload = { upload: sock.waUploadToServer };
        const { stickerMessage } = await prepareWAMessageMedia({ sticker }, upload);
        const { audioMessage } = await prepareWAMessageMedia({
            audio: fs.readFileSync(ogg),
            mimetype: 'audio/ogg; codecs=opus',
            seconds: Math.max(1, seconds)
        }, upload);

        stickerMessage.isAnimated = true;
        pending.set(stickerMessage, audioMessage);
        await sock.relayMessage(chatId, { stickerMessage }, { messageId: generateMessageIDV2(sock.user?.id) });
        console.log(`🎧 audio: ${audioMessage?.fileLength} bytes, ${audioMessage?.seconds}s | chat: ${chatId}`);
        console.log('✅ sound sticker has been sended');
    } catch (error) {
        console.error('❌ ssticker error:', error);
        await reply('❌ Sound sticker nahi bana. Console ka error bhejein.');
    } finally {
        if (dir) fs.rmSync(dir, { recursive: true, force: true });
    }
}

module.exports = sstickerCommand;
