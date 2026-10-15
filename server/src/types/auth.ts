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
