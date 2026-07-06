/**
 * Base shape every command module must export:
 *
 * module.exports = {
 *   data: SlashCommandBuilder,  // discord.js builder instance
 *   guildOnly: true,            // if true, only usable in guilds
 *   adminOnly: false,           // if true, runs isAdmin() check before execute
 *   async execute(interaction, db) { ... }
 * };
 *
 * This file is documentation only — nothing is instantiated here.
 * Import it in commands to get JSDoc type hints if desired.
 */

/**
 * @typedef {Object} Command
 * @property {import('discord.js').SlashCommandBuilder} data
 * @property {boolean} guildOnly
 * @property {boolean} adminOnly
 * @property {(interaction: import('discord.js').ChatInputCommandInteraction, db: import('better-sqlite3').Database) => Promise<void>} execute
 */

module.exports = {};
