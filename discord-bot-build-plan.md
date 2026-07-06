# Discord Bot — Phased Build Plan for Claude Code

> **Instructions for Claude Code:** Build this project phase by phase. Complete all tasks in a phase and confirm before moving to the next. Each phase builds on the last. Do not skip ahead. Ask for clarification if any spec is ambiguous before writing code.

---

## Stack Decisions (Follow These Exactly)

| Layer | Choice | Reason |
|---|---|---|
| Runtime | Node.js 20+ | discord.js ecosystem |
| Bot Library | discord.js v14 | Most maintained, slash command support |
| Admin Panel | Express + Vite/React | Fast local dev, SPA |
| Database | SQLite via `better-sqlite3` | Zero-config, file-based, runs on RPi |
| Config live-reload | `chokidar` + in-memory cache | No bot restart needed on edits |
| Process manager | PM2 | Keep bot + panel alive on RPi |
| Access | Tailscale HTTPS at `https://rpi:<port>` | Pre-existing on user's network |

---

## Project Structure (Target)

```
discord-bot/
├── bot/
│   ├── index.js                  # Entry point, client init
│   ├── loader.js                 # Hot-reload command/trigger loader
│   ├── db.js                     # SQLite connection + helpers
│   ├── commands/
│   │   ├── _base.js              # Base command class
│   │   ├── admin/
│   │   │   ├── purge.js
│   │   │   ├── ban.js
│   │   │   ├── kick.js
│   │   │   ├── mute.js
│   │   │   ├── warn.js
│   │   │   └── ...
│   │   └── fun/
│   │       ├── tod.js            # Truth or Dare
│   │       ├── wyr.js            # Would You Rather
│   │       ├── neverhaveiever.js
│   │       ├── rps.js            # Rock Paper Scissors
│   │       ├── spy.js            # One word game (DMs roles)
│   │       └── ...
│   ├── triggers/
│   │   └── (per-guild trigger scripts, loaded from DB)
│   └── utils/
│       ├── templateParser.js     # {user}, {server} interpolation
│       ├── embedBuilder.js       # Embed + markdown helper
│       └── cooldown.js           # Cooldown tracker
├── panel/
│   ├── server.js                 # Express API
│   ├── routes/
│   │   ├── guilds.js
│   │   ├── triggers.js
│   │   ├── commands.js
│   │   └── settings.js
│   └── client/                   # React SPA (Vite)
│       ├── src/
│       │   ├── App.jsx
│       │   ├── pages/
│       │   │   ├── Triggers.jsx
│       │   │   ├── Commands.jsx
│       │   │   ├── AdminSettings.jsx
│       │   │   └── ScriptEditor.jsx
│       │   └── components/
│       └── vite.config.js
├── data/
│   └── bot.db                    # SQLite database file
├── ecosystem.config.js           # PM2 config
└── package.json
```

---

## Phase 1 — Project Scaffold & Database Foundation

**Goal:** Bare-bones working project. Bot connects to Discord. SQLite schema created. Nothing else yet.

### Tasks

1. **Init project**
   - `npm init`, install: `discord.js`, `better-sqlite3`, `dotenv`, `express`, `chokidar`
   - Create `.env.example` with `DISCORD_TOKEN`, `CLIENT_ID`, `PANEL_PORT=3001`
   - Create `ecosystem.config.js` for PM2 with two apps: `bot` and `panel`

