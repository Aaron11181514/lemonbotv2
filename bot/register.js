/**
 * Standalone script to push all slash commands to every guild the bot is in.
 *
 *   node bot/register.js
 *
 * This intentionally uses guild-scoped commands instead of global commands so
 * command updates appear quickly and can later diverge per server.
 */
require('dotenv').config();
const { Client, GatewayIntentBits, REST, Routes } = require('discord.js');
const fs = require('fs');
const path = require('path');
const db = require('./db');
const { customCommandToSlashData, getCustomCommandsForGuild } = require('./utils/customCommandEngine');

const COMMANDS_DIR = path.join(__dirname, 'commands');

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

function loadCommandData() {
  const commandData = [];

  for (const file of collectFiles(COMMANDS_DIR)) {
    try {
      const cmd = require(file);
      if (!cmd.data || !cmd.execute) continue;
      commandData.push(cmd.data.toJSON());
    } catch (err) {
      console.error(`Failed to load ${file}:`, err);
    }
  }

  return commandData;
}

function loadCommandDataForGuild(guildId) {
  const data = loadCommandData();
  for (const command of getCustomCommandsForGuild(db, guildId, true)) {
    data.push(customCommandToSlashData(command));
  }
  return data;
}

async function fetchGuildIds(token) {
  const client = new Client({ intents: [GatewayIntentBits.Guilds] });

  try {
    const ready = new Promise(resolve => client.once('ready', resolve));
    await client.login(token);
    await ready;
    return client.guilds.cache.map(guild => ({ id: guild.id, name: guild.name }));
  } finally {
    client.destroy();
  }
}

async function main() {
  const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID } = process.env;

  if (!DISCORD_TOKEN || !CLIENT_ID) {
    console.error('Missing DISCORD_TOKEN or CLIENT_ID in .env');
    process.exit(1);
  }

  const rest = new REST().setToken(DISCORD_TOKEN);

  console.log('Clearing global slash commands...');
  await rest.put(Routes.applicationCommands(CLIENT_ID), { body: [] });

  const guilds = GUILD_ID
    ? [{ id: GUILD_ID, name: GUILD_ID }]
    : await fetchGuildIds(DISCORD_TOKEN);

  if (!guilds.length) {
    console.warn('No guilds found. Global commands were cleared; no guild commands registered.');
    return;
  }

  for (const guild of guilds) {
    const guildCommandData = loadCommandDataForGuild(guild.id);
    console.log(`Registering ${guildCommandData.length} command(s) to guild ${guild.name} (${guild.id})...`);
    await rest.put(Routes.applicationGuildCommands(CLIENT_ID, guild.id), { body: guildCommandData });
  }

  console.log(`Done. Registered per-server commands in ${guilds.length} guild(s).`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
