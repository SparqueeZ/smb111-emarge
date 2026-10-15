// Types des réponses de l'API (miroir des DTO du serveur).

export type Role = 'apprenant' | 'formateur' | 'gestionnaire'
export type StatutSeance = 'planifiee' | 'ouverte' | 'cloturee' | 'annulee'
export type StatutEmargement = 'en_attente' | 'present' | 'en_retard' | 'absent' | 'excuse'
export type StatutCorrigeable = Exclude<StatutEmargement, 'en_attente'>

export interface Me {
  id: string
  identifiant: string
  prenom: string
  nom: string
  roles: Role[]
  role: Role
  authMode: 'dev' | 'oidc'
}

export interface ModuleRef {
  id: string
  code: string
  intitule: string
  couleur: string
}

export interface Personne {
  id: string
  prenom: string
  nom: string
}

export interface Seance {
  id: string
  date: string
  debut: string
  fin: string
  debutAt: string
  finAt: string
  ouvertureDes: string
  salle: string
  statut: StatutSeance
  ouverteLe: string | null
  closeLe: string | null
  module: ModuleRef
  groupe: { id: string; libelle: string; annee: number }
  formation: { id: string; code: string; intitule: string }
  formateur: Personne
  inscrits: number
  signes: number
  monEmargement?: { statut: StatutEmargement; horodatage: string | null } | null
}

export interface Emargement {
  id: string | null
  statut: StatutEmargement
  horodatage: string | null
  empreinte: string | null
  corrige: boolean
  utilisateur: Personne & { identifiant: string }
  signature?: string | null
}

export interface FeuilleEmargements {
  seance: Seance
  emargements: Emargement[]
  signatureFormateur: Emargement | null
}

export interface Qr {
  token: string
  emisLe: string
  expireLe: string
  dureeSecondes: number
}

export interface ScanResult {
  ticket: string
  expireLe: string
  seance: Seance
}

export interface SignatureResult {
  id: string
  statut: 'present' | 'en_retard'
  horodatage: string
  empreinte: string
  empreinteCourte: string
  seance: Seance
}

export interface MonEmargement {
  seance: Seance
  emargement: {
    id: string
    statut: StatutEmargement
    horodatage: string | null
    empreinte: string | null
    empreinteCourte: string | null
    signature: string | null
  } | null
}

export interface HistoriqueLigne {
  id: string
  statut: StatutEmargement
  horodatage: string | null
  empreinteCourte: string | null
  seance: {
    id: string
    date: string
    debut: string
    fin: string
    salle: string
    statut: StatutSeance
    module: Omit<ModuleRef, 'id'>
  }
}

export interface Correction {
  id: string
  ancienStatut: StatutEmargement
  nouveauStatut: StatutEmargement
  motif: string
  creeLe: string
  apprenant: { prenom: string; nom: string }
  auteur: { prenom: string; nom: string }
  seance: { id: string; date: string; debut: string; module: { code: string; intitule: string } }
}

export interface Formation {
  id: string
  code: string
  intitule: string
  modules: ModuleRef[]
  groupes: number
}

export interface Groupe {
  id: string
  libelle: string
  annee: number
  formation: { id: string; code: string; intitule: string }
  actifs: number
  sortis: number
  seances: number
}

export interface Inscription {
  apprenant: Personne & { identifiant: string; email: string | null }
  dateEntree: string
  dateSortie: string | null
  compte: 'actif' | 'premiere_connexion' | 'desactive'
}

export interface GroupeDetail extends Groupe {
  inscriptions: Inscription[]
}

export interface Utilisateur extends Personne {
  identifiant: string
  profil: Role
}

export interface DevAccount {
  identifiant: string
  prenom: string
  nom: string
  profil: Role
  premiere_connexion: boolean
}

export interface SeanceInput {
  moduleId: string
  groupeId: string
  formateurId: string
  salle: string
  date: string
  debut: string
  fin: string
}
