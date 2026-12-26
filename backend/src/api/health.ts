import { Router } from 'express';
import { isDbConnected } from '../db/connection.js';

export const healthRouter = Router();

/** 200 when the API can serve data, 503 when the database is unreachable. */
healthRouter.get('/health', (_req, res) => {
  const connected = isDbConnected();
  res.status(connected ? 200 : 503).json({
    status: connected ? 'ok' : 'degraded',
    database: connected ? 'connected' : 'disconnected',
  });
});
