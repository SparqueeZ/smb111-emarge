import { config } from '../config.ts';
import type { StatutEmargement } from '../services/seances.service.ts';

const tz = config.timezone;

const timeFmt = new Intl.DateTimeFormat('fr-FR', { timeZone: tz, hour: '2-digit', minute: '2-digit' });
const dateFmt = new Intl.DateTimeFormat('fr-FR', { timeZone: tz, day: '2-digit', month: '2-digit', year: 'numeric' });
const longDateFmt = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

// Instants affichés dans le fuseau du centre de formation.
export const formatTime = (d: Date) => timeFmt.format(d);
export const formatDate = (d: Date) => dateFmt.format(d);

// '2026-10-15' → 'Jeudi 15 octobre 2026' (date civile, sans fuseau).
export function formatLongDate(isoDate: string): string {
  const text = longDateFmt.format(new Date(`${isoDate}T12:00:00Z`));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export const STATUT_LABEL: Record<StatutEmargement, string> = {
  en_attente: 'En attente',
  present: 'Présent',
  en_retard: 'En retard',
  absent: 'Absent',
  excuse: 'Excusé',
};

const isoDateFmt = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });

// Date civile du jour (AAAA-MM-JJ) dans le fuseau du centre.
export const todayIso = (now = new Date()) => isoDateFmt.format(now);
