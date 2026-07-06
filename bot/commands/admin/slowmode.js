const { SlashCommandBuilder, ChannelType } = require('discord.js');
const { adminCommand } = require('../_shared/command');
const { modLog } = require('../../utils/modLog');

module.exports = adminCommand({
  data: new SlashCommandBuilder()
    .setName('slowmode')
    .setDescription('Set slowmode on a channel')
    .addIntegerOption(o => o.setName('seconds').setDescription('Slowmode in seconds (0 to disable)').setRequired(true).setMinValue(0).setMaxValue(21600))
    .addChannelOption(o => o.setName('channel').setDescription('Channel to set slowmode on (defaults to current)').addChannelTypes(ChannelType.GuildText)),

  async execute(interaction, db) {
    const seconds = interaction.options.getInteger('seconds');
    const channel = interaction.options.getChannel('channel') ?? interaction.channel;

    try {
      await channel.setRateLimitPerUser(seconds);
      const msg = seconds === 0 ? `Slowmode disabled in <#${channel.id}>.` : `Slowmode set to **${seconds}s** in <#${channel.id}>.`;
      await modLog(interaction.guild, db, { action: 'Slowmode', moderator: interaction.user, extra: `${seconds}s in #${channel.name}` });
      return interaction.reply({ content: msg, ephemeral: true });
    } catch (err) {
      console.error('[slowmode]', err);
      return interaction.reply({ content: 'Failed to set slowmode.', ephemeral: true });
    }
  },
});
