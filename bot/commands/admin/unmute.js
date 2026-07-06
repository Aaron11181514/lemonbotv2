const { SlashCommandBuilder } = require('discord.js');
const { adminCommand } = require('../_shared/command');
const { clearMute, fetchGuildMember } = require('../_shared/moderation');
const { deferEphemeral } = require('../_shared/replies');
const { modLog } = require('../../utils/modLog');

module.exports = adminCommand({
  data: new SlashCommandBuilder()
    .setName('unmute')
    .setDescription('Remove a timeout from a user')
    .addUserOption(o => o.setName('user').setDescription('User to unmute').setRequired(true)),

  async execute(interaction, db) {
    const target = interaction.options.getUser('user');
    await deferEphemeral(interaction);

    try {
      const member = await fetchGuildMember(interaction.guild, target.id);
      if (!member) return interaction.editReply('User is not in this server.');

      await member.timeout(null);
      clearMute(db, interaction.guild.id, target.id);

      await modLog(interaction.guild, db, { action: 'Unmute', moderator: interaction.user, target });
      return interaction.editReply(`Unmuted **${target.tag}**.`);
    } catch (err) {
      console.error('[unmute]', err);
      return interaction.editReply('Failed to unmute user.');
    }
  },
});
