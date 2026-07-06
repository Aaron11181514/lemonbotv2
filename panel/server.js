require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const rateLimit = require('express-rate-limit');
const { makeLogger } = require('../bot/utils/logger');

const guildsRouter   = require('./routes/guilds');
const triggersRouter = require('./routes/triggers');
const commandsRouter = require('./routes/commands');
const scriptsRouter  = require('./routes/scripts');
const funlistsRouter = require('./routes/funlists');
const customCommandsRouter = require('./routes/customCommands');
const globalRouter = require('./routes/global');

const log  = makeLogger('panel');
const app  = express();
const PORT = process.env.PANEL_PORT || 3001;
const PASSWORD = process.env.PANEL_PASSWORD;

// ---------------------------------------------------------------------------
// Basic Auth
// ---------------------------------------------------------------------------
app.use((req, res, next) => {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Basic ')) {
    const decoded = Buffer.from(auth.slice(6), 'base64').toString();
    const colon = decoded.indexOf(':');
    const pass = decoded.slice(colon + 1);
    if (pass === PASSWORD) return next();
  }
  res.setHeader('WWW-Authenticate', 'Basic realm="Bot Panel"');
  return res.status(401).send('Unauthorized');
});

// ---------------------------------------------------------------------------
// Rate limiting — 100 req/min per IP
// ---------------------------------------------------------------------------
app.use('/api', rateLimit({
  windowMs: 60_000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    log.warn(`Rate limit hit: ${req.ip}`);
    res.status(429).json({ error: 'Too many requests — slow down.' });
  },
}));

// ---------------------------------------------------------------------------
// CORS
// ---------------------------------------------------------------------------
app.use((req, res, next) => {
  const origin = req.headers.origin;
  const allowed = [
    'http://localhost:5173',
    `http://localhost:${PORT}`,
    `https://rpi:${PORT}`,
  ];
  if (origin && allowed.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

app.use(express.json());

// ---------------------------------------------------------------------------
// Request logging
// ---------------------------------------------------------------------------
app.use((req, res, next) => {
  res.on('finish', () => {
    log.info(`${req.method} ${req.path} → ${res.statusCode}`);
  });
  next();
});

// ---------------------------------------------------------------------------
// API routes
// ---------------------------------------------------------------------------
app.use('/api/guilds',   guildsRouter);
app.use('/api/triggers', triggersRouter);
app.use('/api/commands', commandsRouter);
app.use('/api/scripts',  scriptsRouter);
app.use('/api/funlists', funlistsRouter);
app.use('/api/custom-commands', customCommandsRouter);
app.use('/api/global', globalRouter);

// ---------------------------------------------------------------------------
// Serve React SPA
// ---------------------------------------------------------------------------
const distPath = path.join(__dirname, 'client/dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

// ---------------------------------------------------------------------------
// Global error handler
// ---------------------------------------------------------------------------
app.use((err, req, res, next) => {
  log.error('Unhandled Express error', { err });
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Internal server error' });
});

process.on('unhandledRejection', err => log.error('Unhandled rejection', { err }));
process.on('uncaughtException',  err => {
  log.error('Uncaught exception', { err });
  setTimeout(() => process.exit(1), 500);
});

app.listen(PORT, '0.0.0.0', () => {
  log.info(`Panel running at http://0.0.0.0:${PORT}`);
});
