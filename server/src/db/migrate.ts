// Migrations versionnées : fichiers SQL `NNN_nom.sql` appliqués dans l'ordre, une seule fois.
// En Kubernetes, lancé par un Job avant le démarrage de l'API (brief §4).
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from './pool.ts';
import { logger } from '../logger.ts';

const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');
// Verrou consultatif : deux exécutions simultanées ne s'appliquent pas en double.
const LOCK_ID = 7_301_111;

export async function migrate(): Promise<string[]> {
  const client = await pool.connect();
  const applied: string[] = [];
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_ID]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migration (
        version     text PRIMARY KEY,
        applique_le timestamptz NOT NULL DEFAULT now()
      )`);
    const { rows } = await client.query<{ version: string }>('SELECT version FROM schema_migration');
    const done = new Set(rows.map((r) => r.version));

    const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      const version = file.replace(/\.sql$/, '');
      if (done.has(version)) continue;
      const sql = await readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migration (version) VALUES ($1)', [version]);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`Échec de la migration ${version}`, { cause: err });
      }
      logger.info({ version }, 'migration appliquée');
      applied.push(version);
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_ID]).catch(() => {});
    client.release();
  }
  return applied;
}

if (import.meta.main) {
  migrate()
    .then((applied) => logger.info({ count: applied.length }, 'migrations terminées'))
    .catch((err) => {
      logger.fatal({ err }, 'migrations en échec');
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
