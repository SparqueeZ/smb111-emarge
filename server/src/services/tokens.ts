import { createHmac, timingSafeEqual } from 'node:crypto';

// Jetons sans état : n'importe quel réplica de l'API peut les vérifier (EXG FCT 03).
//
// Jeton QR (RG03, brief 12.2 et 12.3) : `<seanceId>.<émisLeMs>.<hmac>`
//   - clé dérivée par séance depuis la clé maîtresse : rien de secret en base ;
//   - valable `ttl` secondes à partir de son émission.
// Ticket de signature (brief 12.1) : `<seanceId>.<utilisateurId>.<scanneLeMs>.<expireLeMs>.<hmac>`
//   - délivré après un scan valide, il laisse à l'apprenant le temps de signer.
//   - l'usage unique est garanti par la base (un seul émargement par séance et par apprenant).

const CLOCK_SKEW_MS = 5_000;

export type TokenFailure = 'malformed' | 'invalid_signature' | 'expired';
export type VerifyResult<T> = ({ ok: true } & T) | { ok: false; reason: TokenFailure };

const hmac = (key: string | Buffer, data: string) => createHmac('sha256', key).update(data).digest();

function safeEqual(expected: Buffer, provided: string): boolean {
  const given = Buffer.from(provided, 'base64url');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const deriveSeanceKey = (masterKey: string, seanceId: string) => hmac(masterKey, `qr:seance:${seanceId}`);
const deriveTicketKey = (masterKey: string) => hmac(masterKey, 'ticket:signature');

export function issueQrToken(masterKey: string, seanceId: string, now = Date.now()): string {
  const payload = `${seanceId}.${now}`;
  return `${payload}.${hmac(deriveSeanceKey(masterKey, seanceId), payload).toString('base64url')}`;
}

export function verifyQrToken(
  masterKey: string,
  token: string,
  ttlSeconds: number,
  now = Date.now(),
): VerifyResult<{ seanceId: string; issuedAt: number }> {
  const parts = token.split('.');
  if (parts.length !== 3) return { ok: false, reason: 'malformed' };
  const [seanceId, issuedRaw, sig] = parts as [string, string, string];
  const issuedAt = Number(issuedRaw);
  if (!seanceId || !Number.isSafeInteger(issuedAt)) return { ok: false, reason: 'malformed' };

  const expected = hmac(deriveSeanceKey(masterKey, seanceId), `${seanceId}.${issuedRaw}`);
  if (!safeEqual(expected, sig)) return { ok: false, reason: 'invalid_signature' };
  if (issuedAt > now + CLOCK_SKEW_MS || now - issuedAt > ttlSeconds * 1000) {
    return { ok: false, reason: 'expired' };
  }
  return { ok: true, seanceId, issuedAt };
}

export function issueTicket(
  masterKey: string,
  seanceId: string,
  utilisateurId: string,
  scannedAt: number,
  ttlSeconds: number,
): { ticket: string; expiresAt: number } {
  const expiresAt = scannedAt + ttlSeconds * 1000;
  const payload = `${seanceId}.${utilisateurId}.${scannedAt}.${expiresAt}`;
  return {
    ticket: `${payload}.${hmac(deriveTicketKey(masterKey), payload).toString('base64url')}`,
    expiresAt,
  };
}

export function verifyTicket(
  masterKey: string,
  ticket: string,
  now = Date.now(),
): VerifyResult<{ seanceId: string; utilisateurId: string; scannedAt: number }> {
  const parts = ticket.split('.');
  if (parts.length !== 5) return { ok: false, reason: 'malformed' };
  const [seanceId, utilisateurId, scannedRaw, expiresRaw, sig] = parts as [string, string, string, string, string];
  const scannedAt = Number(scannedRaw);
  const expiresAt = Number(expiresRaw);
  if (!Number.isSafeInteger(scannedAt) || !Number.isSafeInteger(expiresAt)) return { ok: false, reason: 'malformed' };

  const expected = hmac(deriveTicketKey(masterKey), parts.slice(0, 4).join('.'));
  if (!safeEqual(expected, sig)) return { ok: false, reason: 'invalid_signature' };
  if (now > expiresAt) return { ok: false, reason: 'expired' };
  return { ok: true, seanceId, utilisateurId, scannedAt };
}
