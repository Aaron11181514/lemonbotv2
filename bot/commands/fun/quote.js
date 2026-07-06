const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { publicCommand } = require('../_shared/command');
const { pickRandom, readArray } = require('../_shared/randomList');

const FALLBACK = [{ text: 'The best time for a new beginning is now.', author: 'Unknown' }];

module.exports = publicCommand({
  data: new SlashCommandBuilder()
    .setName('quote')
    .setDescription('Get a random inspirational or funny quote'),

  async execute(interaction) {
    const { text, author } = pickRandom(readArray('fun-quote.json', 'quotes', FALLBACK));

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setDescription(`*"${text}"*`)
      .setFooter({ text: `— ${author}` });

    return interaction.reply({ embeds: [embed] });
  },
});
