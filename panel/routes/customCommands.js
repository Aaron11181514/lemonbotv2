require('dotenv').config();
const { Router } = require('express');
const { REST, Routes } = require('discord.js');
const { z } = require('zod');
const db = require('../../bot/db');
const { customCommandToSlashData, getCustomCommandsForGuild } = require('../../bot/utils/customCommandEngine');

const router = Router();

const NAME_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/;
const ARG_NAME_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/;
const ACTION_TYPES = ['message', 'reply', 'random'];
const BUTTON_STYLES = ['primary', 'secondary', 'success', 'danger'];
const ARG_TYPES = ['string', 'integer', 'number', 'boolean', 'user', 'channel', 'role'];

const ActionSchema = z.object({
  type: z.enum(ACTION_TYPES),
  content: z.string().max(2000).optional().default(''),
  options: z.array(z.string().min(1).max(2000)).max(20).optional().default([]),
});

const ButtonSchema = z.object({
  id: z.string().regex(/^[a-z0-9_-]{1,24}$/),
  label: z.string().min(1).max(80),
  style: z.enum(BUTTON_STYLES).default('primary'),
  action: ActionSchema,
});

const ArgSchema = z.object({
  name: z.string().regex(ARG_NAME_RE),
  description: z.string().min(1).max(100),
  type: z.enum(ARG_TYPES).default('string'),
  required: z.boolean().default(false),
  defaultValue: z.union([z.string().max(200), z.number(), z.boolean(), z.null()]).optional().default(null),
});

const WorkflowSchema = z.object({
  version: z.literal(1).default(1),
  mode: z.enum(['blocks', 'python']).default('blocks'),
  args: z.array(ArgSchema).max(25).optional().default([]),
  start: ActionSchema,
  buttons: z.array(ButtonSchema).max(5).default([]),
  python: z.object({
    script: z.string().max(20_000).default(''),
  }).optional().default({ script: '' }),
});

const CustomCommandSchema = z.object({
  name: z.string().regex(NAME_RE, 'Start with a lowercase letter or number, then use lowercase letters, numbers, underscores, or hyphens.'),
  description: z.string().min(1).max(100),
  workflow: WorkflowSchema,
  enabled: z.boolean().default(true),
});

function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: result.error.issues[0].message });
    req.body = result.data;
    next();
  };
}

function builtInCommandNames() {
  const { loadAll, getCommands } = require('../../bot/loader');
  loadAll();
  return new Set([...getCommands().keys()]);
}

function readRow(id, guildId) {
  const row = db.prepare('SELECT * FROM custom_commands WHERE id = ? AND guild_id = ?').get(id, guildId);
  if (!row) return null;
  return {
    ...row,
    enabled: Boolean(row.enabled),
    workflow: JSON.parse(row.workflow_json),
  };
}

function listRows(guildId) {
  return db.prepare('SELECT * FROM custom_commands WHERE guild_id = ? ORDER BY name ASC').all(guildId).map(row => ({
    ...row,
    enabled: Boolean(row.enabled),
    workflow: JSON.parse(row.workflow_json),
  }));
}

async function registerGuildCommands(guildId) {
  const { DISCORD_TOKEN, CLIENT_ID } = process.env;
  if (!DISCORD_TOKEN || !CLIENT_ID) throw new Error('Missing DISCORD_TOKEN or CLIENT_ID');

  const { loadAll, getCommands } = require('../../bot/loader');
  loadAll();

  const commandData = [...getCommands().values()].map(command => command.data.toJSON());
  for (const command of getCustomCommandsForGuild(db, guildId, true)) {
    commandData.push(customCommandToSlashData(command));
  }

  const rest = new REST().setToken(DISCORD_TOKEN);
  await rest.put(Routes.applicationGuildCommands(CLIENT_ID, guildId), { body: commandData });
  return commandData.length;
}

router.get('/:guildId', (req, res) => {
  res.json(listRows(req.params.guildId));
});

router.post('/:guildId', validate(CustomCommandSchema), (req, res) => {
  const { guildId } = req.params;
  const { name, description, workflow, enabled } = req.body;

  if (builtInCommandNames().has(name)) {
    return res.status(400).json({ error: `/${name} is a built-in command name.` });
  }

  try {
    const result = db.prepare(`
      INSERT INTO custom_commands (guild_id, name, description, workflow_json, enabled, updated_at)
      VALUES (?, ?, ?, ?, ?, unixepoch())
    `).run(guildId, name, description, JSON.stringify(workflow), enabled ? 1 : 0);

    res.status(201).json(readRow(result.lastInsertRowid, guildId));
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) return res.status(409).json({ error: `/${name} already exists on this server.` });
    throw err;
  }
});

router.put('/:guildId/:id', validate(CustomCommandSchema), (req, res) => {
  const { guildId, id } = req.params;
  const { name, description, workflow, enabled } = req.body;

  if (builtInCommandNames().has(name)) {
    return res.status(400).json({ error: `/${name} is a built-in command name.` });
  }

  const existing = db.prepare('SELECT id FROM custom_commands WHERE id = ? AND guild_id = ?').get(id, guildId);
  if (!existing) return res.status(404).json({ error: 'Custom command not found' });

  try {
    db.prepare(`
      UPDATE custom_commands
      SET name = ?, description = ?, workflow_json = ?, enabled = ?, updated_at = unixepoch()
      WHERE id = ? AND guild_id = ?
    `).run(name, description, JSON.stringify(workflow), enabled ? 1 : 0, id, guildId);

    res.json(readRow(id, guildId));
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) return res.status(409).json({ error: `/${name} already exists on this server.` });
    throw err;
  }
});

router.delete('/:guildId/:id', (req, res) => {
  const { guildId, id } = req.params;
  const result = db.prepare('DELETE FROM custom_commands WHERE id = ? AND guild_id = ?').run(id, guildId);
  if (!result.changes) return res.status(404).json({ error: 'Custom command not found' });
  res.json({ ok: true });
});

router.post('/:guildId/register', async (req, res, next) => {
  try {
    const count = await registerGuildCommands(req.params.guildId);
    res.json({ ok: true, count });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
