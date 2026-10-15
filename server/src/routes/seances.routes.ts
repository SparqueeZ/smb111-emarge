import { Router } from 'express';
import { z } from 'zod';
import { currentUser, requireRole } from '../middlewares/auth.ts';
import { listEmargements, monEmargement } from '../services/emargements.service.ts';
import { feuillePdf } from '../services/exports.service.ts';
import {
  annulerSeance,
  cloturerSeance,
  createSeance,
  currentQr,
  getSeance,
  listSalles,
  listSeances,
  ouvrirSeance,
  updateSeance,
} from '../services/seances.service.ts';
import { todayIso } from '../utils/format.ts';
import { hhmm, idParam, isoDate, signaturePng, uuid } from '../utils/validation.ts';

export const seancesRouter = Router();

const listQuery = z.object({
  date: isoDate.optional(),
  du: isoDate.optional(),
  au: isoDate.optional(),
  groupeId: uuid.optional(),
  formationId: uuid.optional(),
  formateurId: uuid.optional(),
  salle: z.string().min(1).optional(),
});

const seanceBody = z.object({
  moduleId: uuid,
  groupeId: uuid,
  formateurId: uuid,
  salle: z.string().trim().min(1).max(20),
  date: isoDate,
  debut: hhmm,
  fin: hhmm,
});

// GET /api/seances?date=… ou ?du=…&au=… : filtrées selon le rôle (RG12). Par défaut, aujourd'hui.
seancesRouter.get('/seances', async (req, res) => {
  const q = listQuery.parse(req.query);
  const du = q.du ?? q.date ?? todayIso();
  const au = q.au ?? q.date ?? du;
  res.json(await listSeances(currentUser(req), { ...q, du, au }));
});

seancesRouter.get('/seances/:id', async (req, res) => {
  const { id } = idParam.parse(req.params);
  res.json(await getSeance(currentUser(req), id));
});

// Planification (US12)
seancesRouter.post('/seances', requireRole('gestionnaire'), async (req, res) => {
  res.status(201).json(await createSeance(seanceBody.parse(req.body)));
});

seancesRouter.put('/seances/:id', requireRole('gestionnaire'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  res.json(await updateSeance(id, seanceBody.parse(req.body)));
});

seancesRouter.post('/seances/:id/annulation', requireRole('gestionnaire'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  res.json(await annulerSeance(id));
});

// Pilotage de l'émargement par le formateur (US06, US07, US08)
seancesRouter.post('/seances/:id/ouverture', requireRole('formateur'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  res.json(await ouvrirSeance(currentUser(req), id));
});

seancesRouter.get('/seances/:id/qr', requireRole('formateur'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  res.set('Cache-Control', 'no-store');
  res.json(await currentQr(currentUser(req), id));
});

seancesRouter.get('/seances/:id/emargements', requireRole('formateur', 'gestionnaire'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const withSignatures = req.query.signatures === '1';
  res.set('Cache-Control', 'no-store');
  res.json(await listEmargements(currentUser(req), id, withSignatures));
});

seancesRouter.post('/seances/:id/cloture', requireRole('formateur'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const { signature } = z.object({ signature: signaturePng }).parse(req.body);
  const result = await cloturerSeance(currentUser(req), id, signature);
  req.log.info({ event: 'cloture', seance: id, absents: result.absents }, 'séance clôturée');
  res.json(result);
});

// Confirmation côté apprenant
seancesRouter.get('/seances/:id/mon-emargement', requireRole('apprenant'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  res.json(await monEmargement(currentUser(req), id));
});

// US13 : feuille PDF, après clôture uniquement ; chaque export est journalisé (UC-07).
seancesRouter.get('/seances/:id/feuille.pdf', requireRole('gestionnaire', 'formateur'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const user = currentUser(req);
  const { pdf, filename } = await feuillePdf(user, id, `${user.prenom} ${user.nom}`);
  req.log.info({ event: 'export', type: 'pdf', seance: id }, 'feuille exportée');
  res
    .set('Content-Type', 'application/pdf')
    .set('Content-Disposition', `attachment; filename="${filename}"`)
    .set('Cache-Control', 'no-store')
    .send(pdf);
});

seancesRouter.get('/salles', requireRole('gestionnaire'), async (_req, res) => {
  res.json(await listSalles());
});
