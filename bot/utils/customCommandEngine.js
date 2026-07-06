const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  PermissionsBitField,
  SlashCommandBuilder,
} = require('discord.js');
const { build } = require('./embedBuilder');
const { runPythonCommand } = require('./pythonCommandRunner');

const CUSTOM_ID_PREFIX = 'cc';
const OPTION_NAME_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/;

function parseWorkflow(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  try { return JSON.parse(raw); } catch { return null; }
}

function getCustomCommand(db, guildId, name) {
  return db.prepare(
    'SELECT * FROM custom_commands WHERE guild_id = ? AND name = ? AND enabled = 1'
  ).get(guildId, name);
}

function getCustomCommandById(db, id) {
  return db.prepare('SELECT * FROM custom_commands WHERE id = ? AND enabled = 1').get(id);
}

function getCustomCommandsForGuild(db, guildId, enabledOnly = true) {
  return db.prepare(
    `SELECT * FROM custom_commands WHERE guild_id = ?${enabledOnly ? ' AND enabled = 1' : ''} ORDER BY name ASC`
  ).all(guildId);
}

function customCommandToSlashData(command) {
  const workflow = parseWorkflow(command.workflow_json) || {};
  const builder = new SlashCommandBuilder()
    .setName(command.name)
    .setDescription(command.description || `Custom command: ${command.name}`);

  const args = (Array.isArray(workflow.args) ? workflow.args : [])
    .filter(arg => OPTION_NAME_RE.test(String(arg.name || '')))
    .sort((a, b) => Number(Boolean(b.required)) - Number(Boolean(a.required)))
    .slice(0, 25);
  for (const arg of args) {
    const apply = option => option
      .setName(String(arg.name || '').slice(0, 32))
      .setDescription(String(arg.description || arg.name || 'Option').slice(0, 100))
      .setRequired(Boolean(arg.required));

    if (arg.type === 'integer') builder.addIntegerOption(apply);
    else if (arg.type === 'number') builder.addNumberOption(apply);
    else if (arg.type === 'boolean') builder.addBooleanOption(apply);
    else if (arg.type === 'user') builder.addUserOption(apply);
    else if (arg.type === 'channel') builder.addChannelOption(apply);
    else if (arg.type === 'role') builder.addRoleOption(apply);
    else builder.addStringOption(apply);
  }

  return builder.toJSON();
}

function renderTemplate(text, interaction) {
  return build(String(text ?? ''), {
    member: interaction.member,
    guild: interaction.guild,
    channel: interaction.channel,
  });
}

function pickRandom(options) {
  const clean = Array.isArray(options) ? options.filter(Boolean) : [];
  if (!clean.length) return '';
  return clean[Math.floor(Math.random() * clean.length)];
}

function resolveActionText(action, interaction) {
  if (!action) return '';
  if (action.type === 'random') return renderTemplate(pickRandom(action.options), interaction);
  return renderTemplate(action.content, interaction);
}

function buttonStyle(style) {
  return {
    primary: ButtonStyle.Primary,
    secondary: ButtonStyle.Secondary,
    success: ButtonStyle.Success,
    danger: ButtonStyle.Danger,
  }[style] ?? ButtonStyle.Primary;
}

function buildComponents(commandId, workflow) {
  const buttons = Array.isArray(workflow.buttons) ? workflow.buttons.slice(0, 5) : [];
  if (!buttons.length) return [];

  const row = new ActionRowBuilder();
  for (const button of buttons) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`${CUSTOM_ID_PREFIX}:${commandId}:${button.id}`)
        .setLabel(String(button.label || 'Button').slice(0, 80))
        .setStyle(buttonStyle(button.style))
    );
  }
  return [row];
}

function buildComponentsFromButtons(commandId, buttons) {
  const cleanButtons = Array.isArray(buttons) ? buttons.slice(0, 5) : [];
  if (!cleanButtons.length) return [];

  const row = new ActionRowBuilder();
  for (const button of cleanButtons) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`${CUSTOM_ID_PREFIX}:${commandId}:${button.id}`)
        .setLabel(String(button.label || 'Button').slice(0, 80))
        .setStyle(buttonStyle(button.style))
    );
  }
  return [row];
}

