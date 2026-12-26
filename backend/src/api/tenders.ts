import { pipeline } from 'node:stream/promises';
import { Router } from 'express';
import { parse } from '../core/validate.js';
import {
  exportQuery,
  reviewBody,
  reviewParams,
  tenderParams,
  tenderQuery,
} from '../schemas/inputs.js';
import { deleteReview, saveReview } from '../services/reviews.js';
import { exportTenders, getTender, listTenders } from '../services/tenders.js';
import { limitRequests, requireAnalyst } from './auth.js';

export function tendersRouter(): Router {
  const router = Router();

  router.get('/tenders', async (req, res) => {
    res.json(await listTenders(parse(tenderQuery, req.query)));
  });

  router.get('/tenders/export.csv', limitRequests(10, 1), async (req, res) => {
    const query = parse(exportQuery, req.query);
    res.type('text/csv').attachment(`tenderlens-${query.source}.csv`);
    await pipeline(exportTenders(query), res);
  });

  router.get('/tenders/:source/:id', async (req, res) => {
    const { source, id } = parse(tenderParams, req.params);
    res.json(await getTender(source, id));
  });

  router.put('/tenders/:source/:id/reviews/:ruleId', requireAnalyst, async (req, res) => {
    const target = parse(reviewParams, req.params);
    res.json(await saveReview(target, parse(reviewBody, req.body), res.locals.username));
  });

  router.delete('/tenders/:source/:id/reviews/:ruleId', requireAnalyst, async (req, res) => {
    await deleteReview(parse(reviewParams, req.params));
    res.status(204).end();
  });
  return router;
}
