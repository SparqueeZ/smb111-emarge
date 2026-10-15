import { Router } from 'express';
import { config } from '../config.ts';
import { currentUser, requireRole } from '../middlewares/auth.ts';
import { historique } from '../services/emargements.service.ts';
import { primaryRole } from '../types/auth.ts';

export const meRouter = Router();

// GET /api/me : profil et rôles lus dans le jeton.
meRouter.get('/me', (req, res) => {
  const user = currentUser(req);
  res.json({
    id: user.id,
    identifiant: user.identifiant,
    prenom: user.prenom,
    nom: user.nom,
    roles: user.roles,
    role: primaryRole(user.roles),
    authMode: config.auth.mode,
  });
});

// GET /api/moi/historique : historique personnel (US04).
meRouter.get('/moi/historique', requireRole('apprenant'), async (req, res) => {
  res.json(await historique(currentUser(req)));
});
