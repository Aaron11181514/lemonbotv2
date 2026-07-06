const { SlashCommandBuilder, ChannelType } = require('discord.js');
const { adminCommand } = require('../_shared/command');
const { modLog } = require('../../utils/modLog');

module.exports = adminCommand({
  data: new SlashCommandBuilder()
    .setName('unlock')
    .setDescription('Restore Send Messages to @everyone in a channel')
    .addChannelOption(o => o.setName('channel').setDescription('Channel to unlock (defaults to current)').addChannelTypes(ChannelType.GuildText)),

  async execute(interaction, db) {
    const channel = interaction.options.getChannel('channel') ?? interaction.channel;

    try {
      await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: null });
      await modLog(interaction.guild, db, { action: 'Unlock', moderator: interaction.user, extra: `#${channel.name}` });
      return interaction.reply({ content: `🔓 Unlocked <#${channel.id}>.`, ephemeral: true });
    } catch (err) {
      console.error('[unlock]', err);
      return interaction.reply({ content: 'Failed to unlock channel.', ephemeral: true });
    }
  },
});
