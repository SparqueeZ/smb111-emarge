import type { Logger } from 'pino';
import { config } from '../config.ts';
import { pool, withTransaction } from '../db/pool.ts';
import { badRequest, conflict, forbidden, gone, notFound } from '../errors.ts';
import { signaturesTotal } from '../metrics.ts';
import type { AuthUser } from '../types/auth.ts';
import { toDataUrl } from '../utils/validation.ts';
import { shortFingerprint, signatureFingerprint } from './fingerprint.ts';
import { attendanceStatus, canSign } from './rules.ts';
import {
  ACTIVE_INSCRIPTION,
  assertCanView,
  findSeance,
  toSeanceDto,
  type StatutEmargement,
} from './seances.service.ts';
import { issueTicket, verifyQrToken, verifyTicket } from './tokens.ts';

interface EmargementRow {
  id: string;
  role: 'apprenant' | 'formateur';
  statut: StatutEmargement;
  horodatage: Date | null;
  empreinte: string | null;
  signature?: Buffer | null;
  utilisateur_id: string;
  identifiant: string;
  prenom: string;
  nom: string;
  corrige: boolean;
}

// US07 : signataires et statuts d'une séance (formateur de la séance ou gestionnaire).
// Les images de signature ne sont envoyées que sur demande (écran de clôture), pas au rafraîchissement.
export async function listEmargements(user: AuthUser, seanceId: string, withSignatures: boolean) {
  const seance = await findSeance(pool, seanceId);
  if (!user.roles.includes('gestionnaire') && seance.formateur_id !== user.id) {
    throw forbidden('Cette séance ne vous concerne pas');
  }

  // Avant ouverture, les inscrits actifs sont listés « en attente » pour préparer la feuille.
  const { rows } =
    seance.statut === 'planifiee'
      ? await pool.query<EmargementRow>(
          `SELECT NULL AS id, 'apprenant' AS role, 'en_attente' AS statut, NULL AS horodatage, NULL AS empreinte,
                  u.id AS utilisateur_id, u.identifiant, u.prenom, u.nom, false AS corrige
           FROM seance s JOIN inscription i ON i.groupe_id = s.groupe_id JOIN utilisateur u ON u.id = i.apprenant_id
           WHERE s.id = $1 AND ${ACTIVE_INSCRIPTION}
           ORDER BY u.nom, u.prenom`,
          [seanceId],
        )
      : await pool.query<EmargementRow>(
          `SELECT e.id, e.role, e.statut, e.horodatage, e.empreinte, ${withSignatures ? 'e.signature,' : ''}
                  u.id AS utilisateur_id, u.identifiant, u.prenom, u.nom,
                  EXISTS (SELECT 1 FROM correction c WHERE c.emargement_id = e.id) AS corrige
           FROM emargement e JOIN utilisateur u ON u.id = e.utilisateur_id
           WHERE e.seance_id = $1
           ORDER BY e.horodatage NULLS LAST, u.nom, u.prenom`,
          [seanceId],
        );

  const toDto = (r: EmargementRow) => ({
    id: r.id,
    statut: r.statut,
    horodatage: r.horodatage?.toISOString() ?? null,
    empreinte: r.empreinte,
    corrige: r.corrige,
    utilisateur: { id: r.utilisateur_id, identifiant: r.identifiant, prenom: r.prenom, nom: r.nom },
    ...(withSignatures && { signature: toDataUrl(r.signature ?? null) }),
  });
  const formateur = rows.find((r) => r.role === 'formateur');
  return {
    seance: toSeanceDto(seance),
    emargements: rows.filter((r) => r.role === 'apprenant').map(toDto),
    signatureFormateur: formateur ? toDto(formateur) : null,
  };
}

// Étape 1 de UC-01 (brief 12.1) : le QR est vérifié au scan et échangé contre un ticket de signature.
export async function scanner(user: AuthUser, token: string, log: Logger, now = Date.now()) {
  const verified = verifyQrToken(config.qr.key, token, config.qr.ttlSeconds, now);
  if (!verified.ok) {
    if (verified.reason === 'expired') {
      log.warn({ event: 'qr_expire' }, 'QR expiré');
      throw gone('qr_expire', 'Ce code a expiré');
    }
    log.warn({ event: 'qr_falsifie', reason: verified.reason }, 'QR invalide');
    throw badRequest('qr_invalide', "Ce code n'est pas un code Émarge valide");
  }

  const seance = await findSeance(pool, verified.seanceId);
  if (seance.statut !== 'ouverte') throw conflict('seance_non_ouverte', "L'émargement de cette séance n'est pas ouvert");
  if (!canSign({ debutAt: seance.debut_at, finAt: seance.fin_at }, new Date(now))) {
    throw conflict('seance_terminee', 'La séance est terminée');
  }

  // Inscrit arrivé dans le groupe après l'ouverture : sa ligne est créée maintenant.
  await pool.query(
    `INSERT INTO emargement (seance_id, utilisateur_id, role, statut)
     SELECT s.id, i.apprenant_id, 'apprenant', 'en_attente'
     FROM seance s JOIN inscription i ON i.groupe_id = s.groupe_id
     WHERE s.id = $1 AND i.apprenant_id = $2 AND ${ACTIVE_INSCRIPTION}
     ON CONFLICT (seance_id, utilisateur_id) DO NOTHING`,
    [seance.id, user.id],
  );
  const { rows } = await pool.query<{ statut: StatutEmargement }>(
    `SELECT statut FROM emargement WHERE seance_id = $1 AND utilisateur_id = $2 AND role = 'apprenant'`,
    [seance.id, user.id],
  );
  if (!rows[0]) {
    log.warn({ event: 'acces_refuse', reason: 'non_inscrit', seance: seance.id }, 'apprenant non inscrit');
    throw forbidden("Vous n'êtes pas inscrit à cette séance");
  }
  if (rows[0].statut !== 'en_attente') {
    log.warn({ event: 'double_signature', seance: seance.id }, 'double signature refusée');
    throw conflict('deja_signe', 'Vous avez déjà signé pour cette séance');
  }

  const { ticket, expiresAt } = issueTicket(config.qr.key, seance.id, user.id, now, config.qr.ticketTtlSeconds);
  return { ticket, expireLe: new Date(expiresAt).toISOString(), seance: toSeanceDto(seance) };
}

