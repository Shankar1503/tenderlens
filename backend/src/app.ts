import cors from 'cors';
import express, { type Express, type RequestHandler } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { authRouter } from './api/auth.js';
import { healthRouter } from './api/health.js';
import { summariesRouter } from './api/summaries.js';
import { tendersRouter } from './api/tenders.js';
import { ApiError, errorHandler, notFound } from './core/errors.js';
import { isDbConnected } from './db/connection.js';
import { openApiDocument } from './schemas/openapi.js';

const requireDb: RequestHandler = (_req, _res, next) => {
  if (!isDbConnected()) {
    throw new ApiError(503, 'database_unavailable', 'The database is not available right now');
  }
  next();
};

/** Builds the app without opening a port, so tests can use it directly. */
export function createApp(options: { corsOrigin: string; secureCookies?: boolean }): Express {
  const app = express();
  const document = openApiDocument();
  app.use(helmet());
  app.use(cors({ origin: options.corsOrigin, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use('/api/v1', healthRouter);
  app.get('/api/v1/openapi.json', (_req, res) => void res.json(document));
  app.use('/api/v1/docs', swaggerUi.serve, swaggerUi.setup(document));
  app.use('/api/v1', requireDb);
  app.use('/api/v1', authRouter(options.secureCookies ?? false));
  app.use('/api/v1', summariesRouter(), tendersRouter());
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
