const { SlashCommandBuilder } = require('discord.js');
const { adminCommand } = require('../_shared/command');
const { deferEphemeral } = require('../_shared/replies');
const { modLog } = require('../../utils/modLog');

module.exports = adminCommand({
  data: new SlashCommandBuilder()
    .setName('purge')
    .setDescription('Bulk delete messages')
    .addIntegerOption(o => o.setName('count').setDescription('Number of messages to delete (max 100)').setMinValue(1).setMaxValue(100))
    .addStringOption(o => o.setName('message_id').setDescription('Delete a specific message by ID'))
    .addUserOption(o => o.setName('user').setDescription('Delete last N messages from this user')),

  async execute(interaction, db) {
    await deferEphemeral(interaction);

    const messageId = interaction.options.getString('message_id');
    const targetUser = interaction.options.getUser('user');
    const count = interaction.options.getInteger('count') ?? 10;

    try {
      if (messageId) {
        const msg = await interaction.channel.messages.fetch(messageId).catch(() => null);
        if (!msg) return interaction.editReply('Message not found.');
        await msg.delete();
        await modLog(interaction.guild, db, { action: 'Purge (single)', moderator: interaction.user, extra: `Message ID: ${messageId}` });
        return interaction.editReply('Message deleted.');
      }

      let messages = await interaction.channel.messages.fetch({ limit: 100 });

      if (targetUser) {
        messages = messages.filter(m => m.author.id === targetUser.id).first(count);
      } else {
        messages = messages.first(count);
      }

      // Discord only allows bulk delete for messages < 14 days old
      const deleted = await interaction.channel.bulkDelete(messages, true);
      await modLog(interaction.guild, db, {
        action: 'Purge',
        moderator: interaction.user,
        target: targetUser ?? undefined,
        extra: `Deleted ${deleted.size} message(s)`,
      });

      return interaction.editReply(`Deleted ${deleted.size} message(s).`);
    } catch (err) {
      console.error('[purge]', err);
      return interaction.editReply('Failed to delete messages. Make sure they are under 14 days old.');
    }
  },
});
