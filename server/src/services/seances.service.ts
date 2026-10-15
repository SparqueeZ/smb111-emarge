import { config } from '../config.ts';
import { pool, sqlLocalInstant, withTransaction, type Db } from '../db/pool.ts';
import { badRequest, conflict, forbidden, notFound } from '../errors.ts';
import { primaryRole, type AuthUser } from '../types/auth.ts';
import { signatureFingerprint } from './fingerprint.ts';
import { canOpen, openingAllowedAt } from './rules.ts';
import { issueQrToken } from './tokens.ts';

export type StatutSeance = 'planifiee' | 'ouverte' | 'cloturee' | 'annulee';
export type StatutEmargement = 'en_attente' | 'present' | 'en_retard' | 'absent' | 'excuse';

export interface SeanceRow {
  id: string;
  date: string;
  debut: string;
  fin: string;
  debut_at: Date;
  fin_at: Date;
  salle: string;
  statut: StatutSeance;
  ouverte_le: Date | null;
  close_le: Date | null;
  module_id: string;
  module_code: string;
  module_intitule: string;
  module_couleur: string;
  groupe_id: string;
  groupe_libelle: string;
  groupe_annee: number;
  formation_id: string;
  formation_code: string;
  formation_intitule: string;
  formateur_id: string;
  formateur_prenom: string;
  formateur_nom: string;
  inscrits: number;
  signes: number;
  mon_statut?: StatutEmargement | null;
  mon_horodatage?: Date | null;
}

// Un inscrit est actif à la date d'une séance s'il est entré et pas encore sorti.
export const ACTIVE_INSCRIPTION = `i.date_entree <= s.date AND (i.date_sortie IS NULL OR i.date_sortie > s.date)`;

// Inscrits : figés par les lignes d'émargement dès l'ouverture, sinon calculés depuis les inscriptions.
const SEANCE_SELECT = `
  SELECT s.id, s.date, s.debut, s.fin, s.salle, s.statut, s.ouverte_le, s.close_le,
         ${sqlLocalInstant('s.date', 's.debut')} AS debut_at,
         ${sqlLocalInstant('s.date', 's.fin')} AS fin_at,
         m.id AS module_id, m.code AS module_code, m.intitule AS module_intitule, m.couleur AS module_couleur,
         g.id AS groupe_id, g.libelle AS groupe_libelle, g.annee AS groupe_annee,
         f.id AS formation_id, f.code AS formation_code, f.intitule AS formation_intitule,
         u.id AS formateur_id, u.prenom AS formateur_prenom, u.nom AS formateur_nom,
         CASE WHEN s.statut IN ('ouverte', 'cloturee')
           THEN (SELECT count(*) FROM emargement e WHERE e.seance_id = s.id AND e.role = 'apprenant')
           ELSE (SELECT count(*) FROM inscription i WHERE i.groupe_id = s.groupe_id AND ${ACTIVE_INSCRIPTION})
         END AS inscrits,
         (SELECT count(*) FROM emargement e
           WHERE e.seance_id = s.id AND e.role = 'apprenant' AND e.statut IN ('present', 'en_retard')) AS signes
  FROM seance s
  JOIN module m ON m.id = s.module_id
  JOIN groupe g ON g.id = s.groupe_id
  JOIN formation f ON f.id = g.formation_id
  JOIN utilisateur u ON u.id = s.formateur_id`;

const hhmm = (time: string) => time.slice(0, 5);

