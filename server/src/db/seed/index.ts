// Seed et remise à zéro des données de démonstration (US20).
// Les dates sont calculées par rapport au jour courant : la démo est toujours « à jour ».
// CLI : npm run db:seed (efface toutes les données !).
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { config } from '../../config.ts';
import { logger } from '../../logger.ts';
import { signatureFingerprint } from '../../services/fingerprint.ts';
import { clearIdentityCache } from '../../services/identity.ts';
import { todayIso } from '../../utils/format.ts';
import { migrate } from '../migrate.ts';
import { pool, sqlLocalInstant, withTransaction } from '../pool.ts';
import { FORMATEURS, FORMATION, GESTIONNAIRES, GROUPE_A, GROUPE_B, MODULES, SORTI_A, type SeedUser } from './data.ts';
import { fakeSignaturePng, mulberry32 } from './signature.ts';

const MATIN = { debut: 9 * 60, fin: 12 * 60 + 30 };
const APREM = { debut: 14 * 60, fin: 17 * 60 + 30 };

const toTime = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
const weekday = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();

function localMinutes(now: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: config.timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get('hour') * 60 + get('minute');
}

interface PlannedSeance {
  date: string;
  debut: number;
  fin: number;
  groupe: 'A' | 'B';
  formateur: string;
  module: string;
  salle: string;
}

