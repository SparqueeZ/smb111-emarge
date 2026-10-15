import express from 'express';
import { ping } from './db/pool.ts';
import { registry } from './metrics.ts';

// Port de gestion (8081) : sondes et métriques, jamais exposé par Traefik (US18, FT-15).
export function createManagementApp() {
  const app = express();
  app.disable('x-powered-by');

  // Vivacité : le processus répond.
  app.get('/healthz', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Disponibilité : la base répond ; sinon le pod sort de la répartition.
  app.get('/readyz', async (_req, res) => {
    try {
      await ping();
      res.json({ status: 'ready' });
    } catch (err) {
      res.status(503).json({ status: 'unavailable', reason: (err as Error).message });
    }
  });

  app.get('/metrics', async (_req, res) => {
    res.set('Content-Type', registry.contentType).send(await registry.metrics());
  });

  return app;
}
