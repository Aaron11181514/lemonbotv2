/**
 * Returns true ONLY if the member is listed in admin_users OR has a role
 * listed in admin_roles in the DB. Discord permissions (including
 * Administrator and server owner) are intentionally ignored.
 *
 * @param {import('discord.js').GuildMember} member
 * @param {import('better-sqlite3').Database} db
 * @param {string} guildId
 * @returns {boolean}
 */
function isAdmin(member, db, guildId) {
  const row = db.prepare('SELECT admin_roles, admin_users FROM guilds WHERE guild_id = ?').get(guildId);
  if (!row) return false;

  let adminRoles, adminUsers;
  try { adminRoles = JSON.parse(row.admin_roles); } catch { adminRoles = []; }
  try { adminUsers = JSON.parse(row.admin_users); } catch { adminUsers = []; }

  if (Array.isArray(adminUsers) && adminUsers.includes(member.id)) return true;
  if (Array.isArray(adminRoles) && adminRoles.length > 0) {
    return member.roles.cache.some(role => adminRoles.includes(role.id));
  }

  return false;
}

module.exports = { isAdmin };
