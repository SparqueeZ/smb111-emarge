import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../middlewares/auth.ts';
import { assiduiteCsv } from '../services/exports.service.ts';
import { isoDate, uuid } from '../utils/validation.ts';

export const exportsRouter = Router();

// GET /api/exports/assiduite.csv (US14, facultatif)
exportsRouter.get('/exports/assiduite.csv', requireRole('gestionnaire'), async (req, res) => {
  const filters = z
    .object({ du: isoDate, au: isoDate, formationId: uuid.optional(), groupeId: uuid.optional() })
    .parse(req.query);
  const csv = await assiduiteCsv(filters);
  req.log.info({ event: 'export', type: 'csv', ...filters }, 'assiduité exportée');
  res
    .set('Content-Type', 'text/csv; charset=utf-8')
    .set('Content-Disposition', `attachment; filename="assiduite_${filters.du}_${filters.au}.csv"`)
    .set('Cache-Control', 'no-store')
    .send(csv);
});
