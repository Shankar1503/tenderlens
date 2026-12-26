import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { healthRouter } from './api/health.js';
import { errorHandler, notFound } from './core/errors.js';

/** Builds the app without opening a port, so tests can use it directly. */
export function createApp(corsOrigin: string): Express {
  const app = express();
  app.use(helmet());
  app.use(cors({ origin: corsOrigin }));
  app.use(express.json({ limit: '100kb' }));
  app.use('/api/v1', healthRouter);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
