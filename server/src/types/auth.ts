export const ROLES = ['apprenant', 'formateur', 'gestionnaire'] as const;
export type Role = (typeof ROLES)[number];

// Groupes Keycloak (claim `groups`, sans chemin complet) → rôles applicatifs.
export const GROUP_TO_ROLE: Record<string, Role> = {
  'emarge-apprenants': 'apprenant',
  'emarge-formateurs': 'formateur',
  'emarge-gestionnaires': 'gestionnaire',
};
export const ROLE_TO_GROUP: Record<Role, string> = {
  apprenant: 'emarge-apprenants',
  formateur: 'emarge-formateurs',
  gestionnaire: 'emarge-gestionnaires',
};

// Rôles Émarge portés par le claim `groups` ; les autres groupes du realm (k8s-*…) sont ignorés.
// Un `/` initial est toléré si le mapper envoie le chemin complet.
export function rolesFromGroups(groups: unknown): Role[] {
  if (!Array.isArray(groups)) return [];
  const roles = groups
    .map((g) => (typeof g === 'string' ? GROUP_TO_ROLE[g.replace(/^\//, '')] : undefined))
    .filter((r): r is Role => r !== undefined);
  return [...new Set(roles)];
}

export interface AuthUser {
  // Identifiant interne (table utilisateur).
  id: string;
  // Identifiant Keycloak : seule identité écrite dans les journaux (RGPD).
  sub: string;
  identifiant: string;
  prenom: string;
  nom: string;
  roles: Role[];
}

// Profil principal : le rôle le plus élevé détermine l'espace affiché.
export function primaryRole(roles: Role[]): Role {
  if (roles.includes('gestionnaire')) return 'gestionnaire';
  if (roles.includes('formateur')) return 'formateur';
  return 'apprenant';
}
