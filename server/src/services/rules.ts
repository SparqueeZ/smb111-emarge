// Règles horaires des séances (RG02, RG06). Fonctions pures : instants en millisecondes.

const MINUTE = 60_000;

export interface SeanceWindow {
  debutAt: Date;
  finAt: Date;
}

// RG02 : ouverture possible de début − N min jusqu'à la fin.
export function openingAllowedAt(seance: SeanceWindow, openBeforeMinutes: number): Date {
  return new Date(seance.debutAt.getTime() - openBeforeMinutes * MINUTE);
}

export function canOpen(seance: SeanceWindow, now: Date, openBeforeMinutes: number): boolean {
  return now >= openingAllowedAt(seance, openBeforeMinutes) && now <= seance.finAt;
}

// Signature acceptée tant que la séance n'est pas terminée.
export const canSign = (seance: SeanceWindow, at: Date) => at <= seance.finAt;

// RG06 : au-delà de N min après le début, la signature est « en retard ».
export function attendanceStatus(seance: SeanceWindow, at: Date, lateAfterMinutes: number): 'present' | 'en_retard' {
  return at.getTime() > seance.debutAt.getTime() + lateAfterMinutes * MINUTE ? 'en_retard' : 'present';
}
