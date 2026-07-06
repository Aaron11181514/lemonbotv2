const { Router } = require('express');
const fs = require('fs');
const path = require('path');

const router = Router();

const DATA_DIR = path.join(__dirname, '../../data');

const ALLOWED = {
  '8ball':      { file: 'fun-8ball.json',     keys: ['responses'] },
  'roast':      { file: 'fun-roast.json',      keys: ['roasts'] },
  'compliment': { file: 'fun-compliment.json', keys: ['compliments'] },
  'quote':      { file: 'fun-quote.json',      keys: ['quotes'] },
};

// GET /api/funlists/:command
router.get('/:command', (req, res) => {
  const meta = ALLOWED[req.params.command];
  if (!meta) return res.status(404).json({ error: 'Unknown command' });

  try {
    const data = JSON.parse(fs.readFileSync(path.join(DATA_DIR, meta.file), 'utf8'));
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: 'Failed to read file: ' + e.message });
  }
});

// PUT /api/funlists/:command
router.put('/:command', (req, res) => {
  const meta = ALLOWED[req.params.command];
  if (!meta) return res.status(404).json({ error: 'Unknown command' });

  const body = req.body;
  if (!body || typeof body !== 'object') return res.status(400).json({ error: 'Invalid body' });

  // Only keep known keys, reject unknown
  const updated = {};
  for (const key of meta.keys) {
    if (!(key in body)) return res.status(400).json({ error: `Missing key: ${key}` });
    if (!Array.isArray(body[key])) return res.status(400).json({ error: `${key} must be an array` });
    updated[key] = body[key];
  }

  try {
    fs.writeFileSync(path.join(DATA_DIR, meta.file), JSON.stringify(updated, null, 2), 'utf8');
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: 'Failed to write file: ' + e.message });
  }
});

module.exports = router;
