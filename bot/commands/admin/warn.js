const { SlashCommandBuilder } = require('discord.js');
const { adminCommand } = require('../_shared/command');
const { addWarning, countWarnings } = require('../_shared/moderation');
const { deferEphemeral } = require('../_shared/replies');
const { modLog } = require('../../utils/modLog');

module.exports = adminCommand({
  data: new SlashCommandBuilder()
    .setName('warn')
    .setDescription('Warn a user')
    .addUserOption(o => o.setName('user').setDescription('User to warn').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason for the warning').setRequired(true)),

  async execute(interaction, db) {
    const target = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason');

    await deferEphemeral(interaction);
    addWarning(db, interaction.guild.id, target.id, interaction.user.id, reason);
    const warnCount = countWarnings(db, interaction.guild.id, target.id);

    // DM the warned user
    target.send(`You have been warned in **${interaction.guild.name}**.\n**Reason:** ${reason}\nYou now have **${warnCount}** warning(s).`).catch(() => {});

    await modLog(interaction.guild, db, { action: 'Warn', moderator: interaction.user, target, reason, extra: `Total warnings: ${warnCount}` });
    return interaction.editReply(`Warned **${target.tag}**. They now have **${warnCount}** warning(s).`);
  },
});
