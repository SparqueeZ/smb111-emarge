import { pool, SQL_TODAY, withTransaction } from '../db/pool.ts';
import { conflict, notFound } from '../errors.ts';

// --- Formations et modules (US10) ---

export async function listFormations() {
  const { rows } = await pool.query(
    `SELECT f.id, f.code, f.intitule,
            COALESCE(json_agg(json_build_object('id', m.id, 'code', m.code, 'intitule', m.intitule, 'couleur', m.couleur)
                     ORDER BY m.code) FILTER (WHERE m.id IS NOT NULL), '[]') AS modules,
            (SELECT count(*) FROM groupe g WHERE g.formation_id = f.id) AS groupes
     FROM formation f LEFT JOIN module m ON m.formation_id = f.id
     GROUP BY f.id ORDER BY f.code`,
  );
  return rows;
}

export async function createFormation(input: { code: string; intitule: string }) {
  const { rows } = await pool.query(
    'INSERT INTO formation (code, intitule) VALUES ($1, $2) RETURNING id, code, intitule',
    [input.code, input.intitule],
  );
  return rows[0];
}

export async function updateFormation(id: string, input: { code: string; intitule: string }) {
  const { rows } = await pool.query(
    'UPDATE formation SET code = $2, intitule = $3 WHERE id = $1 RETURNING id, code, intitule',
    [id, input.code, input.intitule],
  );
  if (!rows[0]) throw notFound('Formation introuvable');
  return rows[0];
}

export interface ModuleInput {
  code: string;
  intitule: string;
  couleur: string;
}

export async function createModule(formationId: string, input: ModuleInput) {
  const { rows } = await pool.query(
    `INSERT INTO module (formation_id, code, intitule, couleur) VALUES ($1, $2, $3, $4)
     RETURNING id, code, intitule, couleur`,
    [formationId, input.code.toUpperCase(), input.intitule, input.couleur],
  );
  return rows[0];
}

export async function updateModule(id: string, input: ModuleInput) {
  const { rows } = await pool.query(
    `UPDATE module SET code = $2, intitule = $3, couleur = $4 WHERE id = $1 RETURNING id, code, intitule, couleur`,
    [id, input.code.toUpperCase(), input.intitule, input.couleur],
  );
  if (!rows[0]) throw notFound('Module introuvable');
  return rows[0];
}

// --- Groupes (US10) ---

const GROUPE_SELECT = `
  SELECT g.id, g.libelle, g.annee,
         json_build_object('id', f.id, 'code', f.code, 'intitule', f.intitule) AS formation,
         (SELECT count(*) FROM inscription i
           WHERE i.groupe_id = g.id AND (i.date_sortie IS NULL OR i.date_sortie > ${SQL_TODAY}))::int AS actifs,
         (SELECT count(*) FROM inscription i
           WHERE i.groupe_id = g.id AND i.date_sortie <= ${SQL_TODAY})::int AS sortis,
         (SELECT count(*) FROM seance s WHERE s.groupe_id = g.id)::int AS seances
  FROM groupe g JOIN formation f ON f.id = g.formation_id`;

// `formateurId` : restreint aux groupes où ce formateur a au moins une séance (« Mes groupes »).
export async function listGroupes(filters: { formationId?: string; formateurId?: string } = {}) {
  const params: unknown[] = [];
  const where: string[] = [];
  if (filters.formationId) {
    params.push(filters.formationId);
    where.push(`g.formation_id = $${params.length}`);
  }
  if (filters.formateurId) {
    params.push(filters.formateurId);
    where.push(`EXISTS (SELECT 1 FROM seance s WHERE s.groupe_id = g.id AND s.formateur_id = $${params.length})`);
  }
  const { rows } = await pool.query(
    `${GROUPE_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY f.code, g.annee DESC, g.libelle`,
    params,
  );
  return rows;
}

export async function formateurIntervientDans(formateurId: string, groupeId: string): Promise<boolean> {
  const { rowCount } = await pool.query('SELECT 1 FROM seance WHERE formateur_id = $1 AND groupe_id = $2 LIMIT 1', [
    formateurId,
    groupeId,
  ]);
  return Boolean(rowCount);
}

