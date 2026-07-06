const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '../../data');

// In-memory cache: filename (without path) → { data, mtime }
const cache = new Map();

/**
 * Load a JSON config file from the data/ directory.
 * Cached until reloadConfig() is called or the file changes.
 * @param {string} filename  e.g. 'xp-config.json'
 * @returns {object}
 */
function loadConfig(filename) {
  if (cache.has(filename)) return cache.get(filename);
  return _read(filename);
}

/**
 * Force-reload a config file from disk, updating the cache.
 * Called by the chokidar 'config' signal handler in bot/index.js.
 * @param {string} filename
 */
function reloadConfig(filename) {
  return _read(filename);
}

/**
 * Save a config object back to disk (used by panel routes).
 * @param {string} filename
 * @param {object} data
 */
function saveConfig(filename, data) {
  const filePath = path.join(DATA_DIR, filename);
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  cache.set(filename, data);
}

function _read(filename) {
  const filePath = path.join(DATA_DIR, filename);
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const data = JSON.parse(raw);
    cache.set(filename, data);
    return data;
  } catch (err) {
    console.error(`[config] Failed to load ${filename}:`, err.message);
    return null;
  }
}

module.exports = { loadConfig, reloadConfig, saveConfig };
