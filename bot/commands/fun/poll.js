const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { publicCommand } = require('../_shared/command');

const LETTERS = ['🇦', '🇧', '🇨', '🇩', '🇪'];

module.exports = publicCommand({
  data: new SlashCommandBuilder()
    .setName('poll')
    .setDescription('Create a poll with up to 5 options')
    .addStringOption(o => o.setName('question').setDescription('Poll question').setRequired(true))
    .addStringOption(o => o.setName('options').setDescription('Comma-separated options (2–5)').setRequired(true)),

  async execute(interaction) {
    const question = interaction.options.getString('question');
    const raw = interaction.options.getString('options');
    const options = raw.split(',').map(s => s.trim()).filter(Boolean).slice(0, 5);

    if (options.length < 2) {
      return interaction.reply({ content: 'Please provide at least 2 options, separated by commas.', ephemeral: true });
    }

    const fields = options.map((opt, i) => ({ name: `${LETTERS[i]} ${opt}`, value: '\u200b', inline: true }));

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle(`📊 ${question}`)
      .addFields(fields)
      .setFooter({ text: `React to vote • ${options.length} options` })
      .setTimestamp();

    const msg = await interaction.reply({ embeds: [embed], fetchReply: true });

    for (let i = 0; i < options.length; i++) {
      await msg.react(LETTERS[i]);
    }
  },
});
