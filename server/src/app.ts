import express from 'express';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.ts';
import { httpMetrics, requestLogger, servedBy } from './middlewares/observability.ts';
import { apiRouter } from './routes/index.ts';

// API métier, port 8000 (flux F41). TLS et en-têtes de sécurité sont posés par Traefik.
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // Derrière Traefik : X-Forwarded-* de confiance pour l'adresse et le protocole du client.
  app.set('trust proxy', 1);

  app.use(servedBy);
  app.use(requestLogger);
  app.use(httpMetrics);
  // Les signatures PNG transitent en base64 dans le JSON.
  app.use(express.json({ limit: '300kb' }));

  app.use('/api', apiRouter());
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