2. **Database schema** — create `bot/db.js` with the following tables:

   ```sql
   -- Guild settings (one row per guild)
   CREATE TABLE IF NOT EXISTS guilds (
     guild_id TEXT PRIMARY KEY,
     guild_name TEXT,
     prefix TEXT DEFAULT '/',
     admin_roles TEXT DEFAULT '[]',   -- JSON array of role IDs
     log_channel TEXT,
     created_at INTEGER DEFAULT (unixepoch())
   );

   -- Trigger words
   CREATE TABLE IF NOT EXISTS triggers (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     guild_id TEXT NOT NULL,
     trigger_text TEXT NOT NULL,       -- the word/phrase to match
     match_type TEXT DEFAULT 'exact',  -- exact | contains | startswith | regex
     response TEXT NOT NULL,           -- supports {user}, {server}, markdown, JSON embed
     response_type TEXT DEFAULT 'text', -- text | embed | dm
     cooldown_seconds INTEGER DEFAULT 0,
     chance INTEGER DEFAULT 100,       -- 1-100 percent
     enabled INTEGER DEFAULT 1,
     created_at INTEGER DEFAULT (unixepoch()),
     FOREIGN KEY (guild_id) REFERENCES guilds(guild_id)
   );

   -- Command overrides per guild (for toggling/customizing preset commands)
   CREATE TABLE IF NOT EXISTS command_settings (
     guild_id TEXT NOT NULL,
     command_name TEXT NOT NULL,
     enabled INTEGER DEFAULT 1,
     custom_config TEXT DEFAULT '{}',  -- JSON for per-command options
     PRIMARY KEY (guild_id, command_name)
   );

   -- Warn log
   CREATE TABLE IF NOT EXISTS warns (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     guild_id TEXT NOT NULL,
     user_id TEXT NOT NULL,
     moderator_id TEXT NOT NULL,
     reason TEXT,
     created_at INTEGER DEFAULT (unixepoch())
   );

   -- Mutes
   CREATE TABLE IF NOT EXISTS mutes (
     guild_id TEXT NOT NULL,
     user_id TEXT NOT NULL,
     expires_at INTEGER,
     reason TEXT,
     PRIMARY KEY (guild_id, user_id)
   );
   ```

3. **Bot entry point** — `bot/index.js`
   - Login with token from `.env`
   - Log `Ready as BotName#0000` on ready
   - Log connected guild names

4. **Verify:** `node bot/index.js` connects successfully with no errors.

---

## Phase 2 — Trigger Word System

**Goal:** Fully working trigger system with hot reload from DB, no panel yet.

### Tasks

1. **Template parser** — `bot/utils/templateParser.js`
   - Replace `{user}` → `@username` mention
   - Replace `{server}` → guild name
   - Replace `{channel}` → #channel-name
   - Replace `{count}` → server member count
   - Sanitize unknown tokens gracefully

2. **Embed builder** — `bot/utils/embedBuilder.js`
   - Accepts either plain markdown string OR JSON embed definition
   - JSON format:
     ```json
     {
       "title": "Hello {user}!",
       "description": "Welcome to **{server}**",
       "color": "#5865F2",
       "footer": "Have fun!",
       "thumbnail": "https://...",
       "fields": [{ "name": "Field", "value": "Value", "inline": true }]
     }
     ```
   - Parses all string values through templateParser

3. **Cooldown tracker** — `bot/utils/cooldown.js`
   - In-memory `Map` keyed by `triggerId:guildId:userId`
   - `isOnCooldown(triggerId, guildId, userId)` → boolean
   - `setCooldown(triggerId, guildId, userId, seconds)`

4. **Trigger listener** — in `bot/index.js` messageCreate handler:
   - On every message, query triggers for that guild from DB (cache with 5-second TTL)
   - Check match type: `exact`, `contains`, `startswith`, `regex`
   - Check `enabled`, cooldown, and chance (roll `Math.random() * 100 <= chance`)
   - Send text or embed response; if `response_type === 'dm'`, DM the author
   - Apply cooldown after firing

5. **Trigger cache invalidation hook** — export a `invalidateTriggerCache(guildId)` function that the panel will call later

6. **Verify:** Manually insert a trigger into SQLite and confirm it fires on message.

---

## Phase 3 — Modular Command System

**Goal:** Slash command framework that auto-registers commands and loads them from files.

### Tasks

1. **Base command class** — `bot/commands/_base.js`
   ```js
   // Every command exports an object matching this shape:
   {
     data: SlashCommandBuilder,  // discord.js builder
     guildOnly: true,
     adminOnly: false,
     async execute(interaction, db) { ... }
   }
   ```

2. **Command loader** — `bot/loader.js`
   - Recursively reads all `.js` files under `bot/commands/`
   - Builds a `Map<commandName, commandModule>`
   - Exports `reloadCommand(name)` for hot-reload
   - On `interactionCreate`, checks `command_settings` table for guild-level enable/disable
   - Checks `adminOnly` against guild's `admin_roles` list

