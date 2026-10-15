import { pino } from 'pino';
import { config } from './config.ts';

// Journaux JSON sur la sortie standard, nom du pod sur chaque ligne (brief §4).
// L'utilisateur n'apparaît que par son `sub`, jamais par son nom (RGPD).
export const logger = pino({
  level: config.logLevel,
  base: { pod: config.podName },
  timestamp: pino.stdTimeFunctions.isoTime,
  formatters: {
    level: (label) => ({ level: label }),
  },
});
