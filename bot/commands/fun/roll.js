const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { publicCommand } = require('../_shared/command');

/**
 * Parses dice notation like "2d6", "1d20", "4d8+2"
 * Returns { count, sides, modifier } or null if invalid.
 */
function parseDice(str) {
  const match = str.trim().toLowerCase().match(/^(\d+)d(\d+)([+-]\d+)?$/);
  if (!match) return null;
  const count = parseInt(match[1]);
  const sides = parseInt(match[2]);
  const modifier = match[3] ? parseInt(match[3]) : 0;
  if (count < 1 || count > 100 || sides < 2 || sides > 1000) return null;
  return { count, sides, modifier };
}

module.exports = publicCommand({
  data: new SlashCommandBuilder()
    .setName('roll')
    .setDescription('Roll dice using standard notation')
    .addStringOption(o =>
      o.setName('dice')
        .setDescription('Dice notation, e.g. 2d6, 1d20, 4d8+2')
        .setRequired(true)
    ),

  async execute(interaction) {
    const input = interaction.options.getString('dice');
    const parsed = parseDice(input);

    if (!parsed) {
      return interaction.reply({ content: 'Invalid dice notation. Try something like `2d6`, `1d20`, or `4d8+2`.', ephemeral: true });
    }

    const { count, sides, modifier } = parsed;
    const rolls = Array.from({ length: count }, () => Math.floor(Math.random() * sides) + 1);
    const total = rolls.reduce((a, b) => a + b, 0) + modifier;

    const breakdown = rolls.join(' + ') + (modifier !== 0 ? ` ${modifier >= 0 ? '+' : ''}${modifier}` : '');

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle(`🎲 Rolling ${input.toUpperCase()}`)
      .addFields(
        { name: 'Rolls', value: rolls.map(r => `\`${r}\``).join(' '), inline: false },
        { name: 'Total', value: `**${total}**${modifier !== 0 ? ` (${breakdown})` : ''}`, inline: false },
      );

    return interaction.reply({ embeds: [embed] });
  }
});
