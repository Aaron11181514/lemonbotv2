const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { publicCommand } = require('../_shared/command');

module.exports = publicCommand({
  data: new SlashCommandBuilder()
    .setName('coinflip')
    .setDescription('Flip a coin!'),

  async execute(interaction) {
    const result = Math.random() < 0.5 ? 'Heads' : 'Tails';

    const embed = new EmbedBuilder()
      .setColor(0xfee75c)
      .setTitle(`🪙 ${result}!`)
      .setDescription(result === 'Heads' ? 'The coin landed on **heads**.' : 'The coin landed on **tails**.');

    return interaction.reply({ embeds: [embed] });
  },
});
