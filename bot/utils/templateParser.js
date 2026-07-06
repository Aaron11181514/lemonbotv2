/**
 * Replaces template tokens in a string with Discord context values.
 * Supported tokens: {user}, {server}, {channel}, {count}
 * Unknown tokens are left as-is (stripped of braces gracefully).
 */
function parse(template, context = {}) {
  const { member, guild, channel } = context;

  return template.replace(/\{(\w+)\}/g, (match, token) => {
    switch (token) {
      case 'user':
        return member ? `<@${member.id}>` : match;
      case 'server':
        return guild ? guild.name : match;
      case 'channel':
        return channel ? `<#${channel.id}>` : match;
      case 'count':
        return guild ? String(guild.memberCount) : match;
      default:
        return match;
    }
  });
}

module.exports = { parse };
