import { describe, expect, it } from 'vitest';
import { canonicalJson, sheetFingerprint, shortFingerprint, signatureFingerprint } from '../src/services/fingerprint.ts';
import { attendanceStatus, canOpen, canSign, openingAllowedAt } from '../src/services/rules.ts';

const at = (hhmm: string) => new Date(`2026-10-15T${hhmm}:00+02:00`);
const seance = { debutAt: at('09:00'), finAt: at('12:30') };

describe('ouverture (RG02, FT-09)', () => {
  it('est possible 15 min avant le début', () => {
    expect(openingAllowedAt(seance, 15)).toEqual(at('08:45'));
    expect(canOpen(seance, at('08:45'), 15)).toBe(true);
  });

  it('est refusée trop tôt', () => {
    expect(canOpen(seance, at('08:44'), 15)).toBe(false);
  });

  it('est refusée après la fin', () => {
    expect(canOpen(seance, at('12:31'), 15)).toBe(false);
  });
});

describe('statut de signature (RG06, FT-08)', () => {
  it('présent jusqu’à 15 min après le début', () => {
    expect(attendanceStatus(seance, at('08:52'), 15)).toBe('present');
    expect(attendanceStatus(seance, at('09:15'), 15)).toBe('present');
  });

  it('en retard au-delà de 15 min', () => {
    expect(attendanceStatus(seance, at('09:16'), 15)).toBe('en_retard');
  });

  it('délai paramétrable', () => {
    expect(attendanceStatus(seance, at('09:16'), 30)).toBe('present');
  });

  it('signature impossible après la fin', () => {
    expect(canSign(seance, at('12:30'))).toBe(true);
    expect(canSign(seance, at('12:31'))).toBe(false);
  });
});

describe('empreintes (brief 12.13)', () => {
  const png = Buffer.from('tracé');

  it('l’empreinte de signature dépend de chaque élément', () => {
    const base = signatureFingerprint('s1', 'u1', at('09:04'), png);
    expect(base).toMatch(/^[0-9a-f]{64}$/);
    expect(signatureFingerprint('s1', 'u1', at('09:05'), png)).not.toBe(base);
    expect(signatureFingerprint('s1', 'u2', at('09:04'), png)).not.toBe(base);
    expect(signatureFingerprint('s1', 'u1', at('09:04'), Buffer.from('autre'))).not.toBe(base);
  });

  it('la forme canonique ne dépend pas de l’ordre des clés', () => {
    expect(canonicalJson({ b: 1, a: [2, { d: 3, c: 4 }] })).toBe(canonicalJson({ a: [2, { c: 4, d: 3 }], b: 1 }));
    expect(sheetFingerprint({ x: 1, y: 2 })).toBe(sheetFingerprint({ y: 2, x: 1 }));
  });

  it('toute modification change l’empreinte de la feuille', () => {
    expect(sheetFingerprint({ statut: 'absent' })).not.toBe(sheetFingerprint({ statut: 'excuse' }));
  });

  it('forme abrégée', () => {
    expect(shortFingerprint('3f9a0000000000000000c21')).toBe('3f9a…c21');
  });
});
