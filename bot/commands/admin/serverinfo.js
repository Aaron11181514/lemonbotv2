const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { publicCommand } = require('../_shared/command');

module.exports = publicCommand({
  data: new SlashCommandBuilder()
    .setName('serverinfo')
    .setDescription('Show information about this server'),

  async execute(interaction) {
    const guild = interaction.guild;
    await guild.fetch();

    const owner = await guild.fetchOwner().catch(() => null);
    const channels = guild.channels.cache;
    const textChannels = channels.filter(c => c.isTextBased() && !c.isThread()).size;
    const voiceChannels = channels.filter(c => c.isVoiceBased()).size;
    const roles = guild.roles.cache.size - 1; // subtract @everyone

    const embed = new EmbedBuilder()
      .setTitle(guild.name)
      .setColor(0x5865f2)
      .setTimestamp()
      .setFooter({ text: `ID: ${guild.id}` });

    if (guild.iconURL()) embed.setThumbnail(guild.iconURL({ dynamic: true }));

    embed.addFields(
      { name: 'Owner', value: owner ? `<@${owner.id}>` : 'Unknown', inline: true },
      { name: 'Members', value: String(guild.memberCount), inline: true },
      { name: 'Roles', value: String(roles), inline: true },
      { name: 'Text Channels', value: String(textChannels), inline: true },
      { name: 'Voice Channels', value: String(voiceChannels), inline: true },
      { name: 'Boost Level', value: `Level ${guild.premiumTier} (${guild.premiumSubscriptionCount} boosts)`, inline: true },
      { name: 'Created', value: `<t:${Math.floor(guild.createdTimestamp / 1000)}:D>`, inline: true },
      { name: 'Verification', value: guild.verificationLevel.toString(), inline: true },
    );

    return interaction.reply({ embeds: [embed] });
  },
});
