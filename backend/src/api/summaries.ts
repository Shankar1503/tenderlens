import { Router } from 'express';
import { parse } from '../core/validate.js';
import {
  buyerListQuery,
  buyerQuery,
  predictBody,
  sourceQuery,
  supplierQuery,
} from '../schemas/inputs.js';
import { predictSingleBid } from '../services/predictor.js';
import {
  getBuyer,
  getFilters,
  getOverview,
  listBuyers,
  listSupplierShares,
} from '../services/summaries.js';
import { limitRequests } from './auth.js';

export function summariesRouter(): Router {
  const router = Router();

  router.get('/overview', async (req, res) => {
    res.json(await getOverview(parse(sourceQuery, req.query).source));
  });
  router.get('/filters', async (req, res) => {
    res.json(await getFilters(parse(sourceQuery, req.query).source));
  });
  router.get('/buyers', async (req, res) => {
    res.json(await listBuyers(parse(buyerListQuery, req.query)));
  });
  // The name is a query value because it may contain a slash.
  router.get('/buyers/profile', async (req, res) => {
    const { source, buyer } = parse(buyerQuery, req.query);
    res.json(await getBuyer(source, buyer));
  });
  router.get('/suppliers', async (req, res) => {
    res.json(await listSupplierShares(parse(supplierQuery, req.query)));
  });
  router.post('/predict', limitRequests(60, 1), async (req, res) => {
    res.json(await predictSingleBid(parse(predictBody, req.body)));
  });
  return router;
}
