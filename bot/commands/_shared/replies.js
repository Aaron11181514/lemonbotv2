async function replyEphemeral(interaction, content) {
  return interaction.reply({ content, ephemeral: true });
}

async function editEphemeral(interaction, content) {
  return interaction.editReply(content);
}

async function deferEphemeral(interaction) {
  return interaction.deferReply({ ephemeral: true });
}

async function sendFailure(interaction, content) {
  if (interaction.deferred || interaction.replied) {
    return interaction.editReply(content).catch(() => interaction.followUp({ content, ephemeral: true }).catch(() => {}));
  }
  return interaction.reply({ content, ephemeral: true });
}

module.exports = { deferEphemeral, editEphemeral, replyEphemeral, sendFailure };
