const { Router } = require('express');
const { z } = require('zod');
const db = require('../../bot/db');
const { writeSignal } = require('../utils/signal');

const router = Router();

function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: result.error.issues[0].message });
    req.body = result.data;
    next();
  };
}

const MATCH_TYPES    = ['exact', 'contains', 'startswith', 'regex'];
const RESPONSE_TYPES = ['text', 'embed', 'dm', 'reply', 'react', 'random', 'random_reply'];

const TriggerCreateSchema = z.object({
  trigger_text:     z.string().max(500),
  match_type:       z.enum(MATCH_TYPES).default('exact'),
  response:         z.string().min(1).max(4000),
  response_type:    z.enum(RESPONSE_TYPES).default('text'),
  cooldown_seconds: z.number().int().min(0).max(86400).default(0),
  chance:           z.number().int().min(1).max(100).default(100),
  enabled:          z.boolean().default(true),
});

const TriggerUpdateSchema = TriggerCreateSchema.partial();

// GET /api/triggers/:guildId
router.get('/:guildId', (req, res) => {
  const triggers = db.prepare(
    'SELECT * FROM triggers WHERE guild_id = ? ORDER BY created_at DESC'
  ).all(req.params.guildId);
  res.json(triggers);
});

// POST /api/triggers/:guildId
router.post('/:guildId', validate(TriggerCreateSchema), (req, res) => {
  const { guildId } = req.params;
  const { trigger_text, match_type, response, response_type, cooldown_seconds, chance, enabled } = req.body;

  const result = db.prepare(`
    INSERT INTO triggers (guild_id, trigger_text, match_type, response, response_type, cooldown_seconds, chance, enabled)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(guildId, trigger_text, match_type, response, response_type, cooldown_seconds, chance, enabled ? 1 : 0);

  writeSignal('trigger', guildId);
  res.status(201).json({ id: result.lastInsertRowid });
});

// PUT /api/triggers/:guildId/:id
router.put('/:guildId/:id', validate(TriggerUpdateSchema), (req, res) => {
  const { guildId, id } = req.params;

  if (Object.keys(req.body).length === 0) {
    return res.status(400).json({ error: 'No valid fields provided' });
  }

  const existing = db.prepare('SELECT id FROM triggers WHERE id = ? AND guild_id = ?').get(id, guildId);
  if (!existing) return res.status(404).json({ error: 'Trigger not found' });

  const updates = { ...req.body };
  if (updates.enabled !== undefined) updates.enabled = updates.enabled ? 1 : 0;

  const cols = Object.keys(updates).map(k => `${k} = ?`).join(', ');
  db.prepare(`UPDATE triggers SET ${cols} WHERE id = ? AND guild_id = ?`).run(...Object.values(updates), id, guildId);

  writeSignal('trigger', guildId);
  res.json({ ok: true });
});

// POST /api/triggers/:guildId/bulk
router.post('/:guildId/bulk', (req, res) => {
  const { guildId } = req.params;
  const items = req.body;

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Body must be a non-empty array of triggers' });
  }

  const insert = db.prepare(`
    INSERT INTO triggers (guild_id, trigger_text, match_type, response, response_type, cooldown_seconds, chance, enabled)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const results = [];
  const errors = [];

  const insertMany = db.transaction(() => {
    for (let i = 0; i < items.length; i++) {
      const parsed = TriggerCreateSchema.safeParse(items[i]);
      if (!parsed.success) {
        errors.push({ index: i, error: parsed.error.issues[0].message });
        continue;
      }
      const { trigger_text, match_type, response, response_type, cooldown_seconds, chance, enabled } = parsed.data;
      const r = insert.run(guildId, trigger_text, match_type, response, response_type, cooldown_seconds, chance, enabled ? 1 : 0);
      results.push({ index: i, id: r.lastInsertRowid });
    }
  });

  insertMany();
  writeSignal('trigger', guildId);
  res.status(201).json({ created: results.length, errors });
});

// DELETE /api/triggers/:guildId/:id
router.delete('/:guildId/:id', (req, res) => {
  const { guildId, id } = req.params;

  const existing = db.prepare('SELECT id FROM triggers WHERE id = ? AND guild_id = ?').get(id, guildId);
  if (!existing) return res.status(404).json({ error: 'Trigger not found' });

  db.prepare('DELETE FROM triggers WHERE id = ? AND guild_id = ?').run(id, guildId);
  writeSignal('trigger', guildId);
  res.json({ ok: true });
});

module.exports = router;
