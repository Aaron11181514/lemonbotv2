const { Router } = require('express');
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { z } = require('zod');
const db = require('../../bot/db');
const { writeSignal } = require('../utils/signal');
const { customCommandToSlashData } = require('../../bot/utils/customCommandEngine');

const router = Router();
const ROOT = path.join(__dirname, '../..');
const DATA_DIR = path.join(ROOT, 'data');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const PM2_LOG_DIR = path.join(os.homedir(), '.pm2/logs');
const COMMANDS_DIR = path.join(ROOT, 'bot/commands');

const MATCH_TYPES = ['exact', 'contains', 'startswith', 'regex'];
const RESPONSE_TYPES = ['text', 'embed', 'dm', 'reply', 'react', 'random', 'random_reply'];

const TriggerSchema = z.object({
  trigger_text: z.string().max(500),
  match_type: z.enum(MATCH_TYPES).default('exact'),
  response: z.string().min(1).max(4000),
  response_type: z.enum(RESPONSE_TYPES).default('text'),
  cooldown_seconds: z.number().int().min(0).max(86400).default(0),
  chance: z.number().int().min(1).max(100).default(100),
  enabled: z.boolean().default(true),
});

const CommandSettingSchema = z.object({
  enabled: z.boolean().optional(),
  custom_config: z.record(z.unknown()).optional(),
}).refine(d => d.enabled !== undefined || d.custom_config !== undefined, {
  message: 'Provide enabled or custom_config',
});

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(command, args, {
      cwd: ROOT,
      timeout: options.timeout ?? 30_000,
      maxBuffer: options.maxBuffer ?? 1024 * 1024,
    }, (err, stdout, stderr) => {
      if (err) {
        err.stdout = stdout;
        err.stderr = stderr;
        reject(err);
        return;
      }
      resolve({ stdout, stderr });
    });
  });
}

function parsePm2List(stdout) {
  try {
    return JSON.parse(stdout).map(proc => ({
      name: proc.name,
      status: proc.pm2_env?.status,
      restarts: proc.pm2_env?.restart_time,
      uptime: proc.pm2_env?.pm_uptime,
      pid: proc.pid,
      cpu: proc.monit?.cpu,
      memory: proc.monit?.memory,
    }));
  } catch {
    return [];
  }
}

async function pm2Processes() {
  const { stdout } = await run('pm2', ['jlist'], { timeout: 10_000 });
  return parsePm2List(stdout);
}

function tableCount(table) {
  return db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count;
}

function readTail(file, lines = 200) {
  if (!fs.existsSync(file)) return '';
  const text = fs.readFileSync(file, 'utf8');
  return text.split(/\r?\n/).slice(-lines).join('\n');
}

function listBackups() {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs.readdirSync(BACKUP_DIR)
    .filter(name => name.endsWith('.db'))
    .map(name => {
      const full = path.join(BACKUP_DIR, name);
      const stat = fs.statSync(full);
      return { name, size: stat.size, created_at: stat.mtimeMs };
    })
    .sort((a, b) => b.created_at - a.created_at);
}

function validateBody(schema, body) {
  const result = schema.safeParse(body);
  if (!result.success) {
    const err = new Error(result.error.issues[0].message);
    err.status = 400;
    throw err;
  }
  return result.data;
}

function allGuildIds() {
  return db.prepare('SELECT guild_id, guild_name FROM guilds ORDER BY guild_name').all();
}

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
  return collectCommandFiles(COMMANDS_DIR).flatMap(file => {
    const rel = path.relative(COMMANDS_DIR, file);
    const parts = rel.split(path.sep);
    const category = parts.length > 1 ? parts[0] : 'misc';
    try {
      delete require.cache[require.resolve(file)];
      const cmd = require(file);
      if (!cmd.data) return [];
      return [{
        name: cmd.data.name,
        description: cmd.data.description ?? '',
        category,
        adminOnly: cmd.adminOnly ?? false,
        guildOnly: cmd.guildOnly ?? true,
      }];
    } catch {
      return [];
    }
  });
}

function upsertCommandSetting(guildId, commandName, patch) {
  const existing = db.prepare(
    'SELECT command_name FROM command_settings WHERE guild_id = ? AND command_name = ?'
  ).get(guildId, commandName);

  if (existing) {
    const updates = {};
    if (patch.enabled !== undefined) updates.enabled = patch.enabled ? 1 : 0;
    if (patch.custom_config !== undefined) updates.custom_config = JSON.stringify(patch.custom_config);
    const cols = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    db.prepare(`UPDATE command_settings SET ${cols} WHERE guild_id = ? AND command_name = ?`)
      .run(...Object.values(updates), guildId, commandName);
  } else {
    db.prepare(`
      INSERT INTO command_settings (guild_id, command_name, enabled, custom_config)
      VALUES (?, ?, ?, ?)
    `).run(
      guildId,
      commandName,
      patch.enabled !== undefined ? (patch.enabled ? 1 : 0) : 1,
      patch.custom_config !== undefined ? JSON.stringify(patch.custom_config) : '{}'
    );
  }
}

