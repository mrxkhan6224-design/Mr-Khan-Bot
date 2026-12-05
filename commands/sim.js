const axios = require('axios');
const cheerio = require('cheerio');

async function simCommand(sock, chatId, message) {
    try {
        const text = message.message?.conversation ||
                     message.message?.extendedTextMessage?.text ||
                     message.message?.imageMessage?.caption || '';

        const parts = text.trim().split(/\s+/);
        const inputNumber = parts[1];

        if (!inputNumber) {
            return sock.sendMessage(chatId, {
                text: '❌ *Usage:* `.sim 03XXXXXXXXX`\n\n*Example:* `.sim 03001234567`'
            }, { quoted: message });
        }

        let cleanNumber = inputNumber.replace(/[^0-9]/g, '');
        if (cleanNumber.startsWith('92') && cleanNumber.length === 12) {
            cleanNumber = '0' + cleanNumber.slice(2);
        }

        if (cleanNumber.length !== 11 || !cleanNumber.startsWith('03')) {
            return sock.sendMessage(chatId, {
                text: '❌ *Invalid Number!* Pakistani format: `03XXXXXXXXX`'
            }, { quoted: message });
        }

        try { await sock.sendMessage(chatId, { react: { text: '⏳', key: message.key } }); } catch (e) {}

        let owner, cnic, address, network;
        let responseHtml = ''; // For debugging

        try {
            const formattedNumber = '92' + cleanNumber.slice(1);
            
            // Request bhejein
            const res = await axios.post('https://pakistandatabase.com/databases/sim.php', 
                new URLSearchParams({
                    'number': formattedNumber,
                    'search_type': 'number'
                }), {
                timeout: 20000,
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'Origin': 'https://pakistandatabase.com',
                    'Referer': 'https://pakistandatabase.com/'
                }
            });

            responseHtml = res.data; // Save for debugging

            // Parse
            const $ = cheerio.load(responseHtml);
            const rows = $('table tr');
            
            console.log(`🔍 [DEBUG] Total table rows found: ${rows.length}`);

            if (rows.length > 1) {
                const dataRow = rows.eq(1).find('td');
                if (dataRow.length >= 3) {
                    owner = dataRow.eq(1).text().trim();
                    cnic = dataRow.eq(2).text().trim();
                    address = dataRow.eq(3).text().trim() || 'N/A';
                    network = detectNetwork(cleanNumber);
                } else {
                    throw new Error(`Table row mein kaafi columns nahi hain (Mile: ${dataRow.length})`);
                }
            } else {
                // 🚨 DEBUG: Print what we actually got
                console.log('------------------ HTML RESPONSE START ------------------');
                console.log(responseHtml.substring(0, 1500)); // First 1500 chars
                console.log('------------------- HTML RESPONSE END -------------------');
                throw new Error('Website se data wali table nahi mili (No record found)');
            }

        } catch (err) {
            console.error('Scraping Error:', err.message);
            try { await sock.sendMessage(chatId, { react: { text: '❌', key: message.key } }); } catch(e){}
            return sock.sendMessage(chatId, {
                text: `❌ *Database Error*\n\n${err.message}\n\nThori der baad try karein.`
            }, { quoted: message });
        }

        const caption = `📱 *𝗦𝗜𝗠 𝗢𝗪𝗡𝗘𝗥 𝗗𝗘𝗧𝗔𝗜𝗟𝗦*\n` +
            `━━━━━━━━━━━━━━━━━━━━━\n\n` +
            `📞 *Number:* \`${cleanNumber}\`\n` +
            `👤 *Name:* ${owner}\n` +
            `🆔 *CNIC:* ${cnic}\n` +
            `📍 *Address:* ${address}\n` +
            `📡 *Network:* ${network}\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━\n` +
            `🔍 𝗕𝗬 𝗠𝗥. 𝗞𝗛𝗔𝗡-𝗕𝗢𝗧 😈☠️`;

        await sock.sendMessage(chatId, { text: caption }, { quoted: message });
        try { await sock.sendMessage(chatId, { react: { text: '✅', key: message.key } }); } catch(e){}

    } catch (error) {
        console.error('❌ simCommand:', error.message);
        try { await sock.sendMessage(chatId, { react: { text: '❌', key: message.key } }); } catch(e){}
        await sock.sendMessage(chatId, { text: `❌ Error: ${error.message}` }, { quoted: message });
    }
}

function detectNetwork(num) {
    const prefix = num.slice(0, 4);
    const map = { '0300': 'Jazz', '0301': 'Jazz', '0302': 'Jazz', '0303': 'Jazz', '0304': 'Jazz', '0305': 'Jazz', '0306': 'Jazz', '0307': 'Jazz', '0308': 'Jazz', '0309': 'Jazz', '0310': 'Zong', '0311': 'Zong', '0312': 'Zong', '0313': 'Zong', '0314': 'Zong', '0315': 'Zong', '0316': 'Zong', '0317': 'Zong', '0318': 'Zong', '0319': 'Zong', '0320': 'Warid', '0321': 'Warid', '0322': 'Warid', '0323': 'Warid', '0324': 'Warid', '0325': 'Warid', '0326': 'Warid', '0327': 'Warid', '0328': 'Warid', '0329': 'Warid', '0330': 'Ufone', '0331': 'Ufone', '0332': 'Ufone', '0333': 'Ufone', '0334': 'Ufone', '0335': 'Ufone', '0336': 'Ufone', '0337': 'Ufone', '0338': 'Ufone', '0339': 'Ufone', '0340': 'Telenor', '0341': 'Telenor', '0342': 'Telenor', '0343': 'Telenor', '0344': 'Telenor', '0345': 'Telenor', '0346': 'Telenor', '0347': 'Telenor', '0348': 'Telenor', '0349': 'Telenor' };
    return map[prefix] || 'Unknown';
}

module.exports = simCommand;