async function insertUsers(tx: pg.PoolClient, users: SeedUser[], profil: string): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const u of users) {
    const { rows } = await tx.query<{ id: string }>(
      `INSERT INTO utilisateur (sub_keycloak, identifiant, prenom, nom, email, profil)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [u.jamaisConnecte ? null : randomUUID(), u.identifiant, u.prenom, u.nom, `${u.identifiant}@smb111.internal`, profil],
    );
    ids.set(u.identifiant, rows[0]!.id);
  }
  return ids;
}

export async function seedDemo(now = new Date()): Promise<{ seances: number }> {
  const random = mulberry32(111);
  const today = todayIso(now);
  const nowMin = localMinutes(now);
  const monday = addDays(today, -((weekday(today) + 6) % 7));

  const count = await withTransaction(async (tx) => {
    // TRUNCATE ne déclenche pas les protections de suppression ligne par ligne (RG10).
    await tx.query('TRUNCATE correction, emargement, seance, inscription, groupe, module, formation, utilisateur CASCADE');

    // Personnes
    const gestionnaires = await insertUsers(tx, GESTIONNAIRES, 'gestionnaire');
    const formateurs = await insertUsers(tx, FORMATEURS, 'formateur');
    const apprenantsA = await insertUsers(tx, [...GROUPE_A, SORTI_A], 'apprenant');
    const apprenantsB = await insertUsers(tx, GROUPE_B, 'apprenant');

    // Offre de formation
    const formation = await tx.query<{ id: string }>('INSERT INTO formation (code, intitule) VALUES ($1, $2) RETURNING id', [
      FORMATION.code,
      FORMATION.intitule,
    ]);
    const formationId = formation.rows[0]!.id;
    const modules = new Map<string, string>();
    for (const m of MODULES) {
      const { rows } = await tx.query<{ id: string }>(
        'INSERT INTO module (formation_id, code, intitule, couleur) VALUES ($1, $2, $3, $4) RETURNING id',
        [formationId, m.code, m.intitule, m.couleur],
      );
      modules.set(m.code, rows[0]!.id);
    }
    const groupes = new Map<string, string>();
    for (const libelle of ['A', 'B']) {
      const { rows } = await tx.query<{ id: string }>(
        'INSERT INTO groupe (formation_id, libelle, annee) VALUES ($1, $2, $3) RETURNING id',
        [formationId, libelle, Number(today.slice(0, 4))],
      );
      groupes.set(libelle, rows[0]!.id);
    }

    // Inscriptions : rentrée cinq semaines avant ce lundi ; Théo sorti le vendredi précédent.
    const rentree = addDays(monday, -35);
    const sortieTheo = addDays(monday, -3);
    for (const [groupe, ids] of [['A', apprenantsA], ['B', apprenantsB]] as const) {
      for (const [identifiant, id] of ids) {
        await tx.query('INSERT INTO inscription (groupe_id, apprenant_id, date_entree, date_sortie) VALUES ($1, $2, $3, $4)', [
          groupes.get(groupe),
          id,
          rentree,
          identifiant === SORTI_A.identifiant ? sortieTheo : null,
        ]);
      }
    }

    // Planning : du lundi précédent au vendredi suivant, groupes A et B, matin et après-midi.
    // Aujourd'hui, le groupe A a SUP puis SAV avec Chloé (maquettes).
    const codes = MODULES.map((m) => m.code);
    const days: string[] = [];
    for (let d = addDays(monday, -7); d <= addDays(monday, 11); d = addDays(d, 1)) {
      if ((weekday(d) >= 1 && weekday(d) <= 5) || d === today) days.push(d);
    }
    const todayIndex = days.indexOf(today);
    const planned: PlannedSeance[] = [];
    days.forEach((date, i) => {
      const offset = i - todayIndex;
      const mod = (n: number) => codes[((n % 7) + 7) % 7]!;
      const formateurA = offset % 2 === 0 ? 'chloe' : 'karim';
      const formateurB = formateurA === 'chloe' ? 'karim' : 'chloe';
      for (const [slot, creneau] of [[0, MATIN], [1, APREM]] as const) {
        planned.push({ date, ...creneau, groupe: 'A', formateur: formateurA, module: mod(offset * 2 + 4 + slot), salle: 'B204' });
        planned.push({ date, ...creneau, groupe: 'B', formateur: formateurB, module: mod(offset * 2 + 1 + slot), salle: 'B210' });
      }
    });

    // Séance de démonstration si aucune séance de Chloé n'est ouvrable maintenant.
    const ouvrableMaintenant = planned.some(
      (s) => s.date === today && s.formateur === 'chloe' && nowMin >= s.debut - config.rules.openBeforeMinutes && nowMin < s.fin,
    );
    if (!ouvrableMaintenant) {
      const debut = Math.max(0, Math.floor(nowMin / 5) * 5 - 5);
      const suivante = planned
        .filter((s) => s.date === today && (s.groupe === 'A' || s.formateur === 'chloe') && s.debut > debut)
        .reduce((min, s) => Math.min(min, s.debut), 23 * 60 + 59);
      const fin = Math.min(debut + 90, suivante);
      if (fin - debut >= 20) {
        planned.push({ date: today, debut, fin, groupe: 'A', formateur: 'chloe', module: 'PRA', salle: 'B204' });
      }
    }

    // La dernière séance passée de Chloé reste ouverte : « Feuille non clôturée » dans « À faire ».
    const passee = (s: PlannedSeance) => s.date < today || (s.date === today && s.fin <= nowMin);
    const nonCloturee = planned
      .filter((s) => passee(s) && s.formateur === 'chloe' && s.date < today)
      .sort((a, b) => (a.date + toTime(a.debut) < b.date + toTime(b.debut) ? 1 : -1))[0];

    const absentsA: { emargementId: string; date: string }[] = [];
    for (const s of planned) {
      const { rows } = await tx.query<{ id: string; debut_at: Date; fin_at: Date }>(
        `INSERT INTO seance (groupe_id, formateur_id, module_id, salle, date, debut, fin)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, ${sqlLocalInstant('date', 'debut')} AS debut_at, ${sqlLocalInstant('date', 'fin')} AS fin_at`,
        [groupes.get(s.groupe), formateurs.get(s.formateur), modules.get(s.module), s.salle, s.date, toTime(s.debut), toTime(s.fin)],
      );
      const seance = rows[0]!;
      if (!passee(s)) continue;

      const cloturee = s !== nonCloturee;
      const ouverteLe = new Date(seance.debut_at.getTime() - 14 * 60_000);
      const inscrits = s.groupe === 'A' ? apprenantsA : apprenantsB;
      for (const [identifiant, userId] of inscrits) {
        if (identifiant === SORTI_A.identifiant && s.date >= sortieTheo) continue;
        const r = random();
        const statut = r < 0.84 ? 'present' : r < 0.92 ? 'en_retard' : cloturee ? 'absent' : 'en_attente';
        let horodatage: Date | null = null;
        let png: Buffer | null = null;
        if (statut === 'present' || statut === 'en_retard') {
          const ecart = statut === 'present' ? -12 + random() * 24 : 16 + random() * 14;
          horodatage = new Date(seance.debut_at.getTime() + Math.round(ecart * 60) * 1000);
          png = fakeSignaturePng(random);
        }
        const res = await tx.query<{ id: string }>(
          `INSERT INTO emargement (seance_id, utilisateur_id, role, statut, horodatage, signature, empreinte)
           VALUES ($1, $2, 'apprenant', $3, $4, $5, $6) RETURNING id`,
          [seance.id, userId, statut, horodatage, png, png && horodatage ? signatureFingerprint(seance.id, userId, horodatage, png) : null],
        );
        if (statut === 'absent' && s.groupe === 'A') absentsA.push({ emargementId: res.rows[0]!.id, date: s.date });
      }

      if (cloturee) {
        const closeLe = new Date(seance.fin_at.getTime() + 2 * 60_000);
        const formateurId = formateurs.get(s.formateur)!;
        const png = fakeSignaturePng(random);
        await tx.query(
          `INSERT INTO emargement (seance_id, utilisateur_id, role, statut, horodatage, signature, empreinte)
           VALUES ($1, $2, 'formateur', 'present', $3, $4, $5)`,
          [seance.id, formateurId, closeLe, png, signatureFingerprint(seance.id, formateurId, closeLe, png)],
        );
        await tx.query(`UPDATE seance SET statut = 'cloturee', ouverte_le = $2, close_le = $3 WHERE id = $1`, [seance.id, ouverteLe, closeLe]);
      } else {
        await tx.query(`UPDATE seance SET statut = 'ouverte', ouverte_le = $2 WHERE id = $1`, [seance.id, ouverteLe]);
      }
    }

    // Deux corrections tracées, comme sur la maquette « Séances et feuilles ».
    const [premier, second] = absentsA.sort((a, b) => (a.date < b.date ? 1 : -1));
    const corrections = [
      premier && { e: premier, statut: 'excuse', motif: `Arrêt maladie transmis le ${premier.date.split('-').reverse().slice(0, 2).join('/')}.`, auteur: gestionnaires.get('damien') },
      second && { e: second, statut: 'present', motif: 'Feuille papier, réseau coupé en B204 en début de séance.', auteur: formateurs.get('chloe') },
    ];
    for (const c of corrections) {
      if (!c) continue;
      await tx.query(
        `INSERT INTO correction (emargement_id, ancien_statut, nouveau_statut, motif, auteur_id) VALUES ($1, 'absent', $2, $3, $4)`,
        [c.e.emargementId, c.statut, c.motif, c.auteur],
      );
      await tx.query('UPDATE emargement SET statut = $2 WHERE id = $1', [c.e.emargementId, c.statut]);
    }

    return planned.length;
  });

  clearIdentityCache();
  return { seances: count };
}

if (import.meta.main) {
  migrate()
    .then(() => seedDemo())
    .then((r) => logger.info(r, 'données de démonstration chargées'))
    .catch((err) => {
      logger.fatal({ err }, 'seed en échec');
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
