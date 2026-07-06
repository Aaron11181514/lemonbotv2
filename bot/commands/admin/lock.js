const { SlashCommandBuilder, ChannelType } = require('discord.js');
const { adminCommand } = require('../_shared/command');
const { modLog } = require('../../utils/modLog');

module.exports = adminCommand({
  data: new SlashCommandBuilder()
    .setName('lock')
    .setDescription('Remove Send Messages from @everyone in a channel')
    .addChannelOption(o => o.setName('channel').setDescription('Channel to lock (defaults to current)').addChannelTypes(ChannelType.GuildText)),

  async execute(interaction, db) {
    const channel = interaction.options.getChannel('channel') ?? interaction.channel;

    try {
      await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: false });
      await modLog(interaction.guild, db, { action: 'Lock', moderator: interaction.user, extra: `#${channel.name}` });
      return interaction.reply({ content: `🔒 Locked <#${channel.id}>.`, ephemeral: true });
    } catch (err) {
      console.error('[lock]', err);
      return interaction.reply({ content: 'Failed to lock channel.', ephemeral: true });
    }
  },
});