export function toSeanceDto(r: SeanceRow) {
  return {
    id: r.id,
    date: r.date,
    debut: hhmm(r.debut),
    fin: hhmm(r.fin),
    debutAt: r.debut_at.toISOString(),
    finAt: r.fin_at.toISOString(),
    ouvertureDes: openingAllowedAt({ debutAt: r.debut_at, finAt: r.fin_at }, config.rules.openBeforeMinutes).toISOString(),
    salle: r.salle,
    statut: r.statut,
    ouverteLe: r.ouverte_le?.toISOString() ?? null,
    closeLe: r.close_le?.toISOString() ?? null,
    module: { id: r.module_id, code: r.module_code, intitule: r.module_intitule, couleur: r.module_couleur },
    groupe: { id: r.groupe_id, libelle: r.groupe_libelle, annee: r.groupe_annee },
    formation: { id: r.formation_id, code: r.formation_code, intitule: r.formation_intitule },
    formateur: { id: r.formateur_id, prenom: r.formateur_prenom, nom: r.formateur_nom },
    inscrits: r.inscrits,
    signes: r.signes,
    ...(r.mon_statut !== undefined && {
      monEmargement: r.mon_statut ? { statut: r.mon_statut, horodatage: r.mon_horodatage?.toISOString() ?? null } : null,
    }),
  };
}
export type SeanceDto = ReturnType<typeof toSeanceDto>;

export interface SeanceFilters {
  du: string;
  au: string;
  groupeId?: string;
  formationId?: string;
  formateurId?: string;
  salle?: string;
}

// RG12 : l'apprenant ne voit que les séances de ses groupes, le formateur les siennes, le gestionnaire tout.
export async function listSeances(user: AuthUser, filters: SeanceFilters): Promise<SeanceDto[]> {
  const params: unknown[] = [filters.du, filters.au];
  const where = ['s.date BETWEEN $1 AND $2'];
  let select = SEANCE_SELECT;
  const role = primaryRole(user.roles);

  if (role === 'apprenant') {
    params.push(user.id);
    select = SEANCE_SELECT.replace(
      'FROM seance s',
      `, me.statut AS mon_statut, me.horodatage AS mon_horodatage
       FROM seance s
       LEFT JOIN emargement me ON me.seance_id = s.id AND me.utilisateur_id = $${params.length}`,
    );
    where.push(`EXISTS (SELECT 1 FROM inscription i WHERE i.groupe_id = s.groupe_id
                AND i.apprenant_id = $${params.length} AND ${ACTIVE_INSCRIPTION})`);
  } else if (role === 'formateur') {
    params.push(user.id);
    where.push(`s.formateur_id = $${params.length}`);
  }
  if (filters.groupeId) {
    params.push(filters.groupeId);
    where.push(`s.groupe_id = $${params.length}`);
  }
  if (filters.formationId) {
    params.push(filters.formationId);
    where.push(`g.formation_id = $${params.length}`);
  }
  if (filters.formateurId) {
    params.push(filters.formateurId);
    where.push(`s.formateur_id = $${params.length}`);
  }
  if (filters.salle) {
    params.push(filters.salle);
    where.push(`s.salle = $${params.length}`);
  }

  const { rows } = await pool.query<SeanceRow>(
    `${select} WHERE ${where.join(' AND ')} ORDER BY s.date, s.debut, g.libelle`,
    params,
  );
  return rows.map(toSeanceDto);
}

export async function findSeance(db: Db, id: string, forUpdate = false): Promise<SeanceRow> {
  const { rows } = await db.query<SeanceRow>(
    `${SEANCE_SELECT} WHERE s.id = $1${forUpdate ? ' FOR UPDATE OF s' : ''}`,
    [id],
  );
  if (!rows[0]) throw notFound('Séance introuvable');
  return rows[0];
}

// Accès en lecture à une séance donnée (RG12, FT-13).
export async function assertCanView(user: AuthUser, seance: SeanceRow): Promise<void> {
  if (user.roles.includes('gestionnaire')) return;
  if (user.roles.includes('formateur') && seance.formateur_id === user.id) return;
  if (user.roles.includes('apprenant')) {
    const { rowCount } = await pool.query(
      `SELECT 1 FROM inscription i JOIN seance s ON s.groupe_id = i.groupe_id
       WHERE s.id = $1 AND i.apprenant_id = $2 AND ${ACTIVE_INSCRIPTION}`,
      [seance.id, user.id],
    );
    if (rowCount) return;
  }
  throw forbidden('Cette séance ne vous concerne pas');
}

