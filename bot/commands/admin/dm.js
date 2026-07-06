const { SlashCommandBuilder } = require('discord.js');
const { adminCommand } = require('../_shared/command');
const { modLog } = require('../../utils/modLog');

module.exports = adminCommand({
  data: new SlashCommandBuilder()
    .setName('dm')
    .setDescription('Send a DM to a user as the bot')
    .addUserOption(o => o.setName('user').setDescription('User to DM').setRequired(true))
    .addStringOption(o => o.setName('message').setDescription('Message to send').setRequired(true)),

  async execute(interaction, db) {
    const target = interaction.options.getUser('user');
    const message = interaction.options.getString('message');

    try {
      await target.send(message);
      await modLog(interaction.guild, db, { action: 'DM', moderator: interaction.user, target, extra: message });
      return interaction.reply({ content: `DM sent to **${target.tag}**.`, ephemeral: true });
    } catch (err) {
      console.error('[dm]', err);
      return interaction.reply({ content: 'Failed to DM that user. They may have DMs disabled.', ephemeral: true });
    }
  },
});
