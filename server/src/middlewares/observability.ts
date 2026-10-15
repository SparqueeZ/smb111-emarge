import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { pinoHttp } from 'pino-http';
import { config } from '../config.ts';
import { logger } from '../logger.ts';
import { httpDuration, httpResponses } from '../metrics.ts';

// Preuve de répartition de charge (US19, FT-16) : en-tête sur chaque réponse.
export function servedBy(_req: Request, res: Response, next: NextFunction) {
  res.set('X-Served-By', config.podName);
  next();
}

// Journal d'accès JSON avec identifiant de requête (repris de X-Request-Id si présent).
export const requestLogger = pinoHttp({
  logger,
  genReqId: (req, res) => {
    const id = (req.headers['x-request-id'] as string | undefined) ?? randomUUID();
    res.setHeader('X-Request-Id', id);
    return id;
  },
  customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info'),
  // Ni en-têtes ni corps : pas de jeton ni de signature dans les journaux.
  serializers: {
    req: (req) => ({ id: req.id, method: req.method, url: req.url }),
    res: (res) => ({ statusCode: res.statusCode }),
  },
});

// Latence et nombre de réponses par route (gabarit de route, pas l'URL brute).
export function httpMetrics(req: Request, res: Response, next: NextFunction) {
  const end = httpDuration.startTimer();
  res.on('finish', () => {
    const route = req.route ? `${req.baseUrl}${req.route.path as string}` : 'non_routee';
    const labels = { method: req.method, route, status: String(res.statusCode) };
    end(labels);
    httpResponses.inc(labels);
  });
  next();
}
