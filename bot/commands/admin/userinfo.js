const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { publicCommand } = require('../_shared/command');
const { countWarnings } = require('../_shared/moderation');

module.exports = publicCommand({
  data: new SlashCommandBuilder()
    .setName('userinfo')
    .setDescription('Show info about a user')
    .addUserOption(o => o.setName('user').setDescription('User to look up (defaults to you)')),

  async execute(interaction, db) {
    const target = interaction.options.getUser('user') ?? interaction.user;
    const member = await interaction.guild.members.fetch(target.id).catch(() => null);

    const warnCount = countWarnings(db, interaction.guild.id, target.id);

    const accountAge = Math.floor((Date.now() - target.createdTimestamp) / 86_400_000);
    const joinedAgo = member ? Math.floor((Date.now() - member.joinedTimestamp) / 86_400_000) : null;

    const roles = member
      ? member.roles.cache
          .filter(r => r.id !== interaction.guild.id)
          .sort((a, b) => b.position - a.position)
          .map(r => `<@&${r.id}>`)
          .slice(0, 10)
          .join(' ') || 'None'
      : 'N/A';

    const embed = new EmbedBuilder()
      .setTitle(target.tag)
      .setColor(member?.displayColor || 0x5865f2)
      .setThumbnail(target.displayAvatarURL({ dynamic: true }))
      .setFooter({ text: `ID: ${target.id}` })
      .setTimestamp()
      .addFields(
        { name: 'Account Created', value: `<t:${Math.floor(target.createdTimestamp / 1000)}:D> (${accountAge} days ago)`, inline: true },
        { name: 'Joined Server', value: member ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:D> (${joinedAgo} days ago)` : 'Not in server', inline: true },
        { name: 'Warnings', value: String(warnCount), inline: true },
        { name: `Roles (${member?.roles.cache.size - 1 ?? 0})`, value: roles },
      );

    return interaction.reply({ embeds: [embed] });
  },
});
