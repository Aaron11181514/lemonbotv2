const { SlashCommandBuilder } = require('discord.js');
const { adminCommand } = require('../_shared/command');
const { fetchGuildMember, parseDuration, saveMute } = require('../_shared/moderation');
const { deferEphemeral } = require('../_shared/replies');
const { modLog } = require('../../utils/modLog');

module.exports = adminCommand({
  data: new SlashCommandBuilder()
    .setName('mute')
    .setDescription('Timeout a user')
    .addUserOption(o => o.setName('user').setDescription('User to mute').setRequired(true))
    .addStringOption(o => o.setName('duration').setDescription('Duration: 10m, 2h, 1d (max 28d)').setRequired(true))
    .addStringOption(o => o.setName('reason').setDescription('Reason')),

  async execute(interaction, db) {
    const target = interaction.options.getUser('user');
    const durationStr = interaction.options.getString('duration');
    const reason = interaction.options.getString('reason') ?? 'No reason provided';

    const ms = parseDuration(durationStr);
    if (!ms) return interaction.reply({ content: 'Invalid duration. Use formats like `10m`, `2h`, `1d`.', ephemeral: true });

    // Discord max timeout is 28 days
    const MAX_MS = 28 * 24 * 60 * 60 * 1000;
    if (ms > MAX_MS) return interaction.reply({ content: 'Maximum timeout duration is 28 days.', ephemeral: true });

    await deferEphemeral(interaction);

    try {
      const member = await fetchGuildMember(interaction.guild, target.id);
      if (!member) return interaction.editReply('User is not in this server.');

      const expiresAt = Math.floor((Date.now() + ms) / 1000);
      await member.timeout(ms, reason);
      saveMute(db, interaction.guild.id, target.id, expiresAt, reason);

      await modLog(interaction.guild, db, { action: 'Mute', moderator: interaction.user, target, reason, extra: `Duration: ${durationStr}` });
      return interaction.editReply(`Muted **${target.tag}** for ${durationStr}.`);
    } catch (err) {
      console.error('[mute]', err);
      return interaction.editReply('Failed to mute user. Check my role hierarchy and permissions.');
    }
  },
});