// RG02 : seul le formateur de la séance pilote l'émargement.
export function assertIsSeanceFormateur(user: AuthUser, seance: SeanceRow): void {
  if (seance.formateur_id !== user.id) throw forbidden("Seul le formateur de la séance peut piloter l'émargement");
}

export async function getSeance(user: AuthUser, id: string): Promise<SeanceDto> {
  const seance = await findSeance(pool, id);
  await assertCanView(user, seance);
  return toSeanceDto(seance);
}

// UC-03 : ouverture de l'émargement. Idempotent si la séance est déjà ouverte.
export async function ouvrirSeance(user: AuthUser, id: string, now = new Date()): Promise<SeanceDto> {
  return withTransaction(async (tx) => {
    const seance = await findSeance(tx, id, true);
    assertIsSeanceFormateur(user, seance);
    if (seance.statut === 'ouverte') return toSeanceDto(seance);
    if (seance.statut !== 'planifiee') throw conflict('transition_interdite', `Séance ${seance.statut}, ouverture impossible`);
    const window = { debutAt: seance.debut_at, finAt: seance.fin_at };
    if (!canOpen(window, now, config.rules.openBeforeMinutes)) {
      throw now > seance.fin_at
        ? conflict('seance_terminee', 'La séance est terminée')
        : conflict('ouverture_trop_tot', 'Ouverture possible 15 minutes avant le début');
    }

    await tx.query(`UPDATE seance SET statut = 'ouverte', ouverte_le = $2 WHERE id = $1`, [id, now]);
    // Une ligne « en attente » par inscrit actif à la date de la séance.
    await tx.query(
      `INSERT INTO emargement (seance_id, utilisateur_id, role, statut)
       SELECT s.id, i.apprenant_id, 'apprenant', 'en_attente'
       FROM seance s JOIN inscription i ON i.groupe_id = s.groupe_id
       WHERE s.id = $1 AND ${ACTIVE_INSCRIPTION}
       ON CONFLICT (seance_id, utilisateur_id) DO NOTHING`,
      [id],
    );
    return toSeanceDto(await findSeance(tx, id));
  });
}

// Jeton QR courant (US06) : renouvelé par le client toutes les 30 s.
export async function currentQr(user: AuthUser, id: string, now = Date.now()) {
  const seance = await findSeance(pool, id);
  assertIsSeanceFormateur(user, seance);
  if (seance.statut !== 'ouverte') throw conflict('seance_non_ouverte', "L'émargement n'est pas ouvert");
  const token = issueQrToken(config.qr.key, id, now);
  return {
    token,
    emisLe: new Date(now).toISOString(),
    expireLe: new Date(now + config.qr.ttlSeconds * 1000).toISOString(),
    dureeSecondes: config.qr.ttlSeconds,
  };
}

// UC-04 / RG07 / RG08 : clôture signée ; les non-signataires passent « absent », la feuille est figée.
export async function cloturerSeance(user: AuthUser, id: string, signature: Buffer, now = new Date()) {
  return withTransaction(async (tx) => {
    const seance = await findSeance(tx, id, true);
    assertIsSeanceFormateur(user, seance);
    if (seance.statut !== 'ouverte') throw conflict('transition_interdite', "Seule une séance ouverte peut être clôturée");

    const absents = await tx.query(
      `UPDATE emargement SET statut = 'absent' WHERE seance_id = $1 AND statut = 'en_attente'`,
      [id],
    );
    await tx.query(
      `INSERT INTO emargement (seance_id, utilisateur_id, role, statut, horodatage, signature, empreinte)
       VALUES ($1, $2, 'formateur', 'present', $3, $4, $5)`,
      [id, user.id, now, signature, signatureFingerprint(id, user.id, now, signature)],
    );
    await tx.query(`UPDATE seance SET statut = 'cloturee', close_le = $2 WHERE id = $1`, [id, now]);
    return { seance: toSeanceDto(await findSeance(tx, id)), absents: absents.rowCount ?? 0 };
  });
}

