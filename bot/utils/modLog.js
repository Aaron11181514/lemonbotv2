const { EmbedBuilder } = require('discord.js');

/**
 * Posts a mod-log embed to the guild's configured log_channel.
 * Silently does nothing if no log channel is set or the channel can't be found.
 *
 * @param {import('discord.js').Guild} guild
 * @param {import('better-sqlite3').Database} db
 * @param {{ action: string, moderator: import('discord.js').User, target?: import('discord.js').User, reason?: string, extra?: string }} opts
 */
async function modLog(guild, db, { action, moderator, target, reason, extra }) {
  const row = db.prepare('SELECT log_channel FROM guilds WHERE guild_id = ?').get(guild.id);
  if (!row || !row.log_channel) return;

  const channel = guild.channels.cache.get(row.log_channel);
  if (!channel || !channel.isTextBased()) return;

  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(`Mod Action — ${action}`)
    .setTimestamp();

  if (target) embed.addFields({ name: 'User', value: `<@${target.id}> (${target.tag})`, inline: true });
  embed.addFields({ name: 'Moderator', value: `<@${moderator.id}> (${moderator.tag})`, inline: true });
  if (reason) embed.addFields({ name: 'Reason', value: reason });
  if (extra)  embed.addFields({ name: 'Details', value: extra });

  await channel.send({ embeds: [embed] }).catch(() => {});
}

module.exports = { modLog };
