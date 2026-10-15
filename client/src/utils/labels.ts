import type { Personne, Role, Seance, StatutEmargement, StatutSeance } from '@/api/types'

export const STATUT_EMARGEMENT: Record<StatutEmargement, string> = {
  en_attente: 'À signer',
  present: 'Présent',
  en_retard: 'En retard',
  absent: 'Absent',
  excuse: 'Excusé',
}

export const STATUT_SEANCE: Record<StatutSeance, string> = {
  planifiee: 'Planifiée',
  ouverte: 'Ouverte',
  cloturee: 'Clôturée',
  annulee: 'Annulée',
}

// Libellés épicènes : le profil ne dit rien du genre de la personne.
export const ROLE_LABEL: Record<Role, string> = {
  apprenant: 'Apprenant·e',
  formateur: 'Équipe pédagogique',
  gestionnaire: 'Gestionnaire',
}

export const fullName = (p: Pick<Personne, 'prenom' | 'nom'>) => `${p.prenom} ${p.nom}`
// 'Nathan B.' (liste projetée : pas de nom complet affiché à toute la salle)
export const shortName = (p: Pick<Personne, 'prenom' | 'nom'>) => `${p.prenom} ${p.nom.charAt(0)}.`
// 'C. Lefèvre'
export const initialName = (p: Pick<Personne, 'prenom' | 'nom'>) =>
  `${p.prenom.charAt(0)}. ${p.nom}`
export const initials = (p: Pick<Personne, 'prenom' | 'nom'>) =>
  `${p.prenom.charAt(0)}${p.nom.charAt(0)}`.toUpperCase()
// 'Nom Prénom' pour les listes triées par nom
export const sortableName = (p: Pick<Personne, 'prenom' | 'nom'>) => `${p.nom} ${p.prenom}`

// 'SMB111, groupe A'
export const groupeLabel = (s: Pick<Seance, 'formation' | 'groupe'>) =>
  `${s.formation.code}, groupe ${s.groupe.libelle}`
