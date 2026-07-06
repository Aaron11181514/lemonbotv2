// In-memory cooldown tracker keyed by "triggerId:guildId:userId"
const cooldowns = new Map();

function _key(triggerId, guildId, userId) {
  return `${triggerId}:${guildId}:${userId}`;
}

function isOnCooldown(triggerId, guildId, userId) {
  const expiry = cooldowns.get(_key(triggerId, guildId, userId));
  if (!expiry) return false;
  if (Date.now() < expiry) return true;
  cooldowns.delete(_key(triggerId, guildId, userId));
  return false;
}

function setCooldown(triggerId, guildId, userId, seconds) {
  if (seconds <= 0) return;
  cooldowns.set(_key(triggerId, guildId, userId), Date.now() + seconds * 1000);
}

module.exports = { isOnCooldown, setCooldown };
