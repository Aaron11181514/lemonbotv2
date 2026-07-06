const { SlashCommandBuilder } = require('discord.js');
const { adminCommand } = require('../_shared/command');
const { clearWarnings } = require('../_shared/moderation');
const { modLog } = require('../../utils/modLog');

module.exports = adminCommand({
  data: new SlashCommandBuilder()
    .setName('clearwarns')
    .setDescription('Clear all warnings for a user')
    .addUserOption(o => o.setName('user').setDescription('User to clear').setRequired(true)),

  async execute(interaction, db) {
    const target = interaction.options.getUser('user');
    const changes = clearWarnings(db, interaction.guild.id, target.id);

    await modLog(interaction.guild, db, { action: 'Clear Warnings', moderator: interaction.user, target, extra: `Removed ${changes} warning(s)` });
    return interaction.reply({ content: `Cleared **${changes}** warning(s) for **${target.tag}**.`, ephemeral: true });
  },
});
