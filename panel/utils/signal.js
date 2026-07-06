const fs = require('fs');
const path = require('path');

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
