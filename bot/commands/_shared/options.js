const { ChannelType } = require('discord.js');

function requiredUser(name, description) {
  return option => option.setName(name).setDescription(description).setRequired(true);
}

function optionalUser(name, description) {
  return option => option.setName(name).setDescription(description);
}

function requiredString(name, description, maxLength) {
  return option => {
    option.setName(name).setDescription(description).setRequired(true);
    if (maxLength) option.setMaxLength(maxLength);
    return option;
  };
}

function optionalString(name, description, maxLength) {
  return option => {
    option.setName(name).setDescription(description);
    if (maxLength) option.setMaxLength(maxLength);
    return option;
  };
}

function optionalTextChannel(name, description) {
  return option => option
    .setName(name)
    .setDescription(description)
    .addChannelTypes(ChannelType.GuildText);
}

function requiredTextChannel(name, description) {
  return option => optionalTextChannel(name, description).setRequired(true);
}

module.exports = {
  optionalString,
  optionalTextChannel,
  optionalUser,
  requiredString,
  requiredTextChannel,
  requiredUser,
};