3. **Global command registrar** — `bot/register.js`
   - Standalone script: `node bot/register.js`
   - Reads all commands and pushes them to Discord API via REST
   - Run once after adding new commands

4. **Admin permission check utility** — `bot/utils/permCheck.js`
   - `isAdmin(member, db, guildId)` → checks Discord's `ADMINISTRATOR` perm OR membership in `admin_roles`

5. **Verify:** Create a dummy `/ping` command, register it, confirm it responds.

---

## Phase 4 — Admin Commands

**Goal:** Full suite of server moderation commands.

### Commands to build (each in `bot/commands/admin/`)

| Command | Signature | Notes |
|---|---|---|
| `/purge` | `count: int` OR `message_id: string` OR `user: @user + count: int` | Bulk delete; if message_id given, delete that message; if user given, delete their last N messages |
| `/ban` | `user: @user, reason?: string, delete_days?: int` | Ban + optional message purge |
| `/kick` | `user: @user, reason?: string` | Kick from guild |
| `/mute` | `user: @user, duration: string, reason?: string` | Duration like `10m`, `2h`, `1d`; writes to mutes table; applies Discord timeout |
| `/unmute` | `user: @user` | Remove timeout + clear mutes row |
| `/warn` | `user: @user, reason: string` | Writes to warns table; DMs user warning |
| `/warnings` | `user: @user` | Lists all warns for user from DB |
| `/clearwarns` | `user: @user` | Clears all warns for user |
| `/slowmode` | `channel?: #channel, seconds: int` | Set slowmode (0 to disable) |
| `/lock` | `channel?: #channel` | Remove Send Messages from @everyone |
| `/unlock` | `channel?: #channel` | Restore Send Messages to @everyone |
| `/announce` | `channel: #channel, message: string, embed?: bool` | Bot sends message to a channel; embed flag wraps it in a nice embed |
| `/dm` | `user: @user, message: string` | Admin-only DM a user from the bot |
| `/serverinfo` | — | Rich embed: member count, roles, channels, boost level, owner |
| `/userinfo` | `user?: @user` | Avatar, roles, join date, account age, warn count |
| `/role` | `user: @user, role: @role, action: add\|remove` | Manage roles |

**All admin commands must:**
- Pass through `isAdmin()` check
- Log action to `log_channel` if configured (embed with who/what/when)
- Respond ephemerally on failure

---

## Phase 5 — Fun / Preset Commands

**Goal:** Social and game commands. Some require DM logic.

### Commands to build (each in `bot/commands/fun/`)

#### Simple response commands

| Command | Behavior |
|---|---|
| `/tod` | Randomly picks Truth or Dare from a built-in list (50+ entries each). Optional `@user` target. Embed with color-coded T/D. |
| `/wyr` | Would You Rather — picks a random dilemma from list. Adds 🅰️ 🅱️ reactions automatically. |
| `/neverhaveiever` | Never Have I Ever — picks random statement. Adds ✅ ❌ reactions. |
| `/8ball` | `question: string` — Magic 8-ball with 20 classic responses. |
| `/rps` | `choice: rock\|paper\|scissors` — Bot picks randomly, shows result embed. |
| `/coinflip` | Heads or tails with animated-feel embed. |
| `/roll` | `dice: string` — Parses `2d6`, `1d20`, etc. Shows roll breakdown. |
| `/roast` | `user?: @user` — Picks random roast from list. Friendly/SFW. |
| `/compliment` | `user?: @user` — Random compliment. |
| `/poll` | `question: string, options: string` — Creates a poll embed with reactions A–E. Options are comma-separated. |
| `/quote` | Random inspirational/funny quote from built-in list (100+). |

#### Logic/DM commands

| Command | Behavior |
|---|---|
| `/spy` | `players: @user1 @user2 ... @userN (up to 8)` — Picks one player as "the spy." DMs every non-spy player the secret word. DMs the spy "You are the spy — figure out the word!" Returns a public embed saying the game started with N players, no reveal of who is spy. |
| `/codenames-pair` | `player1: @user, player2: @user` — Assigns one as Spymaster, one as Operative. DMs each their role. Public embed confirms game started. |
| `/trivia` | `category?: string` — Sends a trivia question embed; first to react with correct letter wins. 30-second timeout. |
| `/roulette` | Players react to join (30s window). One random joiner gets "shot" (gets a configurable role briefly, or a DM). |

