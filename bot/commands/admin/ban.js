const { SlashCommandBuilder } = require('discord.js');
const { adminCommand } = require('../_shared/command');
const { deferEphemeral } = require('../_shared/replies');
const { modLog } = require('../../utils/modLog');

module.exports = adminCommand({
  data: new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Ban a user from the server')
    .addUserOption(o => o.setName('user').setDescription('User to ban').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for the ban'))
    .addIntegerOption(o => o.setName('delete_days').setDescription('Days of messages to delete (0–7)').setMinValue(0).setMaxValue(7)),

  async execute(interaction, db) {
    const target = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason') ?? 'No reason provided';
    const deleteDays = interaction.options.getInteger('delete_days') ?? 0;

    await deferEphemeral(interaction);

    try {
      await interaction.guild.members.ban(target, { reason, deleteMessageDays: deleteDays });
      await modLog(interaction.guild, db, { action: 'Ban', moderator: interaction.user, target, reason });
      return interaction.editReply(`Banned **${target.tag}**.`);
    } catch (err) {
      console.error('[ban]', err);
      return interaction.editReply('Failed to ban user. Check my role hierarchy and permissions.');
    }
  },
});
