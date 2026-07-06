const { createLogger, format, transports } = require('winston');
require('winston-daily-rotate-file');
const path = require('path');

const LOGS_DIR = path.join(__dirname, '../../logs');

const { combine, timestamp, printf, colorize, errors } = format;

const lineFormat = printf(({ level, message, timestamp, stack }) => {
  return `${timestamp} [${level}] ${stack || message}`;
});

function makeLogger(filename) {
  return createLogger({
    level: 'info',
    format: combine(
      errors({ stack: true }),
      timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
      lineFormat
    ),
    transports: [
      // Rotating file — keep 7 days
      new transports.DailyRotateFile({
        dirname:       LOGS_DIR,
        filename:      `${filename}-%DATE%.log`,
        datePattern:   'YYYY-MM-DD',
        maxFiles:      '7d',
        zippedArchive: true,
      }),
      // Console with colour (suppressed in test env)
      new transports.Console({
        format: combine(
          colorize(),
          timestamp({ format: 'HH:mm:ss' }),
          lineFormat
        ),
        silent: process.env.NODE_ENV === 'test',
      }),
    ],
  });
}

module.exports = { makeLogger };
