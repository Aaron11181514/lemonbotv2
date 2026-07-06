const { SlashCommandBuilder } = require('discord.js');
const { adminCommand } = require('../_shared/command');
const { fetchGuildMember } = require('../_shared/moderation');
const { deferEphemeral } = require('../_shared/replies');
const { modLog } = require('../../utils/modLog');

module.exports = adminCommand({
  data: new SlashCommandBuilder()
    .setName('role')
    .setDescription('Add or remove a role from a user')
    .addUserOption(o => o.setName('user').setDescription('Target user').setRequired(true))
    .addRoleOption(o => o.setName('role').setDescription('Role to add or remove').setRequired(true))
    .addStringOption(o =>
      o.setName('action')
        .setDescription('add or remove')
        .setRequired(true)
        .addChoices(
          { name: 'add', value: 'add' },
          { name: 'remove', value: 'remove' }
        )
    ),

  async execute(interaction, db) {
    const target = interaction.options.getUser('user');
    const role = interaction.options.getRole('role');
    const action = interaction.options.getString('action');

    await deferEphemeral(interaction);

    try {
      const member = await fetchGuildMember(interaction.guild, target.id);
      if (!member) return interaction.editReply('User is not in this server.');

      if (action === 'add') {
        await member.roles.add(role);
      } else {
        await member.roles.remove(role);
      }

      await modLog(interaction.guild, db, {
        action: `Role ${action === 'add' ? 'Add' : 'Remove'}`,
        moderator: interaction.user,
        target,
        extra: `Role: ${role.name}`,
      });

      return interaction.editReply(`${action === 'add' ? 'Added' : 'Removed'} role **${role.name}** ${action === 'add' ? 'to' : 'from'} **${target.tag}**.`);
    } catch (err) {
      console.error('[role]', err);
      return interaction.editReply('Failed to update role. Check my role hierarchy and permissions.');
    }
  },
});
