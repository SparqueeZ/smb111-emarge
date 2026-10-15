import { createRemoteJWKSet, jwtVerify, SignJWT, type JWTPayload } from 'jose';
import { config } from '../config.ts';
import { pool } from '../db/pool.ts';
import { GROUP_TO_ROLE, ROLE_TO_GROUP, primaryRole, type AuthUser, type Role } from '../types/auth.ts';

const DEV_ISSUER = 'emarge-dev';

interface TokenClaims extends JWTPayload {
  sub: string;
  preferred_username?: string;
  given_name?: string;
  family_name?: string;
  email?: string;
  groups?: string[];
}

// Clés JWKS mises en cache par jose ; lues via Traefik avec la PKI interne (NODE_EXTRA_CA_CERTS).
const jwks =
  config.auth.mode === 'oidc' && config.auth.issuer
    ? createRemoteJWKSet(new URL(config.auth.jwksUri ?? `${config.auth.issuer}/protocol/openid-connect/certs`))
    : null;

const devKey = config.auth.devSecret ? new TextEncoder().encode(config.auth.devSecret) : null;

// Vérifie signature, `iss`, `aud` et `exp` (brief §3). Lève une erreur jose si invalide.
export async function verifyAccessToken(token: string): Promise<TokenClaims> {
  if (config.auth.mode === 'dev') {
    const { payload } = await jwtVerify<TokenClaims>(token, devKey!, {
      issuer: DEV_ISSUER,
      audience: config.auth.audience,
    });
    return payload;
  }
  const { payload } = await jwtVerify<TokenClaims>(token, jwks!, {
    issuer: config.auth.issuer,
    audience: config.auth.audience,
  });
  return payload;
}

export function rolesFromClaims(claims: TokenClaims): Role[] {
  const roles = (claims.groups ?? [])
    .map((g) => GROUP_TO_ROLE[g.replace(/^\//, '')])
    .filter((r): r is Role => r !== undefined);
  return [...new Set(roles)];
}

// Cache par réplica, sans état partagé : évite une écriture en base à chaque requête.
const CACHE_TTL_MS = 60_000;
const cache = new Map<string, { user: AuthUser; expires: number }>();

export const clearIdentityCache = () => cache.clear();

// Rattache le jeton à une ligne `utilisateur` (brief 12.6) :
// par `sub` si connu, sinon par identifiant (inscrit avant sa première connexion), sinon création.
export async function resolveUser(claims: TokenClaims): Promise<AuthUser | null> {
  const cached = cache.get(claims.sub);
  if (cached && cached.expires > Date.now()) return cached.user;

  const roles = rolesFromClaims(claims);
  const identifiant = claims.preferred_username ?? claims.sub;
  const { rows } = await pool.query<{ id: string; sub_keycloak: string; prenom: string; nom: string }>(
    `INSERT INTO utilisateur (sub_keycloak, identifiant, prenom, nom, email, profil)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (identifiant) DO UPDATE SET
       sub_keycloak = COALESCE(utilisateur.sub_keycloak, EXCLUDED.sub_keycloak),
       prenom = COALESCE(NULLIF($3, ''), utilisateur.prenom),
       nom = COALESCE(NULLIF($4, ''), utilisateur.nom),
       email = COALESCE($5, utilisateur.email),
       profil = EXCLUDED.profil
     RETURNING id, sub_keycloak, prenom, nom`,
    [claims.sub, identifiant, claims.given_name ?? '', claims.family_name ?? '', claims.email ?? null, primaryRole(roles)],
  );
  const row = rows[0];
  // Identifiant déjà rattaché à un autre compte Keycloak : on refuse plutôt que d'usurper.
  if (!row || row.sub_keycloak !== claims.sub) return null;

  const user: AuthUser = { id: row.id, sub: claims.sub, identifiant, prenom: row.prenom, nom: row.nom, roles };
  cache.set(claims.sub, { user, expires: Date.now() + CACHE_TTL_MS });
  return user;
}

// Mode dev uniquement : jeton au format Keycloak pour un compte du seed.
export async function issueDevToken(u: {
  sub: string;
  identifiant: string;
  prenom: string;
  nom: string;
  email: string | null;
  profil: Role;
}): Promise<{ token: string; expiresIn: number }> {
  const expiresIn = 8 * 3600;
  const token = await new SignJWT({
    preferred_username: u.identifiant,
    given_name: u.prenom,
    family_name: u.nom,
    email: u.email ?? undefined,
    groups: [ROLE_TO_GROUP[u.profil]],
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(u.sub)
    .setIssuer(DEV_ISSUER)
    .setAudience(config.auth.audience)
    .setIssuedAt()
    .setExpirationTime(`${expiresIn}s`)
    .sign(devKey!);
  return { token, expiresIn };
}