function cleanDiscordId(value) {
  return String(value ?? '').replace(/[<@!#&>]/g, '');
}

function parseColor(value) {
  const raw = String(value || '#5865F2').trim().replace(/^#/, '');
  const parsed = Number.parseInt(raw, 16);
  return Number.isFinite(parsed) ? parsed : 0x5865f2;
}

function buildEmbeds(rawEmbeds) {
  const embeds = Array.isArray(rawEmbeds) ? rawEmbeds.slice(0, 10) : [];
  return embeds.map(raw => {
    const embed = new EmbedBuilder().setColor(parseColor(raw?.color));
    if (raw?.title) embed.setTitle(String(raw.title).slice(0, 256));
    if (raw?.description) embed.setDescription(String(raw.description).slice(0, 4096));
    if (raw?.footer) embed.setFooter({ text: String(raw.footer).slice(0, 2048) });
    if (raw?.image) embed.setImage(String(raw.image));
    if (raw?.thumbnail) embed.setThumbnail(String(raw.thumbnail));

    const fields = Array.isArray(raw?.fields) ? raw.fields.slice(0, 25) : [];
    for (const field of fields) {
      embed.addFields({
        name: String(field?.name ?? '\u200b').slice(0, 256) || '\u200b',
        value: String(field?.value ?? '\u200b').slice(0, 1024) || '\u200b',
        inline: Boolean(field?.inline),
      });
    }
    return embed;
  });
}

function buildMessagePayload(commandId, action, options = {}) {
  const content = String(action?.content ?? '').slice(0, 2000);
  const embeds = buildEmbeds(action?.embeds);
  const payload = {
    content: content || (embeds.length ? undefined : '\u200b'),
    embeds,
    components: buildComponentsFromButtons(commandId, action?.buttons),
    allowedMentions: { parse: ['users', 'roles', 'everyone'] },
  };
  if (options.allowEphemeral) payload.ephemeral = Boolean(action?.ephemeral);
  return payload;
}

async function runAction(interaction, action, components = []) {
  const content = resolveActionText(action, interaction) || '\u200b';
  const payload = { content, components, allowedMentions: { parse: ['users', 'roles', 'everyone'] } };

  if (action?.type === 'reply') return interaction.reply(payload);
  if (interaction.replied || interaction.deferred) return interaction.followUp(payload);
  return interaction.reply(payload);
}

function loadCommandState(db, command) {
  const rows = db.prepare(
    'SELECT key, value_json FROM custom_command_state WHERE guild_id = ? AND command_id = ?'
  ).all(command.guild_id, command.id);

  const vars = {};
  for (const row of rows) {
    try {
      vars[row.key] = JSON.parse(row.value_json);
    } catch {
      vars[row.key] = row.value_json;
    }
  }
  return vars;
}

function saveCommandState(db, command, updates) {
  if (!updates || typeof updates !== 'object') return;

  const upsert = db.prepare(`
    INSERT INTO custom_command_state (guild_id, command_id, key, value_json, updated_at)
    VALUES (?, ?, ?, ?, unixepoch())
    ON CONFLICT(guild_id, command_id, key) DO UPDATE SET
      value_json = excluded.value_json,
      updated_at = excluded.updated_at
  `);
  const remove = db.prepare(
    'DELETE FROM custom_command_state WHERE guild_id = ? AND command_id = ? AND key = ?'
  );

  const write = db.transaction(entries => {
    for (const [key, value] of entries) {
      const cleanKey = String(key).slice(0, 80);
      if (value === null) remove.run(command.guild_id, command.id, cleanKey);
      else upsert.run(command.guild_id, command.id, cleanKey, JSON.stringify(value));
    }
  });

  write(Object.entries(updates));
}

function roleSummary(member) {
  const roles = member?.roles?.cache;
  if (!roles) return [];
  return roles
    .filter(role => role.id !== member.guild.id)
    .map(role => ({ id: role.id, name: role.name, mention: `<@&${role.id}>` }));
}

function readSlashArgs(interaction, workflow) {
  if (!interaction?.isChatInputCommand?.()) return {};
  const definitions = Array.isArray(workflow?.args) ? workflow.args : [];
  const args = {};

  for (const arg of definitions) {
    const name = arg.name;
    if (!name) continue;

    let value = null;
    if (arg.type === 'integer') value = interaction.options.getInteger(name);
    else if (arg.type === 'number') value = interaction.options.getNumber(name);
    else if (arg.type === 'boolean') value = interaction.options.getBoolean(name);
    else if (arg.type === 'user') {
      const user = interaction.options.getUser(name);
      value = user ? {
        id: user.id,
        username: user.username,
        tag: user.tag,
        mention: `<@${user.id}>`,
      } : null;
    } else if (arg.type === 'channel') {
      const channel = interaction.options.getChannel(name);
      value = channel ? {
        id: channel.id,
        name: channel.name,
        mention: `<#${channel.id}>`,
      } : null;
    } else if (arg.type === 'role') {
      const role = interaction.options.getRole(name);
      value = role ? {
        id: role.id,
        name: role.name,
        mention: `<@&${role.id}>`,
      } : null;
    } else {
      value = interaction.options.getString(name);
    }

    if (value === null || value === undefined || value === '') {
      value = arg.defaultValue ?? null;
    }
    args[name] = value;
  }

  return args;
}

function pythonContext(interaction, event, vars) {
  const member = interaction.member;
  const user = interaction.user;
  const sourceMessage = interaction.message;
  return {
    user: {
      id: user?.id ?? null,
      username: user?.username ?? '',
      tag: user?.tag ?? '',
      mention: user?.id ? `<@${user.id}>` : '',
    },
    member: {
      id: user?.id ?? null,
      nickname: member?.nickname ?? null,
      display_name: member?.displayName ?? user?.username ?? '',
      roles: roleSummary(member),
      joined_at: member?.joinedTimestamp ?? null,
    },
    server: {
      id: interaction.guild?.id,
      name: interaction.guild?.name,
    },
    channel: {
      id: interaction.channel?.id,
      name: interaction.channel?.name,
      mention: interaction.channel ? `<#${interaction.channel.id}>` : '',
    },
    message: sourceMessage ? {
      id: sourceMessage.id,
      content: sourceMessage.content ?? '',
      author_id: sourceMessage.author?.id ?? null,
      channel_id: sourceMessage.channelId,
    } : {},
    args: interaction.args ?? {},
    event,
    vars,
  };
}

async function fetchTextChannel(guild, channelId) {
  const channel = await guild.channels.fetch(cleanDiscordId(channelId)).catch(() => null);
  if (!channel?.isTextBased()) throw new Error(`Channel ${channelId} is not available.`);
  return channel;
}

async function fetchChannelMessage(interaction, messageId) {
  const channel = interaction.channel;
  if (!channel?.messages) throw new Error('This channel does not support messages.');
  return channel.messages.fetch(cleanDiscordId(messageId)).catch(() => null);
}

async function fetchGuildMember(guild, userId) {
  const member = await guild.members.fetch(cleanDiscordId(userId)).catch(() => null);
  if (!member) throw new Error(`Member ${userId} is not in this server.`);
  return member;
}

function findRole(guild, roleIdOrName) {
  const clean = cleanDiscordId(roleIdOrName);
  return guild.roles.cache.get(clean)
    || guild.roles.cache.find(role => role.name.toLowerCase() === String(roleIdOrName).toLowerCase());
}

function parseJson(raw, fallback = {}) {
  if (!raw) return fallback;
  try { return JSON.parse(raw); } catch { return fallback; }
}

function parseDelaySeconds(value) {
  if (typeof value === 'number') return Math.max(1, Math.floor(value));
  const raw = String(value ?? '').trim().toLowerCase();
  if (/^\d+$/.test(raw)) return Number(raw);

  const match = raw.match(/^(\d+)\s*(s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days)$/);
  if (!match) return null;
  const amount = Number(match[1]);
  const unit = match[2][0];
  if (unit === 's') return amount;
  if (unit === 'm') return amount * 60;
  if (unit === 'h') return amount * 60 * 60;
  if (unit === 'd') return amount * 24 * 60 * 60;
  return null;
}

function originFromInteraction(interaction) {
  return {
    kind: 'interaction',
    client: interaction.client,
    guild: interaction.guild,
    guildId: interaction.guildId,
    channel: interaction.channel,
    user: interaction.user,
    member: interaction.member,
    message: interaction.message ?? null,
    interaction,
  };
}

function originFromMessage(message) {
  return {
    kind: 'message',
    client: message.client,
    guild: message.guild,
    guildId: message.guild?.id,
    channel: message.channel,
    user: message.author,
    member: message.member,
    message,
    interaction: null,
  };
}

async function originFromTimer(client, timer) {
  const guild = await client.guilds.fetch(timer.guild_id).catch(() => null);
  const channel = guild && timer.channel_id
    ? await guild.channels.fetch(timer.channel_id).catch(() => null)
    : null;
  const user = timer.user_id
    ? await client.users.fetch(timer.user_id).catch(() => null)
    : null;
  const member = guild && timer.user_id
    ? await guild.members.fetch(timer.user_id).catch(() => null)
    : null;
  return {
    kind: 'timer',
    client,
    guild,
    guildId: timer.guild_id,
    channel,
    user,
    member,
    message: null,
    interaction: null,
  };
}

function hasOriginPermission(origin, permission) {
  if (origin.interaction?.memberPermissions?.has(permission)) return true;
  if (origin.member?.permissions?.has(permission)) return true;
  return false;
}

async function fetchSourceMessage(origin, messageId) {
  const channel = origin.channel;
  if (!channel?.messages) throw new Error('This channel does not support messages.');
  return channel.messages.fetch(cleanDiscordId(messageId)).catch(() => null);
}

async function executePythonAction(origin, command, action, db) {
  const type = action?.type;
  const requirePermission = permission => {
    if (hasOriginPermission(origin, permission)) return;
    throw new Error(`Missing permission for ${type}.`);
  };

  if (type === 'message' || type === 'reply') {
    const payload = buildMessagePayload(command.id, action, { allowEphemeral: true });
    if (origin.kind === 'interaction') {
      if (type === 'reply' && action.message_id) {
        const message = await fetchSourceMessage(origin, action.message_id);
        if (message) return message.reply(payload);
      }
      if (origin.interaction.replied || origin.interaction.deferred) return origin.interaction.followUp(payload);
      return origin.interaction.reply(payload);
    }

    if (type === 'reply') {
      const message = action.message_id
        ? await fetchSourceMessage(origin, action.message_id)
        : origin.message;
      if (message) return message.reply(payload);
    }
    if (!origin.channel?.send) throw new Error('No channel available for message action.');
    return origin.channel.send(buildMessagePayload(command.id, action));
  }

  if (type === 'channel_message') {
    const channel = await fetchTextChannel(origin.guild, action.channel_id);
    return channel.send(buildMessagePayload(command.id, action));
  }

  if (type === 'dm') {
    const user = await origin.client.users.fetch(cleanDiscordId(action.user_id));
    return user.send(buildMessagePayload(command.id, action));
  }

  if (type === 'react') {
    const message = action.message_id
      ? await fetchSourceMessage(origin, action.message_id)
      : origin.message;
    if (!message) throw new Error('Message not found for reaction.');
    return message.react(String(action.emoji));
  }

  if (type === 'edit_message') {
    const message = await fetchSourceMessage(origin, action.message_id);
    if (!message) throw new Error('Message not found for edit.');
    return message.edit(buildMessagePayload(command.id, action));
  }

  if (type === 'delete_message') {
    requirePermission(PermissionsBitField.Flags.ManageMessages);
    const message = await fetchSourceMessage(origin, action.message_id);
    if (!message) throw new Error('Message not found for delete.');
    return message.delete();
  }

  if (type === 'pin_message' || type === 'unpin_message') {
    requirePermission(PermissionsBitField.Flags.ManageMessages);
    const message = await fetchSourceMessage(origin, action.message_id);
    if (!message) throw new Error('Message not found for pin action.');
    return type === 'pin_message' ? message.pin() : message.unpin();
  }

  if (type === 'give_role' || type === 'remove_role') {
    requirePermission(PermissionsBitField.Flags.ManageRoles);
    const member = await fetchGuildMember(origin.guild, action.user_id);
    const role = findRole(origin.guild, action.role);
    if (!role) throw new Error(`Role ${action.role} was not found.`);
    return type === 'give_role' ? member.roles.add(role) : member.roles.remove(role);
  }

  if (type === 'timeout') {
    requirePermission(PermissionsBitField.Flags.ModerateMembers);
    const member = await fetchGuildMember(origin.guild, action.user_id);
    const seconds = Math.min(Math.max(Number(action.duration_seconds) || 0, 1), 28 * 24 * 60 * 60);
    return member.timeout(seconds * 1000, String(action.reason || 'Custom command timeout'));
  }

  if (type === 'kick' || type === 'ban') {
    requirePermission(type === 'kick' ? PermissionsBitField.Flags.KickMembers : PermissionsBitField.Flags.BanMembers);
    const member = await fetchGuildMember(origin.guild, action.user_id);
    return type === 'kick'
      ? member.kick(String(action.reason || 'Custom command kick'))
      : member.ban({ reason: String(action.reason || 'Custom command ban') });
  }

  if (type === 'cancel_timer') {
    if (action.timer_id) {
      db.prepare('DELETE FROM custom_command_timers WHERE id = ? AND command_id = ?').run(action.timer_id, command.id);
    } else if (action.name) {
      db.prepare('DELETE FROM custom_command_timers WHERE guild_id = ? AND command_id = ? AND name = ?')
        .run(command.guild_id, command.id, action.name);
    }
    return null;
  }

  if (type === 'stop_listener') {
    if (action.listener_id) {
      db.prepare('DELETE FROM custom_command_listeners WHERE id = ? AND command_id = ?').run(action.listener_id, command.id);
    } else if (action.name) {
      db.prepare('DELETE FROM custom_command_listeners WHERE guild_id = ? AND command_id = ? AND name = ?')
        .run(command.guild_id, command.id, action.name);
    }
    return null;
  }

  return null;
}

function saveTimers(db, command, origin, timers) {
  const rows = Array.isArray(timers) ? timers.slice(0, 10) : [];
  const insert = db.prepare(`
    INSERT INTO custom_command_timers (guild_id, command_id, name, channel_id, user_id, message_id, run_at, data_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const timer of rows) {
    const seconds = parseDelaySeconds(timer.delay);
    if (!seconds) continue;
    insert.run(
      command.guild_id,
      command.id,
      String(timer.name || 'timer').slice(0, 80),
      origin.channel?.id ?? null,
      origin.user?.id ?? null,
      origin.message?.id ?? null,
      Math.floor(Date.now() / 1000) + seconds,
      JSON.stringify(timer.data || {})
    );
  }
}

function saveListeners(db, command, origin, listeners) {
  const rows = Array.isArray(listeners) ? listeners.slice(0, 10) : [];
  const insert = db.prepare(`
    INSERT INTO custom_command_listeners (guild_id, command_id, name, channel_id, user_id, expires_at, data_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  for (const listener of rows) {
    const timeoutSeconds = listener.timeout ? parseDelaySeconds(listener.timeout) : null;
    insert.run(
      command.guild_id,
      command.id,
      String(listener.name || 'message').slice(0, 80),
      listener.channel_id || origin.channel?.id || null,
      listener.user_id || null,
      timeoutSeconds ? Math.floor(Date.now() / 1000) + timeoutSeconds : null,
      JSON.stringify(listener.data || {})
    );
  }
}

async function runPythonWorkflow(origin, db, command, workflow, event) {
  const script = workflow.python?.script ?? '';
  if (!script.trim()) {
    if (origin.interaction) {
      return origin.interaction.reply({ content: 'This custom command has no Python script.', ephemeral: true });
    }
    return null;
  }

  const result = await runPythonCommand({
    script,
    context: pythonContext(origin, event, loadCommandState(db, command)),
  });

  saveCommandState(db, command, result.stateUpdates);
  saveTimers(db, command, origin, result.timers);
  saveListeners(db, command, origin, result.listeners);

  const actions = Array.isArray(result.actions) ? result.actions.slice(0, 10) : [];
  for (const action of actions) {
    await executePythonAction(origin, command, action, db);
  }

  if (!actions.length) {
    if (origin.interaction) return origin.interaction.reply({ content: 'Done.', ephemeral: true });
    return null;
  }

  if (origin.interaction && !origin.interaction.replied && !origin.interaction.deferred) {
    return origin.interaction.reply({ content: 'Done.', ephemeral: true });
  }
}

async function runCustomCommand(interaction, db, command) {
  const workflow = parseWorkflow(command.workflow_json);
  if (!workflow) {
    return interaction.reply({ content: 'This custom command has an invalid workflow.', ephemeral: true });
  }

  if (workflow.mode === 'python') {
    const origin = originFromInteraction(interaction);
    origin.args = readSlashArgs(interaction, workflow);
    return runPythonWorkflow(origin, db, command, workflow, { type: 'command', button_id: null });
  }

  return runAction(interaction, workflow.start, buildComponents(command.id, workflow));
}

async function runCustomButton(interaction, db) {
  const [prefix, commandId, buttonId] = interaction.customId.split(':');
  if (prefix !== CUSTOM_ID_PREFIX || !commandId || !buttonId) return false;

  const command = getCustomCommandById(db, commandId);
  if (!command || command.guild_id !== interaction.guildId) {
    await interaction.reply({ content: 'That custom button is no longer available.', ephemeral: true });
    return true;
  }

  const workflow = parseWorkflow(command.workflow_json);
  if (workflow?.mode === 'python') {
    await runPythonWorkflow(originFromInteraction(interaction), db, command, workflow, { type: 'button', button_id: buttonId });
    return true;
  }

  const button = workflow?.buttons?.find(item => item.id === buttonId);
  if (!button) {
    await interaction.reply({ content: 'That custom button is no longer configured.', ephemeral: true });
    return true;
  }

  await runAction(interaction, button.action, []);
  return true;
}

async function runCustomMessage(message, db) {
  if (message.author.bot || !message.guild) return false;

  const now = Math.floor(Date.now() / 1000);
  db.prepare('DELETE FROM custom_command_listeners WHERE expires_at IS NOT NULL AND expires_at <= ?').run(now);

  const listeners = db.prepare(`
    SELECT *
    FROM custom_command_listeners
    WHERE guild_id = ?
      AND (channel_id IS NULL OR channel_id = ?)
      AND (user_id IS NULL OR user_id = ?)
    ORDER BY created_at ASC
    LIMIT 20
  `).all(message.guild.id, message.channel.id, message.author.id);

  if (!listeners.length) return false;

  for (const listener of listeners) {
    const command = getCustomCommandById(db, listener.command_id);
    if (!command || command.guild_id !== message.guild.id) {
      db.prepare('DELETE FROM custom_command_listeners WHERE id = ?').run(listener.id);
      continue;
    }

    const workflow = parseWorkflow(command.workflow_json);
    if (workflow?.mode !== 'python') continue;

    await runPythonWorkflow(originFromMessage(message), db, command, workflow, {
      type: 'message',
      name: listener.name,
      listener_id: listener.id,
      content: message.content,
      message_id: message.id,
      author_id: message.author.id,
      author_mention: `<@${message.author.id}>`,
      channel_id: message.channel.id,
      created_at: message.createdTimestamp,
      data: parseJson(listener.data_json, {}),
    });
  }

  return true;
}

let timerEngineStarted = false;

function startCustomEventEngine(client, db, log = console) {
  if (timerEngineStarted) return;
  timerEngineStarted = true;

  async function processTimers() {
    const now = Math.floor(Date.now() / 1000);
    const timers = db.prepare(`
      SELECT *
      FROM custom_command_timers
      WHERE run_at <= ?
      ORDER BY run_at ASC
      LIMIT 25
    `).all(now);

    for (const timer of timers) {
      db.prepare('DELETE FROM custom_command_timers WHERE id = ?').run(timer.id);

      try {
        const command = getCustomCommandById(db, timer.command_id);
        if (!command || command.guild_id !== timer.guild_id) continue;

        const workflow = parseWorkflow(command.workflow_json);
        if (workflow?.mode !== 'python') continue;

        const origin = await originFromTimer(client, timer);
        if (!origin.guild) continue;

        await runPythonWorkflow(origin, db, command, workflow, {
          type: 'timer',
          name: timer.name,
          timer_id: timer.id,
          channel_id: timer.channel_id,
          user_id: timer.user_id,
          message_id: timer.message_id,
          created_at: Date.now(),
          data: parseJson(timer.data_json, {}),
        });
      } catch (err) {
        log.error?.('Custom command timer failed', { err, timerId: timer.id });
      }
    }
  }

  setInterval(() => {
    processTimers().catch(err => log.error?.('Custom command timer loop failed', { err }));
  }, 5000);

  processTimers().catch(err => log.error?.('Custom command timer loop failed', { err }));
}

module.exports = {
  customCommandToSlashData,
  getCustomCommand,
  getCustomCommandsForGuild,
  runCustomButton,
  runCustomCommand,
  runCustomMessage,
  startCustomEventEngine,
};
