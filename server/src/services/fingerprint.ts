import { createHash } from 'node:crypto';

const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');

// Empreinte d'une signature (brief 12.13) :
// SHA-256 de `seanceId | utilisateurId | horodatage ISO 8601 | SHA-256 du tracé PNG`.
export function signatureFingerprint(
  seanceId: string,
  utilisateurId: string,
  horodatage: Date,
  signaturePng: Buffer,
): string {
  return sha256([seanceId, utilisateurId, horodatage.toISOString(), sha256(signaturePng)].join('|'));
}

// Empreinte de contrôle d'une feuille : SHA-256 du contenu canonique (JSON à clés triées),
// et non du PDF binaire qui varie selon la bibliothèque.
export function sheetFingerprint(content: unknown): string {
  return sha256(canonicalJson(content));
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
}

// Forme abrégée affichée à l'apprenant : `3f9a…c21`.
export const shortFingerprint = (hex: string) => `${hex.slice(0, 4)}…${hex.slice(-3)}`;
