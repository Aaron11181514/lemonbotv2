const { Router } = require('express');
const { z } = require('zod');
const fs = require('fs');
const path = require('path');
const db = require('../../bot/db');
const { writeSignal } = require('../utils/signal');

const router = Router();

const CommandUpdateSchema = z.object({
  enabled:       z.boolean().optional(),
  custom_config: z.record(z.unknown()).optional(),
}).refine(d => d.enabled !== undefined || d.custom_config !== undefined, {
  message: 'Provide enabled or custom_config',
});

function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: result.error.issues[0].message });
    req.body = result.data;
    next();
  };
}
const COMMANDS_DIR = path.join(__dirname, '../../bot/commands');

function collectCommandFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (entry.name.startsWith('_')) continue;
      files.push(...collectCommandFiles(path.join(dir, entry.name)));
    } else if (entry.isFile() && entry.name.endsWith('.js') && !entry.name.startsWith('_')) {
      files.push(path.join(dir, entry.name));
    }
  }
  return files;
}

function loadCommandMeta() {
  const commands = [];
  for (const file of collectCommandFiles(COMMANDS_DIR)) {
    // Determine category from subfolder name
    const rel = path.relative(COMMANDS_DIR, file);
    const parts = rel.split(path.sep);
    const category = parts.length > 1 ? parts[0] : 'misc';

    try {
      // Clear cache to get latest version
      delete require.cache[require.resolve(file)];
      const cmd = require(file);
      if (!cmd.data) continue;
      commands.push({
        name: cmd.data.name,
        description: cmd.data.description ?? '',
        category,
        adminOnly: cmd.adminOnly ?? false,
        guildOnly: cmd.guildOnly ?? true,
      });
    } catch {
      // Skip broken files
    }
  }
  return commands;
}

// GET /api/commands/:guildId — all commands with guild-specific settings overlaid
router.get('/:guildId', (req, res) => {
  const { guildId } = req.params;
  const meta = loadCommandMeta();

  const settings = db.prepare(
    'SELECT command_name, enabled, custom_config FROM command_settings WHERE guild_id = ?'
  ).all(guildId);

  const settingsMap = Object.fromEntries(settings.map(s => [s.command_name, s]));

  const result = meta.map(cmd => {
    const setting = settingsMap[cmd.name];
    return {
      ...cmd,
      enabled: setting ? Boolean(setting.enabled) : true,
      custom_config: setting ? JSON.parse(setting.custom_config || '{}') : {},
    };
  });

  res.json(result);
});

// PUT /api/commands/:guildId/:commandName — update enabled or custom_config
router.put('/:guildId/:commandName', validate(CommandUpdateSchema), (req, res) => {
  const { guildId, commandName } = req.params;
  const { enabled, custom_config } = req.body;

  // Upsert the command_settings row
  const existing = db.prepare(
    'SELECT command_name FROM command_settings WHERE guild_id = ? AND command_name = ?'
  ).get(guildId, commandName);

  if (existing) {
    const updates = {};
    if (enabled !== undefined) updates.enabled = enabled ? 1 : 0;
    if (custom_config !== undefined) updates.custom_config = JSON.stringify(custom_config);
    const cols = Object.keys(updates).map(k => `${k} = ?`).join(', ');
    db.prepare(`UPDATE command_settings SET ${cols} WHERE guild_id = ? AND command_name = ?`)
      .run(...Object.values(updates), guildId, commandName);
  } else {
    db.prepare(`
      INSERT INTO command_settings (guild_id, command_name, enabled, custom_config)
      VALUES (?, ?, ?, ?)
    `).run(
      guildId,
      commandName,
      enabled !== undefined ? (enabled ? 1 : 0) : 1,
      custom_config !== undefined ? JSON.stringify(custom_config) : '{}'
    );
  }

  writeSignal('command', guildId, commandName);
  res.json({ ok: true });
});

module.exports = router;
