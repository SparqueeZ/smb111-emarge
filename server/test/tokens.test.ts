import { describe, expect, it } from 'vitest';
import { issueQrToken, issueTicket, verifyQrToken, verifyTicket } from '../src/services/tokens.ts';

const KEY = 'cle-de-test-suffisamment-longue-pour-hmac-256';
const SEANCE = '6f1c2b7e-1d1a-4c55-9b0e-0d6c9f3e2a10';
const USER = 'a2b4c6d8-0000-4000-8000-000000000001';
const T0 = Date.UTC(2026, 9, 15, 7, 0, 0);

describe('jeton QR (RG03)', () => {
  it('est valide pendant 30 s à partir de son émission', () => {
    const token = issueQrToken(KEY, SEANCE, T0);
    expect(verifyQrToken(KEY, token, 30, T0 + 29_000)).toEqual({ ok: true, seanceId: SEANCE, issuedAt: T0 });
  });

  it('expire au-delà de 30 s (FT-04)', () => {
    const token = issueQrToken(KEY, SEANCE, T0);
    expect(verifyQrToken(KEY, token, 30, T0 + 30_001)).toEqual({ ok: false, reason: 'expired' });
  });

  it('refuse un jeton modifié (FT-05)', () => {
    const token = issueQrToken(KEY, SEANCE, T0);
    const [id, , sig] = token.split('.');
    const forged = `${id}.${T0 + 60_000}.${sig}`;
    expect(verifyQrToken(KEY, forged, 30, T0 + 60_000)).toEqual({ ok: false, reason: 'invalid_signature' });
  });

  it('refuse un jeton d’une autre séance réutilisé', () => {
    const token = issueQrToken(KEY, SEANCE, T0);
    const [, ts, sig] = token.split('.');
    expect(verifyQrToken(KEY, `autre-seance.${ts}.${sig}`, 30, T0)).toMatchObject({ ok: false, reason: 'invalid_signature' });
  });

  it('refuse un jeton signé avec une autre clé', () => {
    const token = issueQrToken(`${KEY}-autre`, SEANCE, T0);
    expect(verifyQrToken(KEY, token, 30, T0)).toMatchObject({ ok: false, reason: 'invalid_signature' });
  });

  it('refuse un jeton mal formé', () => {
    expect(verifyQrToken(KEY, 'n-importe-quoi', 30, T0)).toEqual({ ok: false, reason: 'malformed' });
  });
});

describe('ticket de signature (brief 12.1)', () => {
  it('transporte séance, apprenant et heure du scan', () => {
    const { ticket, expiresAt } = issueTicket(KEY, SEANCE, USER, T0, 120);
    expect(expiresAt).toBe(T0 + 120_000);
    expect(verifyTicket(KEY, ticket, T0 + 90_000)).toEqual({ ok: true, seanceId: SEANCE, utilisateurId: USER, scannedAt: T0 });
  });

  it('expire après le délai', () => {
    const { ticket } = issueTicket(KEY, SEANCE, USER, T0, 120);
    expect(verifyTicket(KEY, ticket, T0 + 120_001)).toEqual({ ok: false, reason: 'expired' });
  });

  it("ne peut pas être réattribué à un autre apprenant", () => {
    const { ticket } = issueTicket(KEY, SEANCE, USER, T0, 120);
    const forged = ticket.replace(USER, 'a2b4c6d8-0000-4000-8000-000000000002');
    expect(verifyTicket(KEY, forged, T0)).toMatchObject({ ok: false, reason: 'invalid_signature' });
  });
});
