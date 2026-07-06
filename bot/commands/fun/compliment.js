const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { publicCommand } = require('../_shared/command');
const { pickRandom, readArray } = require('../_shared/randomList');

const FALLBACK = ['You are wonderful!'];

module.exports = publicCommand({
  data: new SlashCommandBuilder()
    .setName('compliment')
    .setDescription('Give someone a compliment!')
    .addUserOption(o => o.setName('user').setDescription('Who to compliment (defaults to you)')),

  async execute(interaction) {
    const target = interaction.options.getUser('user') ?? interaction.user;
    const compliment = pickRandom(readArray('fun-compliment.json', 'compliments', FALLBACK));

    const embed = new EmbedBuilder()
      .setColor(0x57f287)
      .setTitle(`💚 Compliment — ${target.username}`)
      .setDescription(compliment)
      .setThumbnail(target.displayAvatarURL({ dynamic: true }));

    return interaction.reply({ embeds: [embed] });
  },
});
