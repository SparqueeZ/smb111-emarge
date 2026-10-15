import { Router } from 'express';
import { z } from 'zod';
import { forbidden } from '../errors.ts';
import { currentUser, requireRole } from '../middlewares/auth.ts';
import {
  createFormation,
  createGroupe,
  createModule,
  deleteGroupe,
  faireSortir,
  formateurIntervientDans,
  getGroupe,
  inscrire,
  listFormations,
  listGroupes,
  listUtilisateurs,
  updateFormation,
  updateGroupe,
  updateModule,
} from '../services/referentiel.service.ts';
import { todayIso } from '../utils/format.ts';
import { idParam, isoDate, uuid } from '../utils/validation.ts';

export const referentielRouter = Router();

const gestionnaire = requireRole('gestionnaire');

const formationBody = z.object({
  code: z.string().trim().min(2).max(20),
  intitule: z.string().trim().min(2).max(120),
});
const moduleBody = z.object({
  code: z.string().trim().min(2).max(4),
  intitule: z.string().trim().min(2).max(120),
  couleur: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});
const groupeBody = z.object({
  formationId: uuid,
  libelle: z.string().trim().min(1).max(60),
  annee: z.coerce.number().int().min(2000).max(2100),
});
const inscriptionBody = z.object({
  identifiant: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{2,40}$/, 'Identifiant Keycloak attendu'),
  prenom: z.string().trim().min(1).max(60),
  nom: z.string().trim().min(1).max(60),
  email: z.email().optional(),
  dateEntree: isoDate,
});

// Formations et modules (US10)
referentielRouter.get('/formations', requireRole('gestionnaire', 'formateur'), async (_req, res) => {
  res.json(await listFormations());
});
referentielRouter.post('/formations', gestionnaire, async (req, res) => {
  res.status(201).json(await createFormation(formationBody.parse(req.body)));
});
referentielRouter.put('/formations/:id', gestionnaire, async (req, res) => {
  const { id } = idParam.parse(req.params);
  res.json(await updateFormation(id, formationBody.parse(req.body)));
});
referentielRouter.post('/formations/:id/modules', gestionnaire, async (req, res) => {
  const { id } = idParam.parse(req.params);
  res.status(201).json(await createModule(id, moduleBody.parse(req.body)));
});
referentielRouter.put('/modules/:id', gestionnaire, async (req, res) => {
  const { id } = idParam.parse(req.params);
  res.json(await updateModule(id, moduleBody.parse(req.body)));
});

// Groupes : tous pour le gestionnaire, ceux où il intervient pour le formateur.
referentielRouter.get('/groupes', requireRole('gestionnaire', 'formateur'), async (req, res) => {
  const user = currentUser(req);
  const { formationId } = z.object({ formationId: uuid.optional() }).parse(req.query);
  const formateurId = user.roles.includes('gestionnaire') ? undefined : user.id;
  res.json(await listGroupes({ formationId, formateurId }));
});
referentielRouter.get('/groupes/:id', requireRole('gestionnaire', 'formateur'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const user = currentUser(req);
  if (!user.roles.includes('gestionnaire') && !(await formateurIntervientDans(user.id, id))) {
    throw forbidden("Vous n'intervenez pas dans ce groupe");
  }
  res.json(await getGroupe(id));
});
referentielRouter.post('/groupes', gestionnaire, async (req, res) => {
  res.status(201).json(await createGroupe(groupeBody.parse(req.body)));
});
referentielRouter.put('/groupes/:id', gestionnaire, async (req, res) => {
  const { id } = idParam.parse(req.params);
  res.json(await updateGroupe(id, groupeBody.parse(req.body)));
});
referentielRouter.delete('/groupes/:id', gestionnaire, async (req, res) => {
  const { id } = idParam.parse(req.params);
  await deleteGroupe(id);
  res.status(204).end();
});

// Inscriptions (US11)
referentielRouter.post('/groupes/:id/inscriptions', gestionnaire, async (req, res) => {
  const { id } = idParam.parse(req.params);
  await inscrire(id, inscriptionBody.parse(req.body));
  res.status(201).json(await getGroupe(id));
});
referentielRouter.delete('/groupes/:id/inscriptions/:apprenantId', gestionnaire, async (req, res) => {
  const { id, apprenantId } = z.object({ id: uuid, apprenantId: uuid }).parse(req.params);
  const { dateSortie } = z.object({ dateSortie: isoDate.optional() }).parse(req.query);
  await faireSortir(id, apprenantId, dateSortie ?? todayIso());
  res.json(await getGroupe(id));
});

referentielRouter.get('/utilisateurs', gestionnaire, async (req, res) => {
  const { profil } = z.object({ profil: z.enum(['apprenant', 'formateur', 'gestionnaire']).optional() }).parse(req.query);
  res.json(await listUtilisateurs(profil));
});