// Étape 2 de UC-01 : enregistrement de la signature. L'heure retenue est celle du scan (heure serveur, RG05).
export async function signer(user: AuthUser, ticket: string, signature: Buffer, log: Logger, now = Date.now()) {
  const verified = verifyTicket(config.qr.key, ticket, now);
  if (!verified.ok) {
    if (verified.reason === 'expired') {
      log.warn({ event: 'ticket_expire' }, 'ticket de signature expiré');
      throw gone('ticket_expire', 'Le délai pour signer est dépassé, scannez à nouveau le code');
    }
    log.warn({ event: 'ticket_falsifie', reason: verified.reason }, 'ticket invalide');
    throw badRequest('ticket_invalide', 'Ticket de signature invalide');
  }
  if (verified.utilisateurId !== user.id) throw forbidden("Ce ticket a été délivré à quelqu'un d'autre");

  const horodatage = new Date(verified.scannedAt);
  const result = await withTransaction(async (tx) => {
    const seance = await findSeance(tx, verified.seanceId, true);
    if (seance.statut !== 'ouverte') throw conflict('seance_cloturee', 'La feuille de cette séance est close');
    const window = { debutAt: seance.debut_at, finAt: seance.fin_at };
    const statut = attendanceStatus(window, horodatage, config.rules.lateAfterMinutes);
    const empreinte = signatureFingerprint(seance.id, user.id, horodatage, signature);

    // Usage unique : seule une ligne encore « en attente » est mise à jour (RG04, US17).
    const { rows } = await tx.query<{ id: string }>(
      `UPDATE emargement SET statut = $3, horodatage = $4, signature = $5, empreinte = $6
       WHERE seance_id = $1 AND utilisateur_id = $2 AND role = 'apprenant' AND statut = 'en_attente'
       RETURNING id`,
      [seance.id, user.id, statut, horodatage, signature, empreinte],
    );
    if (!rows[0]) {
      log.warn({ event: 'double_signature', seance: seance.id }, 'double signature refusée');
      throw conflict('deja_signe', 'Vous avez déjà signé pour cette séance');
    }
    return { id: rows[0].id, statut, empreinte, seance: toSeanceDto(seance) };
  });

  // Compté seulement après COMMIT : jamais de signature confirmée sans validation par la base.
  signaturesTotal.inc({ statut: result.statut });
  log.info({ event: 'signature', seance: result.seance.id, statut: result.statut }, 'signature enregistrée');
  return {
    ...result,
    horodatage: horodatage.toISOString(),
    empreinteCourte: shortFingerprint(result.empreinte),
  };
}

const CORRIGEABLE = ['present', 'en_retard', 'absent', 'excuse'] as const;
export type StatutCorrige = (typeof CORRIGEABLE)[number];

// US09 / RG09 : correction motivée et tracée ; l'émargement n'est jamais supprimé (RG10).
export async function corriger(
  user: AuthUser,
  emargementId: string,
  nouveauStatut: StatutCorrige,
  motif: string,
  log: Logger,
) {
  return withTransaction(async (tx) => {
    const { rows } = await tx.query<{ statut: StatutEmargement; role: string; seance_id: string }>(
      'SELECT statut, role, seance_id FROM emargement WHERE id = $1 FOR UPDATE',
      [emargementId],
    );
    const em = rows[0];
    if (!em) throw notFound('Émargement introuvable');
    const seance = await findSeance(tx, em.seance_id);
    if (!user.roles.includes('gestionnaire') && seance.formateur_id !== user.id) {
      throw forbidden('Seul le formateur de la séance ou un gestionnaire peut corriger');
    }
    if (em.role !== 'apprenant') throw conflict('transition_interdite', 'La signature du formateur ne se corrige pas');
    if (seance.statut !== 'ouverte' && seance.statut !== 'cloturee') {
      throw conflict('transition_interdite', 'Seule une séance ouverte ou clôturée se corrige');
    }
    if (em.statut === nouveauStatut) throw conflict('transition_interdite', 'Le statut est déjà celui demandé');

    await tx.query(
      `INSERT INTO correction (emargement_id, ancien_statut, nouveau_statut, motif, auteur_id)
       VALUES ($1, $2, $3, $4, $5)`,
      [emargementId, em.statut, nouveauStatut, motif, user.id],
    );
    await tx.query('UPDATE emargement SET statut = $2 WHERE id = $1', [emargementId, nouveauStatut]);
    log.info(
      { event: 'correction', emargement: emargementId, ancien: em.statut, nouveau: nouveauStatut },
      'correction enregistrée',
    );
    return { id: emargementId, ancienStatut: em.statut, nouveauStatut };
  });
}

