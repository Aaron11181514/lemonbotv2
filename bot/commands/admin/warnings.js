const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { adminCommand } = require('../_shared/command');
const { listWarnings } = require('../_shared/moderation');

module.exports = adminCommand({
  data: new SlashCommandBuilder()
    .setName('warnings')
    .setDescription('List all warnings for a user')
    .addUserOption(o => o.setName('user').setDescription('User to look up').setRequired(true)),

  async execute(interaction, db) {
    const target = interaction.options.getUser('user');
    const warns = listWarnings(db, interaction.guild.id, target.id);

    if (!warns.length) {
      return interaction.reply({ content: `**${target.tag}** has no warnings.`, ephemeral: true });
    }

    const lines = warns.map((w, i) => {
      const date = new Date(w.created_at * 1000).toLocaleDateString();
      return `**#${i + 1}** — ${w.reason} *(by <@${w.moderator_id}> on ${date})*`;
    }).join('\n');

    const embed = new EmbedBuilder()
      .setColor(0xffa500)
      .setTitle(`Warnings — ${target.tag}`)
      .setDescription(lines)
      .setFooter({ text: `Total: ${warns.length}` });

    return interaction.reply({ embeds: [embed], ephemeral: true });
  },
});
