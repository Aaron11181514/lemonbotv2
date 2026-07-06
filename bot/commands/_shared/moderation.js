function fetchGuildMember(guild, userId) {
  return guild.members.fetch(userId).catch(() => null);
}

function countWarnings(db, guildId, userId) {
  return db.prepare(
    'SELECT COUNT(*) as count FROM warns WHERE guild_id = ? AND user_id = ?'
  ).get(guildId, userId).count;
}

function listWarnings(db, guildId, userId) {
  return db.prepare(
    'SELECT * FROM warns WHERE guild_id = ? AND user_id = ? ORDER BY created_at DESC'
  ).all(guildId, userId);
}

function addWarning(db, guildId, userId, moderatorId, reason) {
  db.prepare(`
    INSERT INTO warns (guild_id, user_id, moderator_id, reason)
    VALUES (?, ?, ?, ?)
  `).run(guildId, userId, moderatorId, reason);
}

function clearWarnings(db, guildId, userId) {
  return db.prepare(
    'DELETE FROM warns WHERE guild_id = ? AND user_id = ?'
  ).run(guildId, userId).changes;
}

function saveMute(db, guildId, userId, expiresAt, reason) {
  db.prepare(`
    INSERT INTO mutes (guild_id, user_id, expires_at, reason)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(guild_id, user_id) DO UPDATE SET
      expires_at = excluded.expires_at,
      reason = excluded.reason
  `).run(guildId, userId, expiresAt, reason);
}

function clearMute(db, guildId, userId) {
  db.prepare('DELETE FROM mutes WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
}

function parseDuration(str) {
  const match = str.trim().match(/^(\d+)(s|m|h|d)$/i);
  if (!match) return null;

  const value = parseInt(match[1], 10);
  const unit = match[2].toLowerCase();
  const multipliers = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  return value * multipliers[unit];
}

module.exports = {
  addWarning,
  clearMute,
  clearWarnings,
  countWarnings,
  fetchGuildMember,
  listWarnings,
  parseDuration,
  saveMute,
};
