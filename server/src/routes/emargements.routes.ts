import { Router } from 'express';
import { z } from 'zod';
import { currentUser, requireRole } from '../middlewares/auth.ts';
import { corriger, listCorrections, scanner, signer } from '../services/emargements.service.ts';
import { idParam, signaturePng, uuid } from '../utils/validation.ts';

export const emargementsRouter = Router();

// POST /api/scans : vérification du QR au scan, délivre un ticket de signature (brief 12.1).
emargementsRouter.post('/scans', requireRole('apprenant'), async (req, res) => {
  const { token } = z.object({ token: z.string().min(1).max(200) }).parse(req.body);
  res.json(await scanner(currentUser(req), token, req.log));
});

// POST /api/emargements : signature avec le ticket (US03).
emargementsRouter.post('/emargements', requireRole('apprenant'), async (req, res) => {
  const body = z.object({ ticket: z.string().min(1).max(300), signature: signaturePng }).parse(req.body);
  res.status(201).json(await signer(currentUser(req), body.ticket, body.signature, req.log));
});

// POST /api/emargements/:id/corrections : correction motivée (US09).
emargementsRouter.post('/emargements/:id/corrections', requireRole('formateur', 'gestionnaire'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const body = z
    .object({
      nouveauStatut: z.enum(['present', 'en_retard', 'absent', 'excuse']),
      motif: z.string().trim().min(3, 'Le motif est obligatoire').max(500),
    })
    .parse(req.body);
  res.status(201).json(await corriger(currentUser(req), id, body.nouveauStatut, body.motif, req.log));
});

emargementsRouter.get('/corrections', requireRole('formateur', 'gestionnaire'), async (req, res) => {
  const q = z
    .object({ limit: z.coerce.number().int().min(1).max(200).default(50), seanceId: uuid.optional() })
    .parse(req.query);
  res.json(await listCorrections(currentUser(req), q.limit, q.seanceId));
});
