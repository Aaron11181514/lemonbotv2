const { SlashCommandBuilder } = require('discord.js');
const { adminCommand } = require('../_shared/command');
const { modLog } = require('../../utils/modLog');

module.exports = adminCommand({
  data: new SlashCommandBuilder()
    .setName('say')
    .setDescription('Make the bot say a message in this channel')
    .addStringOption(o => o
      .setName('message')
      .setDescription('Message content')
      .setRequired(true)
      .setMaxLength(2000))
    .addStringOption(o => o
      .setName('message_id')
      .setDescription('Optional message ID in this channel to reply to')),

  async execute(interaction, db) {
    const message = interaction.options.getString('message');
    const messageId = interaction.options.getString('message_id');

    try {
      if (messageId) {
        const target = await interaction.channel.messages.fetch(messageId).catch(() => null);
        if (!target) {
          return interaction.reply({
            content: 'I could not find that message ID in this channel.',
            ephemeral: true,
          });
        }

        await target.reply({
          content: message,
          allowedMentions: { parse: ['users', 'roles', 'everyone'], repliedUser: false },
        });
      } else {
        await interaction.channel.send({
          content: message,
          allowedMentions: { parse: ['users', 'roles', 'everyone'] },
        });
      }

      await modLog(interaction.guild, db, {
        action: 'Say',
        moderator: interaction.user,
        extra: messageId ? `Replied to ${messageId} in <#${interaction.channel.id}>` : `In <#${interaction.channel.id}>`,
      });

      return interaction.reply({ content: 'Message sent.', ephemeral: true });
    } catch (err) {
      console.error('[say]', err);
      return interaction.reply({
        content: 'Failed to send message. Check my permissions in this channel.',
        ephemeral: true,
      });
    }
  },
});
