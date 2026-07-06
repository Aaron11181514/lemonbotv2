const fs = require('fs');
const path = require('path');
const { isAdmin } = require('./utils/permCheck');
const { getCustomCommand, runCustomButton, runCustomCommand } = require('./utils/customCommandEngine');

const COMMANDS_DIR = path.join(__dirname, 'commands');

// Map<commandName, commandModule>
const commands = new Map();

/**
 * Recursively collects all .js files under a directory,
 * skipping files that start with '_'.
 */
function collectFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (entry.name.startsWith('_')) continue;
      files.push(...collectFiles(path.join(dir, entry.name)));
    } else if (entry.isFile() && entry.name.endsWith('.js') && !entry.name.startsWith('_')) {
      files.push(path.join(dir, entry.name));
    }
  }
  return files;
}

/**
 * Load (or reload) all commands from the commands directory.
 */
function loadAll() {
  commands.clear();
  for (const file of collectFiles(COMMANDS_DIR)) {
    // Clear require cache so hot-reload picks up changes
    delete require.cache[require.resolve(file)];
    try {
      const cmd = require(file);
      if (!cmd.data || !cmd.execute) {
        console.warn(`[loader] Skipping ${file} — missing data or execute`);
        continue;
      }
      commands.set(cmd.data.name, cmd);
    } catch (err) {
      console.error(`[loader] Failed to load ${file}:`, err);
    }
  }
  console.log(`[loader] Loaded ${commands.size} command(s)`);
}

/**
 * Reload a single command by name.
 * Finds its file by scanning the commands directory.
 */
function reloadCommand(name) {
  for (const file of collectFiles(COMMANDS_DIR)) {
    delete require.cache[require.resolve(file)];
    try {
      const cmd = require(file);
      if (cmd.data && cmd.data.name === name) {
        commands.set(name, cmd);
        console.log(`[loader] Reloaded command: ${name}`);
        return true;
      }
    } catch (err) {
      console.error(`[loader] Failed to reload ${name}:`, err);
      return false;
    }
  }
  console.warn(`[loader] Command not found for reload: ${name}`);
  return false;
}

/**
 * Returns the loaded commands Map (read-only reference).
 */
function getCommands() {
  return commands;
}

/**
 * Attaches the interactionCreate handler to a discord.js Client.
 * Call this once after loadAll().
 */
function attachInteractionHandler(client, db) {
  client.on('interactionCreate', async interaction => {
    if (interaction.isButton() && interaction.customId.startsWith('cc:')) {
      try {
        await runCustomButton(interaction, db);
      } catch (err) {
        console.error('[loader] Error executing custom button:', err);
        const payload = { content: 'An error occurred while running that button.', ephemeral: true };
        if (interaction.replied || interaction.deferred) {
          await interaction.followUp(payload).catch(() => {});
        } else {
          await interaction.reply(payload).catch(() => {});
        }
      }
      return;
    }

    if (!interaction.isChatInputCommand()) return;

    const cmd = commands.get(interaction.commandName);
    if (!cmd) {
      if (!interaction.guildId) return;
      const custom = getCustomCommand(db, interaction.guildId, interaction.commandName);
      if (!custom) return;

      try {
        await runCustomCommand(interaction, db, custom);
      } catch (err) {
        console.error(`[loader] Error executing custom /${interaction.commandName}:`, err);
        const payload = { content: 'An error occurred while running this custom command.', ephemeral: true };
        if (interaction.replied || interaction.deferred) {
          await interaction.followUp(payload).catch(() => {});
        } else {
          await interaction.reply(payload).catch(() => {});
        }
      }
      return;
    }

    // Guild-only enforcement
    if (cmd.guildOnly && !interaction.guild) {
      return interaction.reply({ content: 'This command can only be used in a server.', ephemeral: true });
    }

    // Guild-level enabled check
    if (interaction.guild) {
      const setting = db.prepare(
        'SELECT enabled FROM command_settings WHERE guild_id = ? AND command_name = ?'
      ).get(interaction.guild.id, interaction.commandName);

      if (setting && setting.enabled === 0) {
        return interaction.reply({ content: 'This command is disabled on this server.', ephemeral: true });
      }
    }

    // Admin-only enforcement
    if (cmd.adminOnly) {
      if (!interaction.member || !isAdmin(interaction.member, db, interaction.guild.id)) {
        return interaction.reply({ content: 'You do not have permission to use this command.', ephemeral: true });
      }
    }

    try {
      await cmd.execute(interaction, db);
    } catch (err) {
      console.error(`[loader] Error executing /${interaction.commandName}:`, err);
      const payload = { content: 'An error occurred while running this command.', ephemeral: true };
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(payload).catch(() => {});
      } else {
        await interaction.reply(payload).catch(() => {});
      }
    }
  });
}

module.exports = { loadAll, reloadCommand, getCommands, attachInteractionHandler };
