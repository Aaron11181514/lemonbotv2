function defineCommand({ data, guildOnly = true, adminOnly = false, execute }) {
  if (!data || typeof execute !== 'function') {
    throw new TypeError('Commands require data and execute.');
  }

  if (adminOnly && typeof data.setDefaultMemberPermissions === 'function') {
    data.setDefaultMemberPermissions(0);
  }

  return { data, guildOnly, adminOnly, execute };
}

function adminCommand(options) {
  return defineCommand({ guildOnly: true, ...options, adminOnly: true });
}

function publicCommand(options) {
  return defineCommand({ adminOnly: false, ...options });
}

module.exports = { defineCommand, adminCommand, publicCommand };
