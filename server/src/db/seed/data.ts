// Données de démonstration, reprises des maquettes D02. Aucune donnée réelle.

export const FORMATION = { code: 'SMB111', intitule: "Administration des systèmes d'information" };

export const MODULES = [
  { code: 'K8S', intitule: 'Déploiement Kubernetes', couleur: '#434a57' },
  { code: 'RES', intitule: 'Réseau et pare-feu', couleur: '#7a3fae' },
  { code: 'SSO', intitule: 'Annuaire et SSO', couleur: '#a3336b' },
  { code: 'HA', intitule: 'Haute disponibilité', couleur: '#5a6413' },
  { code: 'SUP', intitule: 'Supervision et alertes', couleur: '#046a7d' },
  { code: 'SAV', intitule: 'Sauvegarde et restauration', couleur: '#3c4dbb' },
  { code: 'PRA', intitule: "Plan de reprise d'activité", couleur: '#6b4a14' },
] as const;

export interface SeedUser {
  identifiant: string;
  prenom: string;
  nom: string;
  // Absent de Keycloak tant qu'il ne s'est pas connecté (« 1re connexion attendue »).
  jamaisConnecte?: boolean;
}

export const GESTIONNAIRES: SeedUser[] = [{ identifiant: 'damien', prenom: 'Damien', nom: 'Roche' }];

export const FORMATEURS: SeedUser[] = [
  { identifiant: 'chloe', prenom: 'Chloé', nom: 'Lefèvre' },
  { identifiant: 'karim', prenom: 'Karim', nom: 'Saadi' },
];

export const GROUPE_A: SeedUser[] = [
  { identifiant: 'alice', prenom: 'Alice', nom: 'Durand' },
  { identifiant: 'bruno', prenom: 'Bruno', nom: 'Marchal' },
  { identifiant: 'hugo', prenom: 'Hugo', nom: 'Bernard' },
  { identifiant: 'nathan', prenom: 'Nathan', nom: 'Blanc' },
  { identifiant: 'maxime', prenom: 'Maxime', nom: 'Caron' },
  { identifiant: 'lea', prenom: 'Léa', nom: 'Fontaine' },
  { identifiant: 'tom', prenom: 'Tom', nom: 'Garnier' },
  { identifiant: 'ines', prenom: 'Inès', nom: 'Haddad' },
  { identifiant: 'jade', prenom: 'Jade', nom: 'Leroy', jamaisConnecte: true },
  { identifiant: 'yanis', prenom: 'Yanis', nom: 'Morel' },
  { identifiant: 'sarah', prenom: 'Sarah', nom: 'Nguyen' },
  { identifiant: 'lucas', prenom: 'Lucas', nom: 'Petit' },
  { identifiant: 'emma', prenom: 'Emma', nom: 'Roux' },
  { identifiant: 'camille', prenom: 'Camille', nom: 'Vidal' },
];

// Sorti du groupe A en cours de formation.
export const SORTI_A: SeedUser = { identifiant: 'theo', prenom: 'Théo', nom: 'Masson' };

export const GROUPE_B: SeedUser[] = [
  { identifiant: 'nina', prenom: 'Nina', nom: 'Laurent' },
  { identifiant: 'paul', prenom: 'Paul', nom: 'Girard' },
  { identifiant: 'zoe', prenom: 'Zoé', nom: 'André' },
  { identifiant: 'hamza', prenom: 'Hamza', nom: 'Benali' },
  { identifiant: 'clara', prenom: 'Clara', nom: 'Mercier' },
  { identifiant: 'enzo', prenom: 'Enzo', nom: 'Dupuis' },
  { identifiant: 'manon', prenom: 'Manon', nom: 'Lambert' },
  { identifiant: 'rayan', prenom: 'Rayan', nom: 'Faure' },
  { identifiant: 'lina', prenom: 'Lina', nom: 'Rousseau' },
  { identifiant: 'jules', prenom: 'Jules', nom: 'Henry' },
  { identifiant: 'ambre', prenom: 'Ambre', nom: 'Colin' },
  { identifiant: 'adam', prenom: 'Adam', nom: 'Perrin' },
];
