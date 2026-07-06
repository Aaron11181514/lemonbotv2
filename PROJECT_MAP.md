# Project Map

Quick reference for the slim LemonBot build.

---

## Entry Points
| File | Purpose |
|------|---------|
| `bot/index.js` | Bot startup, trigger listener, chokidar signal watcher |
| `bot/loader.js` | Slash command loader and interaction handler |
| `bot/register.js` | Slash command registration with Discord |
| `bot/db.js` | SQLite connection and core schema |
| `panel/server.js` | Express API server |
| `panel/client/src/main.jsx` | React SPA entry |
| `panel/client/src/App.jsx` | Panel navigation, auth, toast wrapper |

---

## Bot Logic - `bot/utils/`
| File | Purpose |
|------|---------|
| `config.js` | In-memory config cache; `loadConfig` / `reloadConfig` / `saveConfig` |
| `cooldown.js` | Per-user trigger cooldown tracking |
| `permCheck.js` | Admin/permission checks |
| `embedBuilder.js` | Shared Discord embed helpers |
| `llamaClient.js` | Local AI helper used by `/ask` |
| `modLog.js` | Moderation logging |
| `customCommandEngine.js` | Runtime for wizard-built commands and buttons |
| `pythonCommandRunner.js` | Trusted Python subprocess runner for wizard Python mode |
| `templateParser.js` | Message template variable substitution |
| `logger.js` | Winston logger wrapper |

---

## Bot Commands - `bot/commands/`
| Folder | Commands |
|--------|----------|
| `admin/` | announce, ban, clearwarns, dm, kick, lock, mute, purge, role, say, serverinfo, setnick, slowmode, unlock, unmute, userinfo, warn, warnings |
| `fun/` | 8ball, ask, coinflip, compliment, help, ping, poll, quote, roast, roll |
| `_shared/` | Command factories, option builders, reply helpers, moderation data helpers, random-list loaders |

Economy, RPG, fishing, XP, points, drops, crafting/items, and party-game commands have been removed from this build.

---

## Panel API Routes - `panel/routes/`
| File | Endpoints |
|------|-----------|
| `guilds.js` | `/api/guilds/*` - guild config |
| `commands.js` | `/api/commands/*` - per-guild command enable/disable |
| `customCommands.js` | `/api/custom-commands/*` - command wizard CRUD and per-server registration |
| `triggers.js` | `/api/triggers/*` - auto-response triggers |
| `scripts.js` | `/api/scripts/*` - script source editor |
| `funlists.js` | `/api/funlists/*` - editable response pools for kept fun commands |

Signal util: `panel/utils/signal.js` - `writeSignal()` triggers bot hot-reload via chokidar.

---

## Panel UI Pages - `panel/client/src/pages/`
| File | Page |
|------|------|
| `Triggers.jsx` | Auto-response trigger editor |
| `Commands.jsx` | Per-guild command toggles |
| `CommandWizard.jsx` | Block/simple-text custom slash command builder |
| `FunLists.jsx` | Response-pool editor for kept fun commands |
| `ScriptEditor.jsx` | Live script editor |
| `AdminSettings.jsx` | Panel-level settings |

Shared API client: `panel/client/src/api.js` - fetch wrappers.

---

## Data Files - `data/`
| File | Purpose |
|------|---------|
| `fun-8ball.json` | `/8ball` response pool |
| `fun-compliment.json` | `/compliment` response pool |
| `fun-quote.json` | `/quote` response pool |
| `fun-roast.json` | `/roast` response pool |
| `bot.db` | SQLite database, created at runtime |

---

## Database Tables
Defined in `bot/db.js`:

`guilds`, `triggers`, `command_settings`, `warns`, `mutes`

Existing databases may still contain old tables from previous versions, but this build no longer creates or uses them.

---

## Hot-Reload Flow
```text
Panel saves file
  -> writeSignal(...)                       [panel/utils/signal.js]
  -> chokidar detects reload-signal.json    [bot/index.js]
  -> reload command/config or trigger cache
```
