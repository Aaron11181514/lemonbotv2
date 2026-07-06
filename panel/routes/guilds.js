const { Router } = require('express');
const { z } = require('zod');
const db = require('../../bot/db');

function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: result.error.issues[0].message });
    req.body = result.data;
    next();
  };
}

const GuildUpdateSchema = z.object({
  prefix:      z.string().max(5).optional(),
  admin_roles: z.array(z.string().regex(/^\d+$/, 'Role IDs must be numeric')).optional(),
  admin_users: z.array(z.string().regex(/^\d+$/, 'User IDs must be numeric')).optional(),
  log_channel: z.string().regex(/^\d+$/, 'Channel ID must be numeric').nullable().optional(),
});

const router = Router();

// Build a Discord CDN icon URL from stored hash
function iconUrl(guildId, iconHash) {
  if (!iconHash) return null;
  const ext = iconHash.startsWith('a_') ? 'gif' : 'png';
  return `https://cdn.discordapp.com/icons/${guildId}/${iconHash}.${ext}?size=128`;
}

// GET /api/guilds — list all guilds the bot knows about
router.get('/', (req, res) => {
  const guilds = db.prepare('SELECT guild_id, guild_name, icon_hash FROM guilds ORDER BY guild_name').all();
  res.json(guilds.map(g => ({
    id: g.guild_id,
    name: g.guild_name,
    icon: iconUrl(g.guild_id, g.icon_hash),
  })));
});

// GET /api/guilds/:guildId — full settings row
router.get('/:guildId', (req, res) => {
  const row = db.prepare('SELECT * FROM guilds WHERE guild_id = ?').get(req.params.guildId);
  if (!row) return res.status(404).json({ error: 'Guild not found' });

  res.json({
    ...row,
    icon: iconUrl(row.guild_id, row.icon_hash),
    admin_roles: JSON.parse(row.admin_roles || '[]'),
    admin_users: JSON.parse(row.admin_users || '[]'),
  });
});

// PUT /api/guilds/:guildId — update settings
router.put('/:guildId', validate(GuildUpdateSchema), (req, res) => {
  const { guildId } = req.params;
  const { prefix, admin_roles, admin_users, log_channel } = req.body;

  const existing = db.prepare('SELECT guild_id FROM guilds WHERE guild_id = ?').get(guildId);
  if (!existing) return res.status(404).json({ error: 'Guild not found' });

  const updates = {};
  if (prefix !== undefined)      updates.prefix = prefix;
  if (admin_roles !== undefined) updates.admin_roles = JSON.stringify(admin_roles);
  if (admin_users !== undefined) updates.admin_users = JSON.stringify(admin_users);
  if (log_channel !== undefined) updates.log_channel = log_channel || null;

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: 'No valid fields provided' });
  }

  const cols = Object.keys(updates).map(k => `${k} = ?`).join(', ');
  db.prepare(`UPDATE guilds SET ${cols} WHERE guild_id = ?`).run(...Object.values(updates), guildId);

  res.json({ ok: true });
});

module.exports = router;
