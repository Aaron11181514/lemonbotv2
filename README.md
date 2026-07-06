# LemonBot

A self-hosted Discord bot with a web admin panel. Runs on a Raspberry Pi, accessible via Tailscale.

This project was made with help of AI vibecoding.

---

## Features

- **Trigger word system** — auto-respond to messages with text, embeds, or DMs. Configurable per guild with match types (exact, contains, startswith, regex), cooldowns, and chance %.
- **Admin commands** — ban, kick, mute, warn, purge, lock, slowmode, announce, role management, server/user info.
- **Fun commands** — 8-ball, AI ask, coinflip, dice rolls, polls, quotes, compliments, and roasts.
- **Web admin panel** — manage triggers, toggle commands, edit settings, and live-edit command scripts from a browser.
- **Hot reload** — trigger and command changes from the panel apply within 1 second, no bot restart needed.

---

## Prerequisites (Raspberry Pi)

```bash
# Node.js 20+
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# PM2 (process manager)
sudo npm install -g pm2

# (Optional) Tailscale — if not already installed
curl -fsSL https://tailscale.com/install.sh | sh
```

---

## Setup

### 1. Clone and install

```bash
git clone <your-repo-url> lemonbotv2
cd lemonbotv2
npm install
cd panel/client && npm install && npm run build && cd ../..
```

### 2. Create your Discord application

1. Go to [discord.com/developers/applications](https://discord.com/developers/applications)
2. Click **New Application** → give it a name
3. Go to **Bot** → click **Add Bot** → copy the **Token**
4. Go to **OAuth2 → General** → copy the **Client ID**
5. Under **Bot** → enable **Message Content Intent**, **Server Members Intent**, and **Presence Intent**
6. Invite the bot to your server using the OAuth2 URL generator (scopes: `bot`, `applications.commands`; permissions: `Administrator`)

### 3. Configure environment

```bash
cp .env.example .env
```

Edit `.env`:

```env
DISCORD_TOKEN=your_bot_token_here
CLIENT_ID=your_application_client_id_here
PANEL_PORT=3001
PANEL_PASSWORD=choose_a_strong_password
```

> Optional: set `GUILD_ID` only if you want to register commands to one specific server instead of every server the bot is in. To get it, right-click your server icon in Discord → **Copy Server ID** (requires Developer Mode: User Settings → Advanced → Developer Mode).

### 4. Register slash commands

```bash
# Registers commands separately in every server the bot is currently in.
node bot/register.js
```

### 5. Start with PM2

```bash
pm2 start ecosystem.config.js
pm2 save
pm2 startup   # follow the printed command to auto-start on reboot
```

Check status:

```bash
pm2 status
pm2 logs discord-bot
pm2 logs panel
```

---

## Admin Panel

Once the panel is running, open it in your browser:

```
http://your-rpi-ip:3001
```

Or via Tailscale (no port forwarding needed):

```
http://rpi:3001
```

**Login:** leave username blank, enter the password from your `.env` (`PANEL_PASSWORD`).

### Panel tabs

| Tab | What you can do |
|---|---|
| **Triggers** | Create/edit/delete trigger words. Set match type, response, cooldown, chance %, enable/disable per trigger. |
| **Commands** | Toggle any command on/off per server. Edit per-command JSON config. |
| **Command Wizard** | Create server-specific slash commands with block actions or trusted Python scripts for messages, buttons, loops, and random responses. |
| **Admin Settings** | Set log channel, admin role IDs, command prefix. |
| **Script Editor** | Live-edit command source files or trigger response templates. Changes apply instantly. |

---

## Tailscale HTTPS (optional)

If you want HTTPS via Tailscale:

```bash
sudo tailscale cert rpi   # replace 'rpi' with your machine's Tailscale hostname
```

Then access the panel at `https://rpi:3001`.

---

## Project structure

```
lemonbotv2/
├── bot/
│   ├── index.js              # Bot entry point
│   ├── loader.js             # Command loader + hot-reload
│   ├── register.js           # Slash command registrar
│   ├── db.js                 # SQLite connection + schema
│   ├── commands/
│   │   ├── admin/            # Moderation and server utility commands
│   │   └── fun/              # Lightweight utility/fun commands
│   └── utils/
│       ├── cooldown.js
│       ├── embedBuilder.js
│       ├── logger.js
│       ├── modLog.js
│       ├── permCheck.js
│       └── templateParser.js
├── panel/
│   ├── server.js             # Express API server
│   ├── routes/               # API route handlers
│   ├── utils/signal.js       # Hot-reload signal writer
│   └── client/               # React SPA (Vite)
├── data/
│   └── bot.db                # SQLite database (auto-created)
├── logs/                     # Rotating log files (auto-created)
├── .env                      # Secrets (never commit this)
├── ecosystem.config.js       # PM2 config
└── package.json
```

---

## Commands reference

### Admin commands (require admin role or Discord Administrator)

| Command | Description |
|---|---|
| `/ban` | Ban a user with optional reason and message purge |
| `/kick` | Kick a user |
| `/mute` | Timeout a user (e.g. `10m`, `2h`, `1d`) |
| `/unmute` | Remove a timeout |
| `/warn` | Warn a user — logged to DB and DM'd to user |
| `/warnings` | List all warnings for a user |
| `/clearwarns` | Clear all warnings for a user |
| `/purge` | Bulk delete messages (by count, message ID, or user) |
| `/slowmode` | Set channel slowmode |
| `/lock` / `/unlock` | Lock or unlock a channel |
| `/announce` | Send a message to a channel as the bot |
| `/dm` | DM a user from the bot |
| `/role` | Add or remove a role from a user |
| `/say` | Make the bot say a message in the current channel, optionally replying to a message ID |
| `/serverinfo` | Rich embed with server stats |
| `/userinfo` | User info: avatar, roles, join date, warn count |

### Fun commands

| Command | Description |
|---|---|
| `/help` | List all enabled commands |
| `/ping` | Check bot latency |
| `/8ball` | Magic 8-ball |
| `/ask` | Ask the local AI a question |
| `/coinflip` | Flip a coin |
| `/roll` | Roll dice (`2d6`, `1d20+2`, etc.) |
| `/roast` | Roast someone (SFW) |
| `/compliment` | Compliment someone |
| `/poll` | Create a poll with up to 5 options |
| `/quote` | Random quote |

---

## Updating

After editing command files manually (outside the panel):

```bash
# Re-register if you added/removed/renamed a command
node bot/register.js

# Restart the bot
pm2 restart discord-bot
```

After editing panel source:

```bash
cd panel/client && npm run build && cd ../..
pm2 restart panel
```

---

## Logs

Logs are stored in `logs/` with daily rotation and 7-day retention:

```bash
tail -f logs/bot-$(date +%Y-%m-%d).log
tail -f logs/panel-$(date +%Y-%m-%d).log

# Or via PM2:
pm2 logs
```
