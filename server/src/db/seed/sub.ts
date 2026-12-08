import { randomUUID } from 'node:crypto';
import type { SeedUser } from './data.ts';

// En mode dev, un `sub` inventé simule « déjà connecté ». En mode oidc, le `sub` réel n'est connu
// qu'au premier jeton Keycloak : la ligne reste sans `sub` et resolveUser la rattache par identifiant.
export function seedSub(u: SeedUser, mode: string): string | null {
  return u.jamaisConnecte || mode === 'oidc' ? null : randomUUID();
}
