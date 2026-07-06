const { SlashCommandBuilder } = require('discord.js');
const { publicCommand } = require('../_shared/command');
const { askLlama, getActiveRequests } = require('../../utils/llamaClient');

const MAX_CONCURRENT = 2;
const USER_COOLDOWN_MS = 30_000;
const userCooldowns = new Map();

module.exports = publicCommand({
  data: new SlashCommandBuilder()
    .setName('ask')
    .setDescription('Ask the local AI a question')
    .addStringOption(opt =>
      opt.setName('question')
        .setDescription('What do you want to ask?')
        .setRequired(true)
        .setMaxLength(500)
    ),
  guildOnly: false,

  async execute(interaction) {
    const userId = interaction.user.id;
    const now = Date.now();

    // Per-user cooldown
    const lastUsed = userCooldowns.get(userId) ?? 0;
    const remaining = USER_COOLDOWN_MS - (now - lastUsed);
    if (remaining > 0) {
      const secs = Math.ceil(remaining / 1000);
      return interaction.reply({
        content: `You're on cooldown. Try again in **${secs}s**.`,
        ephemeral: true,
      });
    }

    // Concurrency check before deferring
    if (getActiveRequests() >= MAX_CONCURRENT) {
      return interaction.reply({
        content: `The AI is busy right now (${MAX_CONCURRENT}/${MAX_CONCURRENT} slots in use). Try again in a moment.`,
        ephemeral: true,
      });
    }

    userCooldowns.set(userId, now);

    const question = interaction.options.getString('question');
    await interaction.deferReply();

    try {
      const result = await askLlama(question);

      if (result.busy) {
        return interaction.editReply('The AI is busy right now. Try again in a moment.');
      }

      const answer = result.text.length > 1900
        ? result.text.slice(0, 1900) + '…'
        : result.text;

      await interaction.editReply(`**Q: ${question}**\n\n${answer}`);
    } catch (err) {
      await interaction.editReply('The AI failed to respond. It may be offline — check that `llama-server` is running.');
    }
  },
});
