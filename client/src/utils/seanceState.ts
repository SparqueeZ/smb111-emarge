import type { Component } from 'vue'
import { AlertTriangle, Check, CircleMinus, Clock, X } from 'lucide-vue-next'
import type { Seance } from '@/api/types'
import { formatTime, todayIso } from './dates'

export type Tone = 'neutral' | 'open' | 'done' | 'warn' | 'late' | 'absent'

export interface SeanceState {
  label: string
  icon: Component
  tone: Tone
}

const before = (now: number, iso: string) => now < Date.parse(iso)
const after = (now: number, iso: string) => now > Date.parse(iso)

// État d'une séance vu par l'équipe pédagogique ou la gestion (calendriers, listes).
export function staffState(s: Seance, now: number): SeanceState {
  const ratio = `${s.signes} sur ${s.inscrits}`
  switch (s.statut) {
    case 'annulee':
      return { label: 'Annulée', icon: X, tone: 'neutral' }
    case 'cloturee':
      return { label: `Clôturée, ${ratio}`, icon: Check, tone: 'done' }
    case 'ouverte':
      return after(now, s.finAt)
        ? { label: 'À clôturer', icon: AlertTriangle, tone: 'warn' }
        : { label: `Ouverte, ${ratio}`, icon: Clock, tone: 'open' }
    case 'planifiee':
      if (after(now, s.finAt)) return { label: 'Non ouverte', icon: AlertTriangle, tone: 'warn' }
      if (s.date === todayIso(now)) {
        return before(now, s.ouvertureDes)
          ? { label: `Ouverture à ${formatTime(s.ouvertureDes)}`, icon: Clock, tone: 'neutral' }
          : { label: `Ouverture dès ${formatTime(s.ouvertureDes)}`, icon: Clock, tone: 'open' }
      }
      return { label: 'Planifiée', icon: CircleMinus, tone: 'neutral' }
  }
}

// État vu par l'apprenant, avec son propre émargement.
export function learnerState(s: Seance, now: number): SeanceState {
  const mine = s.monEmargement?.statut
  if (s.statut === 'annulee') return { label: 'Séance annulée', icon: X, tone: 'neutral' }
  if (mine === 'present') return { label: 'Signé, présent', icon: Check, tone: 'done' }
  if (mine === 'en_retard') return { label: 'Signé, en retard', icon: Clock, tone: 'late' }
  if (mine === 'excuse') return { label: 'Excusé', icon: CircleMinus, tone: 'neutral' }
  if (mine === 'absent') return { label: 'Absent', icon: X, tone: 'absent' }
  if (s.statut === 'ouverte' && !after(now, s.finAt)) {
    return { label: 'Émargement ouvert, à signer', icon: CircleMinus, tone: 'open' }
  }
  if (s.statut === 'cloturee' || after(now, s.finAt)) {
    return { label: 'Terminée', icon: Check, tone: 'neutral' }
  }
  if (s.date === todayIso(now)) {
    return {
      label: `Signature possible dès ${formatTime(s.ouvertureDes)}`,
      icon: CircleMinus,
      tone: 'neutral',
    }
  }
  return { label: 'Planifiée', icon: CircleMinus, tone: 'neutral' }
}

// L'apprenant peut-il scanner pour cette séance maintenant ?
export const canScan = (s: Seance, now: number) =>
  s.statut === 'ouverte' && s.monEmargement?.statut === 'en_attente' && !after(now, s.finAt)

// Le formateur peut-il ouvrir l'émargement maintenant ? (RG02)
export const canOpenNow = (s: Seance, now: number) =>
  s.statut === 'planifiee' && !before(now, s.ouvertureDes) && !after(now, s.finAt)
