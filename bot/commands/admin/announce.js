const { SlashCommandBuilder, EmbedBuilder, ChannelType } = require('discord.js');
const { adminCommand } = require('../_shared/command');
const { modLog } = require('../../utils/modLog');

module.exports = adminCommand({
  data: new SlashCommandBuilder()
    .setName('announce')
    .setDescription('Send a message to a channel as the bot')
    .addChannelOption(o => o.setName('channel').setDescription('Channel to send to').setRequired(true).addChannelTypes(ChannelType.GuildText))
    .addStringOption(o => o.setName('message').setDescription('Message content').setRequired(true))
    .addBooleanOption(o => o.setName('embed').setDescription('Wrap the message in an embed')),

  async execute(interaction, db) {
    const channel = interaction.options.getChannel('channel');
    const message = interaction.options.getString('message');
    const useEmbed = interaction.options.getBoolean('embed') ?? false;

    try {
      if (useEmbed) {
        const embed = new EmbedBuilder()
          .setDescription(message)
          .setColor(0x5865f2)
          .setTimestamp();
        await channel.send({ embeds: [embed] });
      } else {
        await channel.send(message);
      }

      await modLog(interaction.guild, db, { action: 'Announce', moderator: interaction.user, extra: `In <#${channel.id}>` });
      return interaction.reply({ content: `Message sent to <#${channel.id}>.`, ephemeral: true });
    } catch (err) {
      console.error('[announce]', err);
      return interaction.reply({ content: 'Failed to send message. Check my permissions in that channel.', ephemeral: true });
    }
  },
});
