const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, '../data/bot.db');

const db = new Database(DB_PATH);

// Enable WAL mode for RPi SD card safety and better concurrent reads.
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS guilds (
    guild_id TEXT PRIMARY KEY,
    guild_name TEXT,
    icon_hash TEXT,
    prefix TEXT DEFAULT '/',
    admin_roles TEXT DEFAULT '[]',
    admin_users TEXT DEFAULT '[]',
    log_channel TEXT,
    created_at INTEGER DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS triggers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    trigger_text TEXT NOT NULL,
    match_type TEXT DEFAULT 'exact',
    response TEXT NOT NULL,
    response_type TEXT DEFAULT 'text',
    cooldown_seconds INTEGER DEFAULT 0,
    chance INTEGER DEFAULT 100,
    enabled INTEGER DEFAULT 1,
    created_at INTEGER DEFAULT (unixepoch()),
    FOREIGN KEY (guild_id) REFERENCES guilds(guild_id)
  );

  CREATE TABLE IF NOT EXISTS command_settings (
    guild_id TEXT NOT NULL,
    command_name TEXT NOT NULL,
    enabled INTEGER DEFAULT 1,
    custom_config TEXT DEFAULT '{}',
    PRIMARY KEY (guild_id, command_name)
  );

  CREATE TABLE IF NOT EXISTS warns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    moderator_id TEXT NOT NULL,
    reason TEXT,
    created_at INTEGER DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS mutes (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    expires_at INTEGER,
    reason TEXT,
    PRIMARY KEY (guild_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS custom_commands (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    workflow_json TEXT NOT NULL,
    enabled INTEGER DEFAULT 1,
    created_at INTEGER DEFAULT (unixepoch()),
    updated_at INTEGER DEFAULT (unixepoch()),
    UNIQUE(guild_id, name)
  );

  CREATE TABLE IF NOT EXISTS custom_command_state (
    guild_id TEXT NOT NULL,
    command_id INTEGER NOT NULL,
    key TEXT NOT NULL,
    value_json TEXT,
    updated_at INTEGER DEFAULT (unixepoch()),
    PRIMARY KEY (guild_id, command_id, key),
    FOREIGN KEY (command_id) REFERENCES custom_commands(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS custom_command_timers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    command_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    channel_id TEXT,
    user_id TEXT,
    message_id TEXT,
    run_at INTEGER NOT NULL,
    data_json TEXT DEFAULT '{}',
    created_at INTEGER DEFAULT (unixepoch()),
    FOREIGN KEY (command_id) REFERENCES custom_commands(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS custom_command_listeners (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    command_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    channel_id TEXT,
    user_id TEXT,
    expires_at INTEGER,
    data_json TEXT DEFAULT '{}',
    created_at INTEGER DEFAULT (unixepoch()),
    FOREIGN KEY (command_id) REFERENCES custom_commands(id) ON DELETE CASCADE
  );
`);

// Safe migrations for databases created before the slimmed command set.
try { db.exec("ALTER TABLE guilds ADD COLUMN icon_hash TEXT"); } catch {}
try { db.exec("ALTER TABLE guilds ADD COLUMN admin_users TEXT DEFAULT '[]'"); } catch {}

module.exports = db;
