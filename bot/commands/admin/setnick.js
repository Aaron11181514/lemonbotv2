const { SlashCommandBuilder } = require('discord.js');
const { adminCommand } = require('../_shared/command');

module.exports = adminCommand({
  data: new SlashCommandBuilder()
    .setName('setnick')
    .setDescription('Change a user\'s nickname')
    .addUserOption(o => o.setName('user').setDescription('Target user').setRequired(true))
    .addStringOption(o => o.setName('nickname').setDescription('New nickname (leave empty to reset)')),

  async execute(interaction) {
    const target   = interaction.options.getMember('user');
    const nickname = interaction.options.getString('nickname') ?? null;

    if (!target) {
      return interaction.reply({ content: 'User not found in this server.', ephemeral: true });
    }

    try {
      await target.setNickname(nickname);
      const msg = nickname
        ? `Set **${target.user.username}**'s nickname to **${nickname}**.`
        : `Reset **${target.user.username}**'s nickname.`;
      return interaction.reply({ content: msg, ephemeral: true });
    } catch {
      return interaction.reply({
        content: `Couldn't change that nickname — I may not have permission to modify this user (they may be higher in the role hierarchy).`,
        ephemeral: true,
      });
    }
  },
});
