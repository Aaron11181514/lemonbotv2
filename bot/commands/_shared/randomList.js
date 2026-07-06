const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '../../../data');

function readJson(filename, fallback) {
  try {
    return JSON.parse(fs.readFileSync(path.join(DATA_DIR, filename), 'utf8'));
  } catch {
    return fallback;
  }
}

function readArray(filename, key, fallback) {
  const data = readJson(filename, { [key]: fallback });
  return Array.isArray(data[key]) && data[key].length ? data[key] : fallback;
}

function pickRandom(items) {
  return items[Math.floor(Math.random() * items.length)];
}

module.exports = { pickRandom, readArray, readJson };
