import type { NextFunction, Request, Response } from 'express';
import { ZodError, z } from 'zod';
import { HttpError } from '../errors.ts';

const PG_CONNECTION_ERRORS = new Set(['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', '57P01', '57P03', '08006', '08001']);

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ error: 'not_found', message: 'Route inconnue' });
}

// Convertit toute erreur en réponse JSON `{ error, message, details? }`.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.code, message: err.message, details: err.details });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({ error: 'validation', message: 'Requête invalide', details: z.flattenError(err).fieldErrors });
    return;
  }
  // Corps JSON illisible ou trop gros (express.json).
  const status = (err as { status?: number }).status;
  if (status === 400 || status === 413) {
    res.status(status).json({ error: 'bad_request', message: 'Corps de requête invalide' });
    return;
  }

  const code = (err as { code?: string }).code;
  // Bascule PostgreSQL en cours : 503 propre, le client peut réessayer (RT-04).
  if (code && PG_CONNECTION_ERRORS.has(code)) {
    req.log.error({ err }, 'base indisponible');
    res.status(503).json({ error: 'unavailable', message: 'Service momentanément indisponible, réessayez.' });
    return;
  }
  if (code === '23505') {
    res.status(409).json({ error: 'conflict', message: 'Cet élément existe déjà' });
    return;
  }
  if (code === '23503' || code === '23001') {
    res.status(409).json({ error: 'conflict', message: 'Élément encore référencé' });
    return;
  }

  req.log.error({ err }, 'erreur non gérée');
  res.status(500).json({ error: 'internal_error', message: 'Erreur interne' });
}
