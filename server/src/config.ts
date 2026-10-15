import os from 'node:os';
import { z } from 'zod';

// Toute la configuration passe par des variables d'environnement (DAT §2).
// La connexion PostgreSQL utilise les variables standard lues par `pg` :
// PGHOST, PGPORT, PGDATABASE, PGUSER, PGPASSWORD, PGSSLMODE.
const schema = z
  .object({
    PORT: z.coerce.number().int().default(8000),
    MANAGEMENT_PORT: z.coerce.number().int().default(8081),
    // Nom du pod injecté par la Downward API en Kubernetes, nom d'hôte sinon.
    POD_NAME: z.string().default(os.hostname()),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

    APP_TIMEZONE: z.string().default('Europe/Paris'),

    // dev : connexion simulée (comptes du seed), à n'utiliser qu'en développement.
    // oidc : jetons Keycloak vérifiés via JWKS.
    AUTH_MODE: z.enum(['dev', 'oidc']).default('oidc'),
    DEV_JWT_SECRET: z.string().min(32).optional(),
    OIDC_ISSUER: z.url().optional(),
    OIDC_AUDIENCE: z.string().default('emarge'),
    OIDC_JWKS_URI: z.url().optional(),

    // Clé maîtresse HMAC : les clés par séance en sont dérivées (brief 12.3).
    QR_HMAC_KEY: z.string().min(32),
    QR_TTL_SECONDS: z.coerce.number().int().positive().default(30),
    TICKET_TTL_SECONDS: z.coerce.number().int().positive().default(120),
    OPEN_BEFORE_MINUTES: z.coerce.number().int().nonnegative().default(15),
    LATE_AFTER_MINUTES: z.coerce.number().int().nonnegative().default(15),
  })
  .refine((env) => env.AUTH_MODE !== 'dev' || env.DEV_JWT_SECRET, {
    message: 'DEV_JWT_SECRET est requis quand AUTH_MODE=dev',
    path: ['DEV_JWT_SECRET'],
  })
  .refine((env) => env.AUTH_MODE !== 'oidc' || env.OIDC_ISSUER, {
    message: 'OIDC_ISSUER est requis quand AUTH_MODE=oidc',
    path: ['OIDC_ISSUER'],
  });

function load() {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    console.error(
      JSON.stringify({ level: 'fatal', msg: 'configuration invalide', issues: z.flattenError(parsed.error).fieldErrors }),
    );
    process.exit(1);
  }
  const env = parsed.data;
  return {
    port: env.PORT,
    managementPort: env.MANAGEMENT_PORT,
    podName: env.POD_NAME,
    logLevel: env.LOG_LEVEL,
    timezone: env.APP_TIMEZONE,
    auth: {
      mode: env.AUTH_MODE,
      devSecret: env.DEV_JWT_SECRET,
      issuer: env.OIDC_ISSUER,
      audience: env.OIDC_AUDIENCE,
      jwksUri: env.OIDC_JWKS_URI,
    },
    qr: {
      key: env.QR_HMAC_KEY,
      ttlSeconds: env.QR_TTL_SECONDS,
      ticketTtlSeconds: env.TICKET_TTL_SECONDS,
    },
    rules: {
      openBeforeMinutes: env.OPEN_BEFORE_MINUTES,
      lateAfterMinutes: env.LATE_AFTER_MINUTES,
    },
  };
}

export const config = load();
export type Config = typeof config;
