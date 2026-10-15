import { createApp } from './app.ts';
import { config } from './config.ts';
import { pool } from './db/pool.ts';
import { logger } from './logger.ts';
import { createManagementApp } from './management.ts';

if (config.auth.mode === 'dev') {
  logger.warn('AUTH_MODE=dev : connexion simulée active, à ne jamais utiliser en production');
}

const apiServer = createApp().listen(config.port, () => logger.info({ port: config.port }, 'api à l’écoute'));
const managementServer = createManagementApp().listen(config.managementPort, () =>
  logger.info({ port: config.managementPort }, 'gestion à l’écoute'),
);

// Arrêt propre sur SIGTERM : les requêtes en cours se terminent (drain d'un worker sans 5xx, RT-05).
function shutdown(signal: string) {
  logger.info({ signal }, 'arrêt en cours');
  apiServer.close(() => {
    managementServer.close(() => {
      pool.end().finally(() => process.exit(0));
    });
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
