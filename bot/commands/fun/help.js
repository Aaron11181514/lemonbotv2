const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const fs = require('fs');
const path = require('path');
const { publicCommand } = require('../_shared/command');

const COMMANDS_DIR = path.join(__dirname, '..');

function collectCommands() {
  const results = [];

  function scan(dir, category) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (entry.name.startsWith('_')) continue;
        scan(path.join(dir, entry.name), entry.name);
      } else if (entry.isFile() && entry.name.endsWith('.js') && !entry.name.startsWith('_')) {
        try {
          delete require.cache[require.resolve(path.join(dir, entry.name))];
          const cmd = require(path.join(dir, entry.name));
          if (cmd.data) {
            results.push({
              name:     cmd.data.name,
              description: cmd.data.description ?? '',
              category: category ?? 'misc',
              adminOnly: cmd.adminOnly ?? false,
            });
          }
        } catch { /* skip broken files */ }
      }
    }
  }

  scan(COMMANDS_DIR, null);
  return results;
}

module.exports = publicCommand({
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('List all available commands'),

  async execute(interaction, db) {
    const all = collectCommands();

    // Build a set of disabled command names for this guild
    const disabled = new Set(
      db.prepare(
        'SELECT command_name FROM command_settings WHERE guild_id = ? AND enabled = 0'
      ).all(interaction.guild.id).map(r => r.command_name)
    );

    // Filter out disabled and group by category
    const enabled = all.filter(c => !disabled.has(c.name));
    const categories = [...new Set(enabled.map(c => c.category))].sort();

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('📖 Available Commands')
      .setFooter({ text: `${enabled.length} command${enabled.length !== 1 ? 's' : ''} available` })
      .setTimestamp();

    for (const cat of categories) {
      const cmds = enabled.filter(c => c.category === cat);
      const lines = cmds.map(c => `\`/${c.name}\` — ${c.description}`).join('\n');
      embed.addFields({
        name: cat.charAt(0).toUpperCase() + cat.slice(1),
        value: lines || 'No commands',
      });
    }

    return interaction.reply({ embeds: [embed], ephemeral: true });
  },
});
