import type { NextFunction, Request, Response } from 'express';
import { forbidden, unauthorized } from '../errors.ts';
import { resolveUser, verifyAccessToken } from '../services/identity.ts';
import { rolesFromGroups, type AuthUser, type Role } from '../types/auth.ts';

// 401 sans jeton valide (brief §3). Aucune session côté API : chaque requête porte son jeton.
// 403 si le jeton est valide mais ne porte aucun groupe emarge-* : le realm sert aussi
// Kubernetes et Grafana, et un compte de ces seuls groupes n'a rien à faire dans Émarge.
// Le refus intervient avant tout rattachement : aucune ligne `utilisateur` n'est créée.
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.get('authorization') ?? '';
  const [scheme, token] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) throw unauthorized();

  let claims;
  try {
    claims = await verifyAccessToken(token);
  } catch {
    throw unauthorized('Jeton invalide ou expiré');
  }

  if (rolesFromGroups(claims.groups).length === 0) {
    req.log.warn({ event: 'acces_refuse', reason: 'aucun_role_emarge', sub: claims.sub }, 'accès refusé');
    throw forbidden("Ce compte n'a pas accès à Émarge. Adressez-vous au centre de formation.");
  }

  const user = await resolveUser(claims);
  if (!user) throw forbidden('Compte non rattachable');
  req.user = user;
  req.log = req.log.child({ sub: user.sub });
  next();
}

// 403 si aucun des rôles requis n'est présent (RG12, ST-06).
export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user?.roles.some((r) => roles.includes(r))) {
      req.log.warn({ event: 'acces_refuse', required: roles, route: req.originalUrl }, 'accès refusé');
      throw forbidden();
    }
    next();
  };
}

// Utilisateur authentifié ; à n'appeler qu'après `authenticate`.
export function currentUser(req: Request): AuthUser {
  if (!req.user) throw unauthorized();
  return req.user;
}
