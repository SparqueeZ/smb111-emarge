import { Router } from 'express';
import { config } from '../config.ts';
import { authenticate } from '../middlewares/auth.ts';
import { devRouter } from './dev.routes.ts';
import { emargementsRouter } from './emargements.routes.ts';
import { exportsRouter } from './exports.routes.ts';
import { meRouter } from './me.routes.ts';
import { referentielRouter } from './referentiel.routes.ts';
import { seancesRouter } from './seances.routes.ts';

// Routeur monté sur /api. Tout est authentifié, sauf la connexion simulée en mode dev.
export function apiRouter(): Router {
  const router = Router();
  if (config.auth.mode === 'dev') router.use('/dev', devRouter);

  router.use(authenticate);
  router.use(meRouter);
  router.use(seancesRouter);
  router.use(emargementsRouter);
  router.use(referentielRouter);
  router.use(exportsRouter);
  return router;
}
