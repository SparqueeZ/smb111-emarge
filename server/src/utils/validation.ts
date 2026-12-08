import { z } from 'zod';
import { isValidPng } from './png.ts';

export const uuid = z.uuid();
export const isoDate = z.iso.date();
// Heure « HH:MM » (les secondes ne sont pas saisies).
export const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Heure attendue au format HH:MM');

export const idParam = z.object({ id: uuid });

// Signature : PNG en data URL produit par le canvas (décision D7), 150 Ko au plus,
// entièrement décodable (E10 : un PNG corrompu bloquait l'export PDF de la feuille).
export const MAX_SIGNATURE_BYTES = 150 * 1024;

export const signaturePng = z
  .string()
  .regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/, 'Signature PNG attendue')
  .transform((value, ctx) => {
    const png = Buffer.from(value.slice(value.indexOf(',') + 1), 'base64');
    if (png.length > MAX_SIGNATURE_BYTES || !isValidPng(png)) {
      ctx.addIssue({ code: 'custom', message: 'Signature illisible ou trop lourde' });
      return z.NEVER;
    }
    return png;
  });

export const toDataUrl = (png: Buffer | null) => (png ? `data:image/png;base64,${png.toString('base64')}` : null);