// Dernières corrections : toutes pour le gestionnaire, celles de ses séances pour le formateur.
export async function listCorrections(user: AuthUser, limit: number, seanceId?: string) {
  const params: unknown[] = [limit];
  const where: string[] = [];
  if (!user.roles.includes('gestionnaire')) {
    params.push(user.id);
    where.push(`s.formateur_id = $${params.length}`);
  }
  if (seanceId) {
    params.push(seanceId);
    where.push(`s.id = $${params.length}`);
  }
  const { rows } = await pool.query(
    `SELECT c.id, c.ancien_statut, c.nouveau_statut, c.motif, c.cree_le,
            ap.prenom AS apprenant_prenom, ap.nom AS apprenant_nom,
            au.prenom AS auteur_prenom, au.nom AS auteur_nom,
            s.id AS seance_id, s.date, s.debut, m.code AS module_code, m.intitule AS module_intitule
     FROM correction c
     JOIN emargement e ON e.id = c.emargement_id
     JOIN utilisateur ap ON ap.id = e.utilisateur_id
     JOIN utilisateur au ON au.id = c.auteur_id
     JOIN seance s ON s.id = e.seance_id
     JOIN module m ON m.id = s.module_id
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY c.cree_le DESC
     LIMIT $1`,
    params,
  );
  return rows.map((r) => ({
    id: r.id,
    ancienStatut: r.ancien_statut,
    nouveauStatut: r.nouveau_statut,
    motif: r.motif,
    creeLe: r.cree_le.toISOString(),
    apprenant: { prenom: r.apprenant_prenom, nom: r.apprenant_nom },
    auteur: { prenom: r.auteur_prenom, nom: r.auteur_nom },
    seance: { id: r.seance_id, date: r.date, debut: r.debut.slice(0, 5), module: { code: r.module_code, intitule: r.module_intitule } },
  }));
}

// US04 : historique personnel de l'apprenant (sert aussi au droit d'accès RGPD).
export async function historique(user: AuthUser) {
  const { rows } = await pool.query(
    `SELECT e.id, e.statut, e.horodatage, e.empreinte,
            s.id AS seance_id, s.date, s.debut, s.fin, s.salle, s.statut AS seance_statut,
            m.code AS module_code, m.intitule AS module_intitule, m.couleur AS module_couleur
     FROM emargement e
     JOIN seance s ON s.id = e.seance_id
     JOIN module m ON m.id = s.module_id
     WHERE e.utilisateur_id = $1 AND e.role = 'apprenant'
     ORDER BY s.date DESC, s.debut DESC`,
    [user.id],
  );
  return rows.map((r) => ({
    id: r.id,
    statut: r.statut as StatutEmargement,
    horodatage: r.horodatage?.toISOString() ?? null,
    empreinteCourte: r.empreinte ? shortFingerprint(r.empreinte) : null,
    seance: {
      id: r.seance_id,
      date: r.date,
      debut: r.debut.slice(0, 5),
      fin: r.fin.slice(0, 5),
      salle: r.salle,
      statut: r.seance_statut,
      module: { code: r.module_code, intitule: r.module_intitule, couleur: r.module_couleur },
    },
  }));
}

// Pour la confirmation affichée à l'apprenant (écran « Signature enregistrée »).
export async function monEmargement(user: AuthUser, seanceId: string) {
  const seance = await findSeance(pool, seanceId);
  await assertCanView(user, seance);
  const { rows } = await pool.query<{ id: string; statut: StatutEmargement; horodatage: Date | null; empreinte: string | null; signature: Buffer | null }>(
    `SELECT id, statut, horodatage, empreinte, signature FROM emargement
     WHERE seance_id = $1 AND utilisateur_id = $2 AND role = 'apprenant'`,
    [seanceId, user.id],
  );
  const e = rows[0];
  return {
    seance: toSeanceDto(seance),
    emargement: e
      ? {
          id: e.id,
          statut: e.statut,
          horodatage: e.horodatage?.toISOString() ?? null,
          empreinte: e.empreinte,
          empreinteCourte: e.empreinte ? shortFingerprint(e.empreinte) : null,
          signature: toDataUrl(e.signature),
        }
      : null,
  };
}
