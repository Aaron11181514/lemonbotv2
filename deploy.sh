#!/bin/bash
set -e

echo "==> Installing bot dependencies..."
npm install

echo "==> Installing and building panel frontend..."
cd panel/client && npm install && npm run build && cd ../..

echo "==> Registering slash commands..."
node bot/register.js

echo "==> Starting/restarting with PM2..."
if pm2 list | grep -q "discord-bot"; then
  pm2 restart ecosystem.config.js
else
  pm2 start ecosystem.config.js
  pm2 save
fi

echo "==> Done! Run 'pm2 logs discord-bot' to watch logs."
