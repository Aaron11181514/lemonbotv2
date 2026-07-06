const { Router } = require('express');
const { z } = require('zod');
const fs = require('fs');
const path = require('path');
const db = require('../../bot/db');
const { writeSignal } = require('../utils/signal');

const router = Router();
const COMMANDS_DIR = path.join(__dirname, '../../bot/commands');

const ScriptSaveSchema = z.object({
  source: z.string().min(1).max(100_000),
});

const TriggerScriptSchema = z.object({
  response:      z.string().min(1).max(4000),
  response_type: z.enum(['text', 'embed', 'dm']).optional(),
});

function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: result.error.issues[0].message });
    req.body = result.data;
    next();
  };
}

/**
 * Resolves a command name to its file path by scanning the commands directory.
 * Returns null if not found. Prevents path traversal.
 */
function findCommandFile(commandName) {
  // Validate: command names are simple strings, no slashes or dots
  if (!/^[\w-]+$/.test(commandName)) return null;

  function scan(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (entry.name.startsWith('_')) continue;
        const found = scan(path.join(dir, entry.name));
        if (found) return found;
      } else if (entry.isFile() && entry.name === `${commandName}.js`) {
        return path.join(dir, entry.name);
      }
    }
    return null;
  }

  return scan(COMMANDS_DIR);
}

// GET /api/scripts/commands — list all command files with metadata
router.get('/commands', (req, res) => {
  const files = [];

  function scan(dir, category = '') {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (entry.name.startsWith('_')) continue;
        scan(path.join(dir, entry.name), entry.name);
      } else if (entry.isFile() && entry.name.endsWith('.js') && !entry.name.startsWith('_')) {
        files.push({
          name: entry.name.replace('.js', ''),
          category: category || 'misc',
          path: path.relative(COMMANDS_DIR, path.join(dir, entry.name)),
        });
      }
    }
  }

  scan(COMMANDS_DIR);
  res.json(files);
});

// GET /api/scripts/:commandName — read raw source of a command file
router.get('/:commandName', (req, res) => {
  const file = findCommandFile(req.params.commandName);
  if (!file) return res.status(404).json({ error: 'Command not found' });

  try {
    const source = fs.readFileSync(file, 'utf8');
    res.json({ name: req.params.commandName, source });
  } catch {
    res.status(500).json({ error: 'Failed to read file' });
  }
});

// PUT /api/scripts/:commandName — write new source and hot-reload
router.put('/:commandName', validate(ScriptSaveSchema), (req, res) => {
  const { source } = req.body;

  const file = findCommandFile(req.params.commandName);
  if (!file) return res.status(404).json({ error: 'Command not found' });

  try {
    fs.writeFileSync(file, source, 'utf8');
    writeSignal('command', null, req.params.commandName);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to write file' });
  }
});

// GET /api/scripts/triggers/:triggerId — read a trigger's response template
router.get('/triggers/:triggerId', (req, res) => {
  const trigger = db.prepare('SELECT * FROM triggers WHERE id = ?').get(req.params.triggerId);
  if (!trigger) return res.status(404).json({ error: 'Trigger not found' });
  res.json({ id: trigger.id, response: trigger.response, response_type: trigger.response_type });
});

// PUT /api/scripts/triggers/:triggerId — update trigger response and invalidate cache
router.put('/triggers/:triggerId', validate(TriggerScriptSchema), (req, res) => {
  const { response, response_type } = req.body;

  const trigger = db.prepare('SELECT * FROM triggers WHERE id = ?').get(req.params.triggerId);
  if (!trigger) return res.status(404).json({ error: 'Trigger not found' });

  const updates = { response };
  if (response_type) updates.response_type = response_type;

  const cols = Object.keys(updates).map(k => `${k} = ?`).join(', ');
  db.prepare(`UPDATE triggers SET ${cols} WHERE id = ?`).run(...Object.values(updates), req.params.triggerId);

  writeSignal('trigger', trigger.guild_id);
  res.json({ ok: true });
});

module.exports = router;
