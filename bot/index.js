require('dotenv').config();
const { Client, GatewayIntentBits } = require('discord.js');
const chokidar = require('chokidar');
const path = require('path');
const fs = require('fs');
const db = require('./db');
const { build } = require('./utils/embedBuilder');
const { isOnCooldown, setCooldown } = require('./utils/cooldown');
const { loadAll, attachInteractionHandler, reloadCommand } = require('./loader');
const { runCustomMessage, startCustomEventEngine } = require('./utils/customCommandEngine');
const { makeLogger } = require('./utils/logger');
const { reloadConfig } = require('./utils/config');

const log = makeLogger('bot');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessageReactions,
  ]
});

// ---------------------------------------------------------------------------
// Trigger cache — per-guild, 5-second TTL
// ---------------------------------------------------------------------------
const triggerCache = new Map();

function getTriggers(guildId) {
  const cached = triggerCache.get(guildId);
  if (cached && Date.now() < cached.expiresAt) return cached.triggers;

  const triggers = db.prepare(
    'SELECT * FROM triggers WHERE guild_id = ? AND enabled = 1'
  ).all(guildId);

  triggerCache.set(guildId, { triggers, expiresAt: Date.now() + 5000 });
  return triggers;
}

function invalidateTriggerCache(guildId) {
  if (guildId) {
    triggerCache.delete(guildId);
  } else {
    triggerCache.clear();
  }
}

// ---------------------------------------------------------------------------
// Hot-reload signal watcher
// ---------------------------------------------------------------------------
const SIGNAL_PATH = path.join(__dirname, '../data/reload-signal.json');

chokidar.watch(SIGNAL_PATH, { ignoreInitial: true }).on('change', () => {
  try {
    const signal = JSON.parse(fs.readFileSync(SIGNAL_PATH, 'utf8'));
    if (signal.type === 'trigger') {
      invalidateTriggerCache(signal.guildId);
      log.info(`Trigger cache invalidated for guild ${signal.guildId}`);
    } else if (signal.type === 'command') {
      reloadCommand(signal.target);
      log.info(`Hot-reloaded command: ${signal.target}`);
    } else if (signal.type === 'config') {
      reloadConfig(signal.target);
      log.info(`Reloaded config: ${signal.target}`);
    }
  } catch (err) {
    log.error('Failed to process reload signal', { err });
  }
});

// ---------------------------------------------------------------------------
// Ready
// ---------------------------------------------------------------------------
const UPSERT_GUILD = db.prepare(`
  INSERT INTO guilds (guild_id, guild_name, icon_hash)
  VALUES (?, ?, ?)
  ON CONFLICT(guild_id) DO UPDATE SET
    guild_name = excluded.guild_name,
    icon_hash  = excluded.icon_hash
`);

client.once('ready', () => {
  log.info(`Ready as ${client.user.tag}`);
  const guildNames = client.guilds.cache.map(g => g.name).join(', ');
  log.info(`Connected to guilds: ${guildNames || '(none)'}`);
  startCustomEventEngine(client, db, log);

  for (const guild of client.guilds.cache.values()) {
    UPSERT_GUILD.run(guild.id, guild.name, guild.icon ?? null);
  }
});

client.on('guildCreate', async guild => {
  log.info(`Joined guild: ${guild.name} (${guild.id})`);
  UPSERT_GUILD.run(guild.id, guild.name, guild.icon ?? null);

  // Insert a default example trigger so the trigger system has something to test
  const existing = db.prepare('SELECT id FROM triggers WHERE guild_id = ? LIMIT 1').get(guild.id);
  if (!existing) {
    db.prepare(`
      INSERT INTO triggers (guild_id, trigger_text, match_type, response, response_type, cooldown_seconds, chance, enabled)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      guild.id,
      'hello bot',
      'contains',
      'Hey {user}! 👋 I\'m online in **{server}**. Use `/help` to see what I can do!',
      'text', 30, 100, 1
    );
  }

  // Send onboarding embed to the first text channel the bot can write in
  const PANEL_PORT = process.env.PANEL_PORT || 3001;
  const { EmbedBuilder } = require('discord.js');

  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(`👋 Thanks for adding me to ${guild.name}!`)
    .setDescription('Here\'s how to get started:')
    .addFields(
      { name: '1️⃣  Register slash commands', value: 'Run `node bot/register.js` to register commands in all servers.' },
      { name: '2️⃣  Open the admin panel', value: `Visit \`http://your-rpi:${PANEL_PORT}\` to configure triggers, commands, and settings.` },
      { name: '3️⃣  Try it out', value: 'Type `/help` in any channel to see all available commands.' },
    )
    .setFooter({ text: 'Use /help anytime to list commands.' });

  try {
    const channel = guild.channels.cache
      .filter(c => c.isTextBased() && !c.isThread() && c.permissionsFor(guild.members.me)?.has('SendMessages'))
      .sort((a, b) => a.position - b.position)
      .first();

    if (channel) await channel.send({ embeds: [embed] });
  } catch (err) {
    log.warn(`Could not send onboarding message to ${guild.name}: ${err.message}`);
  }
});

