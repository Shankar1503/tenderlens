import compression from 'compression';
import express, { type Express, type RequestHandler } from 'express';
import helmet from 'helmet';
import { join } from 'node:path';
import swaggerUi from 'swagger-ui-express';
import { authRouter, limitRequests } from './api/auth.js';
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

interface Options {
  /** True when visitors use HTTPS. */
  secureCookies?: boolean;
  trustProxy?: number;
  webDir?: string | undefined;
}

/** The built website. Every address without a file opens index.html, and React picks the page. */
function serveWebsite(app: Express, folder: string): void {
  app.use('/assets', express.static(join(folder, 'assets'), { immutable: true, maxAge: '1y' }));
  app.use('/assets', notFound);
  app.use(express.static(folder));
  app.get('/{*path}', (_req, res) => {
    res.set('Cache-Control', 'no-cache').sendFile('index.html', { root: folder });
  });
}

/** Builds the app without opening a port, so tests can use it directly. */
export function createApp(options: Options = {}): Express {
  const app = express();
  const document = openApiDocument();
  const secure = options.secureCookies ?? false;
  app.set('trust proxy', options.trustProxy ?? 0);
  // Browsers must not switch to HTTPS while the site runs without it on a local machine.
  app.use(
    helmet({
      strictTransportSecurity: secure,
      contentSecurityPolicy: { directives: { upgradeInsecureRequests: secure ? [] : null } },
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: '100kb' }));
  app.use('/api/v1', healthRouter);
  app.get('/api/v1/openapi.json', (_req, res) => void res.json(document));
  app.use('/api/v1/docs', swaggerUi.serve, swaggerUi.setup(document));
  app.use('/api/v1', limitRequests(300, 1), requireDb);
  app.use('/api/v1', authRouter(secure));
  app.use('/api/v1', summariesRouter(), tendersRouter());
  app.use('/api', notFound);
  if (options.webDir) serveWebsite(app, options.webDir);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
