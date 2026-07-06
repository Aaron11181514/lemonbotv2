const { EmbedBuilder } = require('discord.js');
const { parse } = require('./templateParser');

/**
 * Builds a discord.js MessagePayload options object from either:
 *   - A plain string  → returns { content: string }
 *   - A JSON string   → parses embed definition, returns { embeds: [EmbedBuilder] }
 *   - An object       → treated as embed definition directly
 *
 * Embed JSON format:
 * {
 *   "title": "Hello {user}!",
 *   "description": "Welcome to **{server}**",
 *   "color": "#5865F2",
 *   "footer": "Have fun!",
 *   "thumbnail": "https://...",
 *   "image": "https://...",
 *   "fields": [{ "name": "Field", "value": "Value", "inline": true }]
 * }
 */
function build(response, context = {}) {
  let definition;

  if (typeof response === 'string') {
    // Try parsing as JSON embed
    const trimmed = response.trim();
    if (trimmed.startsWith('{')) {
      try {
        definition = JSON.parse(trimmed);
      } catch {
        // Not valid JSON — treat as plain text
        return { content: parse(response, context) };
      }
    } else {
      return { content: parse(response, context) };
    }
  } else if (typeof response === 'object' && response !== null) {
    definition = response;
  } else {
    return { content: String(response) };
  }

  const embed = new EmbedBuilder();

  if (definition.title)       embed.setTitle(parse(definition.title, context));
  if (definition.description) embed.setDescription(parse(definition.description, context));
  if (definition.footer)      embed.setFooter({ text: parse(definition.footer, context) });
  if (definition.thumbnail)   embed.setThumbnail(definition.thumbnail);
  if (definition.image)       embed.setImage(definition.image);

  if (definition.color) {
    // Accept hex strings like "#5865F2" or integers
    const color = typeof definition.color === 'string'
      ? parseInt(definition.color.replace('#', ''), 16)
      : definition.color;
    embed.setColor(color);
  }

  if (Array.isArray(definition.fields)) {
    for (const field of definition.fields) {
      embed.addFields({
        name: parse(String(field.name ?? ''), context),
        value: parse(String(field.value ?? ''), context),
        inline: Boolean(field.inline)
      });
    }
  }

  return { embeds: [embed] };
}

module.exports = { build };