router.get('/overview', async (req, res, next) => {
  try {
    const processes = await pm2Processes().catch(() => []);
    const dbPath = path.join(DATA_DIR, 'bot.db');
    const dbStat = fs.existsSync(dbPath) ? fs.statSync(dbPath) : null;

    res.json({
      host: os.hostname(),
      platform: os.platform(),
      uptime_seconds: os.uptime(),
      memory: {
        total: os.totalmem(),
        free: os.freemem(),
      },
      loadavg: os.loadavg(),
      addresses: Object.entries(os.networkInterfaces()).flatMap(([name, entries]) =>
        (entries || [])
          .filter(entry => !entry.internal)
          .map(entry => ({ interface: name, family: entry.family, address: entry.address }))
      ),
      processes,
      counts: {
        guilds: tableCount('guilds'),
        triggers: tableCount('triggers'),
        custom_commands: tableCount('custom_commands'),
        timers: tableCount('custom_command_timers'),
        listeners: tableCount('custom_command_listeners'),
        warnings: tableCount('warns'),
      },
      database: dbStat ? { size: dbStat.size, modified_at: dbStat.mtimeMs } : null,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/logs/:target', (req, res) => {
  const map = {
    bot: ['discord-bot-out.log', 'discord-bot-error.log'],
    panel: ['panel-out.log', 'panel-error.log'],
  };
  const files = map[req.params.target];
  if (!files) return res.status(404).json({ error: 'Unknown log target' });

  const lines = Math.min(Math.max(Number(req.query.lines) || 200, 20), 1000);
  res.json({
    target: req.params.target,
    logs: files.map(file => ({
      file,
      content: readTail(path.join(PM2_LOG_DIR, file), lines),
    })),
  });
});

router.get('/runtime', (req, res) => {
  const timers = db.prepare(`
    SELECT t.*, c.name AS command_name, g.guild_name
    FROM custom_command_timers t
    LEFT JOIN custom_commands c ON c.id = t.command_id
    LEFT JOIN guilds g ON g.guild_id = t.guild_id
    ORDER BY t.run_at ASC
    LIMIT 200
  `).all();

  const listeners = db.prepare(`
    SELECT l.*, c.name AS command_name, g.guild_name
    FROM custom_command_listeners l
    LEFT JOIN custom_commands c ON c.id = l.command_id
    LEFT JOIN guilds g ON g.guild_id = l.guild_id
    ORDER BY l.created_at DESC
    LIMIT 200
  `).all();

  res.json({ timers, listeners });
});

router.get('/triggers', (req, res) => {
  const rows = db.prepare(`
    SELECT t.*, g.guild_name
    FROM triggers t
    LEFT JOIN guilds g ON g.guild_id = t.guild_id
    ORDER BY g.guild_name ASC, t.created_at DESC
    LIMIT 1000
  `).all();
  res.json(rows);
});

router.post('/triggers/all', (req, res, next) => {
  try {
    const data = validateBody(TriggerSchema, req.body);
    const guilds = allGuildIds();
    const insert = db.prepare(`
      INSERT INTO triggers (guild_id, trigger_text, match_type, response, response_type, cooldown_seconds, chance, enabled)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const write = db.transaction(() => {
      for (const guild of guilds) {
        insert.run(
          guild.guild_id,
          data.trigger_text,
          data.match_type,
          data.response,
          data.response_type,
          data.cooldown_seconds,
          data.chance,
          data.enabled ? 1 : 0
        );
      }
    });
    write();
    for (const guild of guilds) writeSignal('trigger', guild.guild_id);
    res.status(201).json({ ok: true, created: guilds.length });
  } catch (err) {
    next(err);
  }
});

router.put('/triggers/:guildId/:id', (req, res, next) => {
  try {
    const data = validateBody(TriggerSchema.partial(), req.body);
    if (Object.keys(data).length === 0) return res.status(400).json({ error: 'No valid fields provided' });

    const updates = { ...data };
    if (updates.enabled !== undefined) updates.enabled = updates.enabled ? 1 : 0;
    const cols = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const result = db.prepare(`UPDATE triggers SET ${cols} WHERE guild_id = ? AND id = ?`)
      .run(...Object.values(updates), req.params.guildId, req.params.id);
    if (!result.changes) return res.status(404).json({ error: 'Trigger not found' });
    writeSignal('trigger', req.params.guildId);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/triggers/:guildId/:id', (req, res) => {
  const result = db.prepare('DELETE FROM triggers WHERE guild_id = ? AND id = ?').run(req.params.guildId, req.params.id);
  if (!result.changes) return res.status(404).json({ error: 'Trigger not found' });
  writeSignal('trigger', req.params.guildId);
  res.json({ ok: true });
});

router.get('/commands', (req, res) => {
  const guilds = allGuildIds();
  const settings = db.prepare('SELECT guild_id, command_name, enabled, custom_config FROM command_settings').all();
  const byCommand = new Map();

  for (const setting of settings) {
    if (!byCommand.has(setting.command_name)) byCommand.set(setting.command_name, []);
    byCommand.get(setting.command_name).push(setting);
  }

  const result = loadCommandMeta().map(command => {
    const rows = byCommand.get(command.name) || [];
    const disabled = rows.filter(row => row.enabled === 0).length;
    return {
      ...command,
      guild_count: guilds.length,
      disabled_count: disabled,
      enabled_count: guilds.length - disabled,
      all_enabled: disabled === 0,
    };
  });

  res.json(result);
});

router.put('/commands/:commandName/all', (req, res, next) => {
  try {
    const data = validateBody(CommandSettingSchema, req.body);
    const guilds = allGuildIds();
    const write = db.transaction(() => {
      for (const guild of guilds) {
        upsertCommandSetting(guild.guild_id, req.params.commandName, data);
      }
    });
    write();
    for (const guild of guilds) writeSignal('command', guild.guild_id, req.params.commandName);
    res.json({ ok: true, updated: guilds.length });
  } catch (err) {
    next(err);
  }
});

router.get('/custom-commands', (req, res) => {
  const rows = db.prepare(`
    SELECT c.*, g.guild_name
    FROM custom_commands c
    LEFT JOIN guilds g ON g.guild_id = c.guild_id
    ORDER BY c.name ASC, g.guild_name ASC
    LIMIT 1000
  `).all();

  res.json(rows.map(row => ({
    ...row,
    enabled: Boolean(row.enabled),
    workflow: JSON.parse(row.workflow_json),
  })));
});

router.post('/custom-commands/:id/clone-all', async (req, res, next) => {
  try {
    const source = db.prepare('SELECT * FROM custom_commands WHERE id = ?').get(req.params.id);
    if (!source) return res.status(404).json({ error: 'Custom command not found' });

    const guilds = allGuildIds();
    const upsert = db.prepare(`
      INSERT INTO custom_commands (guild_id, name, description, workflow_json, enabled, updated_at)
      VALUES (?, ?, ?, ?, ?, unixepoch())
      ON CONFLICT(guild_id, name) DO UPDATE SET
        description = excluded.description,
        workflow_json = excluded.workflow_json,
        enabled = excluded.enabled,
        updated_at = excluded.updated_at
    `);

    const write = db.transaction(() => {
      for (const guild of guilds) {
        upsert.run(guild.guild_id, source.name, source.description, source.workflow_json, source.enabled);
      }
    });
    write();

    const result = await run('node', ['bot/register.js'], { timeout: 60_000, maxBuffer: 2 * 1024 * 1024 });
    res.json({ ok: true, cloned: guilds.length, output: `${result.stdout}\n${result.stderr}`.trim() });
  } catch (err) {
    next(err);
  }
});

router.delete('/runtime/timers/:id', (req, res) => {
  const result = db.prepare('DELETE FROM custom_command_timers WHERE id = ?').run(req.params.id);
  res.json({ ok: true, changes: result.changes });
});

router.delete('/runtime/listeners/:id', (req, res) => {
  const result = db.prepare('DELETE FROM custom_command_listeners WHERE id = ?').run(req.params.id);
  res.json({ ok: true, changes: result.changes });
});

router.post('/process/:name/:action', async (req, res, next) => {
  const { name, action } = req.params;
  if (!['discord-bot', 'panel', 'all'].includes(name)) return res.status(400).json({ error: 'Unknown process' });
  if (!['restart', 'start', 'stop'].includes(action)) return res.status(400).json({ error: 'Unknown action' });

  const target = name === 'all' ? 'ecosystem.config.js' : name;
  const args = name === 'all' && action === 'restart'
    ? ['restart', target]
    : [action, target];

  try {
    const result = await run('pm2', args, { timeout: 20_000 });
    if (action !== 'stop') await run('pm2', ['save'], { timeout: 10_000 }).catch(() => {});
    res.json({ ok: true, output: `${result.stdout}\n${result.stderr}`.trim() });
  } catch (err) {
    next(err);
  }
});

router.post('/register-commands', async (req, res, next) => {
  try {
    const result = await run('node', ['bot/register.js'], { timeout: 60_000, maxBuffer: 2 * 1024 * 1024 });
    res.json({ ok: true, output: `${result.stdout}\n${result.stderr}`.trim() });
  } catch (err) {
    next(err);
  }
});

router.get('/backups', (req, res) => {
  res.json(listBackups());
});

router.post('/backups', (req, res, next) => {
  try {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const name = `bot-${stamp}.db`;
    const dest = path.join(BACKUP_DIR, name);
    db.prepare('VACUUM INTO ?').run(dest);
    res.status(201).json({ ok: true, backup: listBackups().find(item => item.name === name) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