**All fun commands must:**
- Respect `command_settings` enabled flag per guild
- Be configurable (lists of questions/answers stored in command file so they're editable)

---

## Phase 6 — Admin Panel Backend (Express API)

**Goal:** Express REST API serving the panel. All mutations instantly invalidate bot caches.

### Tasks

1. **Express server** — `panel/server.js`
   - Serve Vite-built React app from `panel/client/dist`
   - Mount routes under `/api`
   - Add basic auth middleware (env var `PANEL_PASSWORD`) — simple password gate for local access
   - CORS: allow only localhost + Tailscale RPI hostname

2. **Routes**

   **`/api/guilds`**
   - `GET /` — List all guilds bot is in (from Discord client, with name/icon)
   - `GET /:guildId` — Get guild settings row
   - `PUT /:guildId` — Update guild settings (admin_roles, log_channel, prefix)

   **`/api/triggers`**
   - `GET /:guildId` — All triggers for guild
   - `POST /:guildId` — Create trigger
   - `PUT /:guildId/:id` — Update trigger (including enable/disable, cooldown, chance)
   - `DELETE /:guildId/:id` — Delete trigger
   - All mutations call `invalidateTriggerCache(guildId)` on the bot

   **`/api/commands`**
   - `GET /:guildId` — List all commands with their guild-specific settings
   - `PUT /:guildId/:commandName` — Update `enabled` or `custom_config`
   - All mutations call `reloadCommand(name)` on the bot

   **`/api/scripts`**
   - `GET /:commandName` — Read raw JS source of a command file
   - `PUT /:commandName` — Write new JS source + hot-reload that command
   - `GET /triggers/:triggerId/script` — Read trigger response script/template
   - `PUT /triggers/:triggerId/script` — Write and auto-invalidate cache

3. **Hot-reload bridge** — Since panel and bot run as separate PM2 processes, use a **file-based signal**: write a `data/reload-signal.json` when a mutation occurs. Bot watches this file with `chokidar` and reloads the relevant piece. No restart, no downtime.

4. **Verify:** Use `curl` to hit all routes and confirm data comes back.

---

## Phase 7 — Admin Panel Frontend (React SPA)

**Goal:** Full-featured, clean admin panel accessible at `https://rpi:<PANEL_PORT>`.

### Layout

```
┌──────────────────────────────────────────────────────┐
│  🤖 BotName Admin         [Server Selector Dropdown] │
├──────────┬───────────────────────────────────────────┤
│ Triggers │ Commands │ Admin Settings │ Script Editor  │
├──────────┴───────────────────────────────────────────┤
│                    (tab content)                      │
└──────────────────────────────────────────────────────┘
```

### Components

1. **Server Selector (global, top bar)**
   - Dropdown listing all guilds the bot is in (with guild icons)
   - Persists selection in `localStorage`
   - All tabs are scoped to selected guild

2. **Triggers Tab**
   - Table of all triggers: columns — Trigger Text, Match Type, Response Preview, Cooldown, Chance %, Status toggle, Edit, Delete
   - "New Trigger" button → modal/drawer with all fields:
     - Trigger text input
     - Match type selector: `exact | contains | startswith | regex`
     - Response textarea (with `{user}` `{server}` helper chips to insert)
     - Response type toggle: `Text | Embed | DM`
     - If Embed selected, show JSON embed builder with live preview
     - Cooldown (seconds) number input
     - Chance (1–100) slider + number
   - Changes save instantly; spinner shows "Applied to Discord ✓"

3. **Commands Tab**
   - Card grid of all registered commands grouped by category (Admin, Fun, etc.)
   - Each card: command name, description, toggle on/off per guild
   - Click card → expand to show `custom_config` JSON editor for that command

4. **Admin Settings Tab**
   - Guild settings form: log channel, admin roles (role picker), prefix
   - Section for mute role configuration
   - Warn threshold settings (e.g., auto-kick at 5 warnings)
   - Save button — live applies

5. **Script Editor Tab**
   - Two sub-tabs: **Commands** and **Triggers**
   - Monaco Editor (or CodeMirror) embedded for syntax-highlighted JS editing
   - File tree on left: list of all command files
   - Load file → edit in editor → "Save & Reload" button → calls `/api/scripts` PUT
   - Warning banner: "Changes are live immediately. Test in a private channel first."
   - Basic undo/redo via editor
   - Trigger scripts sub-tab: select trigger from dropdown → edit its response template → save

6. **Shared UI requirements**
   - Dark theme (Discord-inspired: `#2b2d31` bg, `#5865F2` accent)
   - Toast notifications for success/error
   - Optimistic UI updates
   - Mobile-responsive (so you can admin from phone over Tailscale)

---

## Phase 8 — Live Reload Hardening & Production Setup

**Goal:** Everything runs reliably on the RPi, survives reboots, changes apply instantly.

### Tasks

1. **Hot-reload signal system** (finalize)
   - Bot watches `data/reload-signal.json` via `chokidar`
   - Signal file contains `{ type: 'trigger'|'command', guildId, target }` 
   - Bot routes signal to correct invalidation function
   - Panel API writes signal file after every mutation

2. **PM2 config** — `ecosystem.config.js`
   ```js
   module.exports = {
     apps: [
       { name: 'discord-bot', script: 'bot/index.js', watch: false, env: { NODE_ENV: 'production' } },
       { name: 'panel', script: 'panel/server.js', watch: false, env: { NODE_ENV: 'production' } }
     ]
   };
   ```
   - `pm2 startup` to survive reboots
   - `pm2 save` to persist app list

3. **Panel build**
   - `vite build` output to `panel/client/dist`
   - Express serves `dist` as static files

4. **Tailscale HTTPS**
   - Panel listens on `0.0.0.0` so Tailscale can proxy it
   - Document: run `tailscale cert rpi` if TLS cert needed
   - Confirm accessible at `https://rpi:<PORT>`

5. **Environment hardening**
   - All secrets in `.env`, never committed
   - Panel password auth working
   - Rate-limit API routes (100 req/min)
   - Input validation on all panel API bodies (use `zod`)

6. **Logging**
   - `winston` logger: log to `logs/bot.log` and `logs/panel.log`
   - Log: command invocations, trigger fires, errors, admin actions
   - Log rotation (keep 7 days)

7. **Error recovery**
   - Global uncaught exception handler — log and attempt reconnect
   - Discord client auto-reconnect on disconnect
   - SQLite write-ahead logging (`PRAGMA journal_mode=WAL`) for RPi SD card safety

---

## Phase 9 — Polish, Defaults & Seed Data

**Goal:** Bot is hand-off ready with good defaults.

### Tasks

1. **Seed built-in content**
   - 50+ Truth questions, 50+ Dare prompts for `/tod`
   - 40+ Would You Rather dilemmas for `/wyr`
   - 30+ Never Have I Ever statements
   - 100+ quotes for `/quote`
   - 30+ SFW roasts
   - 30+ compliments

2. **Default triggers** (optional, loaded on bot join)
   - Auto-create example trigger for each new guild on `guildCreate` event

3. **Help command** — `/help`
   - Lists all enabled commands for the guild
   - Grouped by category
   - Uses embed with a field per category

4. **Onboarding on `guildCreate`**
   - Bot sends a setup embed to the first available text channel
   - "Thanks for adding me! Visit `https://rpi:<PORT>` to configure me."
   - Creates a DB row for the guild

5. **README.md** — Full setup guide:
   - RPi prerequisites (Node.js, PM2)
   - Clone, `.env` setup, `npm install`
   - `node bot/register.js` to register slash commands
   - `pm2 start ecosystem.config.js`
   - Tailscale access instructions

---

## Notes for Claude Code

- **Never hardcode guild IDs, tokens, or secrets.** Always use `.env`.
- **Every DB mutation must be transactional** where multiple writes are involved.
- **All Discord API calls must handle rate limits** — use discord.js built-in queue, never raw fetch in a loop.
- **The hot-reload system is critical** — test it explicitly after Phase 6. A trigger change in the panel must reflect in Discord within 1 second, no bot restart.
- **Raspberry Pi constraints:** Minimize memory use. Avoid keeping large arrays in memory. Paginate any DB queries that could return many rows.
- **Test each phase** by telling me what to verify manually before marking it complete.
