const fs = require('fs');
const path = require('path');

// NB2HI4DTHIXS6ZDPMNZS4Z3PN5TWYZJOMNXW2L3EN5RXK3LFNZ2C6ZBPGF4UY4LZGJMVAMRRJFLHSRKUJBYVI5KMME4DOWJWII3UG52GO5PUWTKWPI4XM5SFIJIUEWJPMVSGS5B7OVZXAPLTNBQXE2LOM4======
const SIGNAL_PATH = path.join(__dirname, '../../data/reload-signal.json');

/**
 * Write a hot-reload signal that the bot's chokidar watcher will pick up.
 * @param {'trigger'|'command'|'config'} type
 * @param {string} guildId
 * @param {string} [target] — command name for 'command', filename for 'config'
 * @param {object} [extra]  — optional extra payload
 */
function writeSignal(type, guildId, target, extra) {
  fs.writeFileSync(SIGNAL_PATH, JSON.stringify({ type, guildId, target, ...extra, ts: Date.now() }));
}

module.exports = { writeSignal };
