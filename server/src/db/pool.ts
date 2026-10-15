import pg from 'pg';
import { config } from '../config.ts';
import { logger } from '../logger.ts';

// Dates et heures PostgreSQL gardées en chaînes ('2026-10-15', '09:00:00') :
// pas de conversion implicite dans le fuseau du processus.
pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v);
pg.types.setTypeParser(pg.types.builtins.TIME, (v) => v);
pg.types.setTypeParser(pg.types.builtins.INT8, (v) => Number(v));

export const pool = new pg.Pool({
  max: Number(process.env.PGPOOL_MAX ?? 10),
  connectionTimeoutMillis: 5000,
});

// Fuseau du centre de formation, écrit en clair dans le SQL plutôt que via le paramètre de session
// TimeZone (ignoré par certains intermédiaires comme PgBouncer).
if (!/^[A-Za-z0-9_/+-]+$/.test(config.timezone)) throw new Error(`APP_TIMEZONE invalide : ${config.timezone}`);
const TZ = `'${config.timezone}'`;

// Instant (timestamptz) d'une date et d'une heure civiles du centre.
export const sqlLocalInstant = (date: string, time: string) => `((${date} + ${time}) AT TIME ZONE ${TZ})`;
// Date civile du jour dans le fuseau du centre.
export const SQL_TODAY = `(now() AT TIME ZONE ${TZ})::date`;

// Une connexion inactive peut tomber (bascule PostgreSQL) : on journalise sans planter.
pool.on('error', (err) => {
  logger.error({ err }, 'pg pool error');
});

export type Db = pg.Pool | pg.PoolClient;

export async function ping(): Promise<void> {
  await pool.query('SELECT 1');
}

// Exécute `fn` dans une transaction ; ROLLBACK sur toute erreur.
export async function withTransaction<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
