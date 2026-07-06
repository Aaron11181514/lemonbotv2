const { SlashCommandBuilder } = require('discord.js');
const { adminCommand } = require('../_shared/command');
const { fetchGuildMember } = require('../_shared/moderation');
const { deferEphemeral } = require('../_shared/replies');
const { modLog } = require('../../utils/modLog');

module.exports = adminCommand({
  data: new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Kick a user from the server')
    .addUserOption(o => o.setName('user').setDescription('User to kick').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for the kick')),

  async execute(interaction, db) {
    const target = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason') ?? 'No reason provided';

    await deferEphemeral(interaction);

    try {
      const member = await fetchGuildMember(interaction.guild, target.id);
      if (!member) return interaction.editReply('User is not in this server.');
      await member.kick(reason);
      await modLog(interaction.guild, db, { action: 'Kick', moderator: interaction.user, target, reason });
      return interaction.editReply(`Kicked **${target.tag}**.`);
    } catch (err) {
      console.error('[kick]', err);
      return interaction.editReply('Failed to kick user. Check my role hierarchy and permissions.');
    }
  },
});
