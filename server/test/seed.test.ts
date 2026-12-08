import { describe, expect, it } from 'vitest';

const { seedSub } = await import('../src/db/seed/sub.ts');

describe('seedSub', () => {
  it('invente un sub en mode dev pour un compte déjà connecté', () => {
    expect(seedSub({ identifiant: 'alice', prenom: 'Alice', nom: 'Durand' }, 'dev')).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('laisse le sub vide pour un compte jamais connecté', () => {
    expect(seedSub({ identifiant: 'jade', prenom: 'Jade', nom: 'Leroy', jamaisConnecte: true }, 'dev')).toBeNull();
  });

  it('laisse le sub vide en mode oidc : Keycloak le fournit à la première connexion', () => {
    expect(seedSub({ identifiant: 'alice', prenom: 'Alice', nom: 'Durand' }, 'oidc')).toBeNull();
  });
});
