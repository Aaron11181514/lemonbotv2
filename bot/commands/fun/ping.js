const { SlashCommandBuilder } = require('discord.js');
const { publicCommand } = require('../_shared/command');

module.exports = publicCommand({
  data: new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Check bot latency'),
  guildOnly: false,

  async execute(interaction) {
    const sent = await interaction.reply({ content: 'Pinging...', fetchReply: true });
    const latency = sent.createdTimestamp - interaction.createdTimestamp;
    const wsLatency = interaction.client.ws.ping;
    await interaction.editReply(`Pong! Round-trip: **${latency}ms** | WebSocket: **${wsLatency}ms**`);
  }
});
