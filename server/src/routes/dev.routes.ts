import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { seedDemo } from '../db/seed/index.ts';
import { pool } from '../db/pool.ts';
import { notFound } from '../errors.ts';
import { authenticate, requireRole } from '../middlewares/auth.ts';
import { issueDevToken } from '../services/identity.ts';
import type { Role } from '../types/auth.ts';

// Monté uniquement quand AUTH_MODE=dev : remplace Keycloak tant qu'il n'est pas disponible.
export const devRouter = Router();

// Comptes proposés sur l'écran de connexion simulée.
devRouter.get('/utilisateurs', async (_req, res) => {
  const { rows } = await pool.query(
    `SELECT identifiant, prenom, nom, profil, sub_keycloak IS NULL AS premiere_connexion
     FROM utilisateur ORDER BY profil DESC, nom, prenom`,
  );
  res.json(rows);
});

// Jeton signé au format Keycloak (sub, preferred_username, groups…), vérifié par le même middleware.
devRouter.post('/login', async (req, res) => {
  const { identifiant } = z.object({ identifiant: z.string().min(1) }).parse(req.body);
  const { rows } = await pool.query<{
    sub_keycloak: string | null;
    identifiant: string;
    prenom: string;
    nom: string;
    email: string | null;
    profil: Role;
  }>('SELECT sub_keycloak, identifiant, prenom, nom, email, profil FROM utilisateur WHERE identifiant = $1', [identifiant]);
  const u = rows[0];
  if (!u) throw notFound('Compte inconnu');
  // Première connexion : nouveau `sub`, rattaché par identifiant (brief 12.6).
  const result = await issueDevToken({ ...u, sub: u.sub_keycloak ?? randomUUID() });
  req.log.info({ event: 'connexion_dev', profil: u.profil }, 'connexion simulée');
  res.json(result);
});

// US20 : remise à zéro des données de démonstration (gestionnaire).
devRouter.post('/reset', authenticate, requireRole('gestionnaire'), async (req, res) => {
  const result = await seedDemo();
  req.log.warn({ event: 'reset_demo', ...result }, 'données de démonstration réinitialisées');
  res.json(result);
});
