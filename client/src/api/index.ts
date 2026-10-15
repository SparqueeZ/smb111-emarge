import { download, http } from './http'
import type {
  Correction,
  DevAccount,
  FeuilleEmargements,
  Formation,
  Groupe,
  GroupeDetail,
  HistoriqueLigne,
  Me,
  ModuleRef,
  MonEmargement,
  Qr,
  ScanResult,
  Seance,
  SeanceInput,
  SignatureResult,
  StatutCorrigeable,
  Utilisateur,
} from './types'

export { ApiError } from './http'

export const authApi = {
  me: () => http.get<Me>('/me'),
  devAccounts: () => http.get<DevAccount[]>('/dev/utilisateurs'),
  devLogin: (identifiant: string) =>
    http.post<{ token: string; expiresIn: number }>('/dev/login', { identifiant }),
  devReset: () => http.post<{ seances: number }>('/dev/reset'),
}

export interface SeanceFilters {
  date?: string
  du?: string
  au?: string
  groupeId?: string
  formationId?: string
  formateurId?: string
  salle?: string
}

export const seancesApi = {
  list: (filters: SeanceFilters = {}) => http.get<Seance[]>('/seances', { ...filters }),
  get: (id: string) => http.get<Seance>(`/seances/${id}`),
  create: (input: SeanceInput) => http.post<Seance>('/seances', input),
  update: (id: string, input: SeanceInput) => http.put<Seance>(`/seances/${id}`, input),
  annuler: (id: string) => http.post<Seance>(`/seances/${id}/annulation`),
  ouvrir: (id: string) => http.post<Seance>(`/seances/${id}/ouverture`),
  qr: (id: string) => http.get<Qr>(`/seances/${id}/qr`),
  emargements: (id: string, withSignatures = false) =>
    http.get<FeuilleEmargements>(`/seances/${id}/emargements`, {
      signatures: withSignatures ? 1 : undefined,
    }),
  cloturer: (id: string, signature: string) =>
    http.post<{ seance: Seance; absents: number }>(`/seances/${id}/cloture`, { signature }),
  monEmargement: (id: string) => http.get<MonEmargement>(`/seances/${id}/mon-emargement`),
  telechargerFeuille: (id: string) => download(`/seances/${id}/feuille.pdf`),
  salles: () => http.get<string[]>('/salles'),
}

export const emargementsApi = {
  scanner: (token: string) => http.post<ScanResult>('/scans', { token }),
  signer: (ticket: string, signature: string) =>
    http.post<SignatureResult>('/emargements', { ticket, signature }),
  corriger: (id: string, nouveauStatut: StatutCorrigeable, motif: string) =>
    http.post(`/emargements/${id}/corrections`, { nouveauStatut, motif }),
  corrections: (limit = 50, seanceId?: string) =>
    http.get<Correction[]>('/corrections', { limit, seanceId }),
  historique: () => http.get<HistoriqueLigne[]>('/moi/historique'),
}

export const referentielApi = {
  formations: () => http.get<Formation[]>('/formations'),
  createFormation: (input: { code: string; intitule: string }) =>
    http.post<Formation>('/formations', input),
  createModule: (formationId: string, input: Omit<ModuleRef, 'id'>) =>
    http.post<ModuleRef>(`/formations/${formationId}/modules`, input),
  groupes: (formationId?: string) => http.get<Groupe[]>('/groupes', { formationId }),
  groupe: (id: string) => http.get<GroupeDetail>(`/groupes/${id}`),
  createGroupe: (input: { formationId: string; libelle: string; annee: number }) =>
    http.post<GroupeDetail>('/groupes', input),
  updateGroupe: (id: string, input: { formationId: string; libelle: string; annee: number }) =>
    http.put<GroupeDetail>(`/groupes/${id}`, input),
  deleteGroupe: (id: string) => http.delete<void>(`/groupes/${id}`),
  inscrire: (
    groupeId: string,
    input: { identifiant: string; prenom: string; nom: string; email?: string; dateEntree: string },
  ) => http.post<GroupeDetail>(`/groupes/${groupeId}/inscriptions`, input),
  faireSortir: (groupeId: string, apprenantId: string, dateSortie?: string) =>
    http.delete<GroupeDetail>(`/groupes/${groupeId}/inscriptions/${apprenantId}`, { dateSortie }),
  utilisateurs: (profil?: Utilisateur['profil']) =>
    http.get<Utilisateur[]>('/utilisateurs', { profil }),
}

export const exportsApi = {
  assiduiteCsv: (filters: { du: string; au: string; formationId?: string; groupeId?: string }) =>
    download('/exports/assiduite.csv', filters),
}
