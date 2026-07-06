const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { publicCommand } = require('../_shared/command');
const { pickRandom, readArray } = require('../_shared/randomList');

const FALLBACK = ['You are remarkably average.'];

module.exports = publicCommand({
  data: new SlashCommandBuilder()
    .setName('roast')
    .setDescription('Roast someone (friendly/SFW)')
    .addUserOption(o => o.setName('user').setDescription('Who to roast (defaults to you)')),

  async execute(interaction) {
    const target = interaction.options.getUser('user') ?? interaction.user;
    const roast = pickRandom(readArray('fun-roast.json', 'roasts', FALLBACK));

    const embed = new EmbedBuilder()
      .setColor(0xed4245)
      .setTitle(`🔥 Roast — ${target.username}`)
      .setDescription(roast)
      .setThumbnail(target.displayAvatarURL({ dynamic: true }))
      .setFooter({ text: 'All in good fun!' });

    return interaction.reply({ embeds: [embed] });
  },
});
