const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { publicCommand } = require('../_shared/command');
const { pickRandom, readArray } = require('../_shared/randomList');

const FALLBACK = ['Ask again later.'];

module.exports = publicCommand({
  data: new SlashCommandBuilder()
    .setName('8ball')
    .setDescription('Ask the magic 8-ball a question')
    .addStringOption(o => o.setName('question').setDescription('Your question').setRequired(true)),

  async execute(interaction) {
    const question = interaction.options.getString('question');
    const answer = pickRandom(readArray('fun-8ball.json', 'responses', FALLBACK));

    const embed = new EmbedBuilder()
      .setColor(0x2b2d31)
      .setTitle('🎱 Magic 8-Ball')
      .addFields(
        { name: 'Question', value: question },
        { name: 'Answer', value: `*${answer}*` },
      );

    return interaction.reply({ embeds: [embed] });
  },
});