// ---------------------------------------------------------------------------
// Trigger listener
// ---------------------------------------------------------------------------
client.on('messageCreate', async message => {
  if (message.author.bot) return;
  if (!message.guild) return;

  try {
    await runCustomMessage(message, db);
  } catch (err) {
    log.error('Custom command message listener failed', { err });
  }

  const triggers = getTriggers(message.guild.id);
  if (!triggers.length) return;

  const content = message.content;
  const lower = content.toLowerCase();

  for (const trigger of triggers) {
    const text = trigger.trigger_text.toLowerCase();
    let matched = false;

    if (text.length === 0) {
      matched = true;
    } else {
      switch (trigger.match_type) {
        case 'exact':      matched = lower === text; break;
        case 'contains':   matched = lower.includes(text); break;
        case 'startswith': matched = lower.startsWith(text); break;
        case 'regex': {
          try { matched = new RegExp(trigger.trigger_text, 'i').test(content); }
          catch { matched = false; }
          break;
        }
      }
    }

    if (!matched) continue;
    if (trigger.chance < 100 && Math.random() * 100 > trigger.chance) continue;
    if (isOnCooldown(trigger.id, message.guild.id, message.author.id)) continue;

    const context = { member: message.member, guild: message.guild, channel: message.channel };

    try {
      switch (trigger.response_type) {
        case 'dm':
          await message.author.send(build(trigger.response, context));
          break;

        case 'reply':
          await message.reply(build(trigger.response, context));
          break;

        case 'react': {
          // response field: comma-separated emojis, e.g. "👍,❤️,🔥"
          const emojis = trigger.response.split(',').map(e => e.trim()).filter(Boolean);
          for (const emoji of emojis) {
            await message.react(emoji).catch(() => {}); // skip invalid emojis silently
          }
          break;
        }

        case 'random': {
          // response field: options separated by |||
          const options = trigger.response.split('|||').map(s => s.trim()).filter(Boolean);
          const picked = options[Math.floor(Math.random() * options.length)];
          await message.channel.send(build(picked, context));
          break;
        }

        case 'random_reply': {
          const options = trigger.response.split('|||').map(s => s.trim()).filter(Boolean);
          const picked = options[Math.floor(Math.random() * options.length)];
          await message.reply(build(picked, context));
          break;
        }

        default:
          // 'text' and 'embed' both go through build() which handles both
          await message.channel.send(build(trigger.response, context));
          break;
      }
      log.info(`Trigger fired id=${trigger.id} type=${trigger.response_type} guild=${message.guild.id} user=${message.author.id}`);
    } catch (err) {
      log.error(`Trigger send failed id=${trigger.id}`, { err });
    }

    setCooldown(trigger.id, message.guild.id, message.author.id, trigger.cooldown_seconds);
  }
});

// ---------------------------------------------------------------------------
// Command invocation logging (attached in loader but logged here via event)
// ---------------------------------------------------------------------------
client.on('interactionCreate', interaction => {
  if (!interaction.isChatInputCommand()) return;
  log.info(`Command /${interaction.commandName} by ${interaction.user.tag} in guild ${interaction.guildId}`);
});

// ---------------------------------------------------------------------------
// Error recovery
// ---------------------------------------------------------------------------
client.on('error', err => log.error('Discord client error', { err }));
client.on('warn',  msg => log.warn(msg));

client.on('shardDisconnect', (event, shardId) => {
  log.warn(`Shard ${shardId} disconnected (code ${event.code}) — discord.js will auto-reconnect`);
});

process.on('unhandledRejection', err => log.error('Unhandled rejection', { err }));
process.on('uncaughtException',  err => {
  log.error('Uncaught exception', { err });
  // Give the logger time to flush before PM2 restarts
  setTimeout(() => process.exit(1), 500);
});

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
loadAll();
attachInteractionHandler(client, db);
client.login(process.env.DISCORD_TOKEN);

module.exports = { invalidateTriggerCache };