export interface SeanceInput {
  moduleId: string;
  groupeId: string;
  formateurId: string;
  salle: string;
  date: string;
  debut: string;
  fin: string;
}

// Contrôles de planification : cohérence module/groupe, formateur valide, pas de chevauchement.
async function assertPlanifiable(db: Db, input: SeanceInput, excludeId?: string): Promise<void> {
  if (input.fin <= input.debut) throw badRequest('horaires', 'La fin doit être après le début');
  const { rows } = await db.query<{ module_ok: boolean; formateur_ok: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM module m JOIN groupe g ON g.formation_id = m.formation_id
                    WHERE m.id = $1 AND g.id = $2) AS module_ok,
            EXISTS (SELECT 1 FROM utilisateur WHERE id = $3 AND profil = 'formateur') AS formateur_ok`,
    [input.moduleId, input.groupeId, input.formateurId],
  );
  if (!rows[0]?.module_ok) throw badRequest('module', "Ce module n'appartient pas à la formation du groupe");
  if (!rows[0]?.formateur_ok) throw badRequest('formateur', 'Formateur inconnu');

  const overlap = await db.query<{ motif: string }>(
    `SELECT CASE WHEN groupe_id = $2 THEN 'le groupe'
                 WHEN formateur_id = $3 THEN 'le formateur'
                 ELSE 'la salle' END AS motif
     FROM seance
     WHERE date = $1 AND statut <> 'annulee' AND debut < $6 AND fin > $5
       AND (groupe_id = $2 OR formateur_id = $3 OR salle = $4)
       AND ($7::uuid IS NULL OR id <> $7)
     LIMIT 1`,
    [input.date, input.groupeId, input.formateurId, input.salle, input.debut, input.fin, excludeId ?? null],
  );
  if (overlap.rows[0]) throw conflict('chevauchement', `Créneau déjà occupé pour ${overlap.rows[0].motif}`);
}

export async function createSeance(input: SeanceInput): Promise<SeanceDto> {
  return withTransaction(async (tx) => {
    await assertPlanifiable(tx, input);
    const { rows } = await tx.query<{ id: string }>(
      `INSERT INTO seance (module_id, groupe_id, formateur_id, salle, date, debut, fin)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [input.moduleId, input.groupeId, input.formateurId, input.salle, input.date, input.debut, input.fin],
    );
    return toSeanceDto(await findSeance(tx, rows[0]!.id));
  });
}

export async function updateSeance(id: string, input: SeanceInput): Promise<SeanceDto> {
  return withTransaction(async (tx) => {
    const seance = await findSeance(tx, id, true);
    if (seance.statut !== 'planifiee') throw conflict('transition_interdite', 'Seule une séance planifiée se modifie');
    await assertPlanifiable(tx, input, id);
    await tx.query(
      `UPDATE seance SET module_id = $2, groupe_id = $3, formateur_id = $4, salle = $5, date = $6, debut = $7, fin = $8
       WHERE id = $1`,
      [id, input.moduleId, input.groupeId, input.formateurId, input.salle, input.date, input.debut, input.fin],
    );
    return toSeanceDto(await findSeance(tx, id));
  });
}

// Machine à états : Planifiée → Annulée (gestionnaire).
export async function annulerSeance(id: string): Promise<SeanceDto> {
  return withTransaction(async (tx) => {
    const seance = await findSeance(tx, id, true);
    if (seance.statut !== 'planifiee') throw conflict('transition_interdite', 'Seule une séance planifiée peut être annulée');
    await tx.query(`UPDATE seance SET statut = 'annulee' WHERE id = $1`, [id]);
    return toSeanceDto(await findSeance(tx, id));
  });
}

export async function listSalles(): Promise<string[]> {
  const { rows } = await pool.query<{ salle: string }>('SELECT DISTINCT salle FROM seance ORDER BY salle');
  return rows.map((r) => r.salle);
}
