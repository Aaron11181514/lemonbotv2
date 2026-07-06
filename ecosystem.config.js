module.exports = {
  apps: [
    {
      name: 'discord-bot',
      script: 'bot/index.js',
      watch: false,
      // Restart on crash, up to 10 times per minute before giving up
      max_restarts: 10,
      min_uptime: '5s',
      env: {
        NODE_ENV: 'production',
      },
    },
    {
      name: 'panel',
      script: 'panel/server.js',
      watch: false,
      max_restarts: 10,
      min_uptime: '5s',
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