export async function getGroupe(id: string) {
  const { rows } = await pool.query(`${GROUPE_SELECT} WHERE g.id = $1`, [id]);
  if (!rows[0]) throw notFound('Groupe introuvable');
  const inscriptions = await pool.query(
    `SELECT u.id, u.identifiant, u.prenom, u.nom, u.email, i.date_entree, i.date_sortie,
            CASE WHEN i.date_sortie IS NOT NULL AND i.date_sortie <= ${SQL_TODAY} THEN 'desactive'
                 WHEN u.sub_keycloak IS NULL THEN 'premiere_connexion'
                 ELSE 'actif' END AS compte
     FROM inscription i JOIN utilisateur u ON u.id = i.apprenant_id
     WHERE i.groupe_id = $1
     ORDER BY u.nom, u.prenom`,
    [id],
  );
  return {
    ...rows[0],
    inscriptions: inscriptions.rows.map((r) => ({
      apprenant: { id: r.id, identifiant: r.identifiant, prenom: r.prenom, nom: r.nom, email: r.email },
      dateEntree: r.date_entree,
      dateSortie: r.date_sortie,
      compte: r.compte,
    })),
  };
}

export interface GroupeInput {
  formationId: string;
  libelle: string;
  annee: number;
}

export async function createGroupe(input: GroupeInput) {
  const { rows } = await pool.query<{ id: string }>(
    'INSERT INTO groupe (formation_id, libelle, annee) VALUES ($1, $2, $3) RETURNING id',
    [input.formationId, input.libelle, input.annee],
  );
  return getGroupe(rows[0]!.id);
}

export async function updateGroupe(id: string, input: GroupeInput) {
  const { rowCount } = await pool.query(
    'UPDATE groupe SET formation_id = $2, libelle = $3, annee = $4 WHERE id = $1',
    [id, input.formationId, input.libelle, input.annee],
  );
  if (!rowCount) throw notFound('Groupe introuvable');
  return getGroupe(id);
}

// US10 : suppression refusée tant que des séances sont rattachées au groupe (FT-17).
export async function deleteGroupe(id: string) {
  await withTransaction(async (tx) => {
    const { rows } = await tx.query<{ n: number }>('SELECT count(*)::int AS n FROM seance WHERE groupe_id = $1', [id]);
    const n = rows[0]?.n ?? 0;
    if (n > 0) throw conflict('groupe_utilise', `Impossible : ${n} séance(s) rattachée(s) à ce groupe`);
    await tx.query('DELETE FROM inscription WHERE groupe_id = $1', [id]);
    const res = await tx.query('DELETE FROM groupe WHERE id = $1', [id]);
    if (!res.rowCount) throw notFound('Groupe introuvable');
  });
}

// --- Inscriptions (US11) ---

export interface InscriptionInput {
  identifiant: string;
  prenom: string;
  nom: string;
  email?: string | undefined;
  dateEntree: string;
}

// Inscription par identifiant Keycloak ; le compte est rattaché à sa première connexion (brief 12.6).
export async function inscrire(groupeId: string, input: InscriptionInput) {
  return withTransaction(async (tx) => {
    const user = await tx.query<{ id: string }>(
      `INSERT INTO utilisateur (identifiant, prenom, nom, email, profil) VALUES ($1, $2, $3, $4, 'apprenant')
       ON CONFLICT (identifiant) DO UPDATE SET identifiant = EXCLUDED.identifiant
       RETURNING id`,
      [input.identifiant, input.prenom, input.nom, input.email ?? null],
    );
    const apprenantId = user.rows[0]!.id;
    // Réinscription d'un apprenant sorti : on efface la date de sortie.
    await tx.query(
      `INSERT INTO inscription (groupe_id, apprenant_id, date_entree) VALUES ($1, $2, $3)
       ON CONFLICT (groupe_id, apprenant_id) DO UPDATE SET date_sortie = NULL`,
      [groupeId, apprenantId, input.dateEntree],
    );
    return { apprenantId };
  });
}

export async function faireSortir(groupeId: string, apprenantId: string, dateSortie: string) {
  const { rowCount } = await pool.query(
    `UPDATE inscription SET date_sortie = GREATEST($3::date, date_entree)
     WHERE groupe_id = $1 AND apprenant_id = $2 AND date_sortie IS NULL`,
    [groupeId, apprenantId, dateSortie],
  );
  if (!rowCount) throw notFound('Inscription active introuvable');
}

// --- Utilisateurs ---

export async function listUtilisateurs(profil?: string) {
  const { rows } = await pool.query(
    `SELECT id, identifiant, prenom, nom, profil FROM utilisateur
     ${profil ? 'WHERE profil = $1' : ''} ORDER BY nom, prenom`,
    profil ? [profil] : [],
  );
  return rows;
}
