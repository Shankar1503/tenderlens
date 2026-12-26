import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/core/config.js';

const app = createApp({ corsOrigin: 'http://localhost:5173' });

describe('API without a database', () => {
  it('reports degraded health', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'degraded', database: 'disconnected' });
  });

  it('says so when a route needs the database', async () => {
    const res = await request(app).get('/api/v1/tenders?source=assam');
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('database_unavailable');
  });

  it('serves its documentation', async () => {
    const res = await request(app).get('/api/v1/openapi.json');
    expect(res.body.openapi).toBe('3.1.0');
    expect((await request(app).get('/api/v1/docs/')).text).toContain('swagger-ui');
  });

  it('returns a JSON 404 for an unknown route', async () => {
    const res = await request(app).get('/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
  });
});

describe('loadConfig', () => {
  it('applies defaults', () => {
    expect(loadConfig({ MONGODB_URI: 'mongodb://localhost/x' }).PORT).toBe(4000);
  });

  it('requires a database name in the MongoDB address', () => {
    expect(() => loadConfig({ MONGODB_URI: 'mongodb://localhost:27017/?a=b' })).toThrow(
      /MONGODB_URI/,
    );
  });

  it('names a bad variable without leaking its value', () => {
    const load = () => loadConfig({ MONGODB_URI: 'secret-value' });
    expect(load).toThrow(/MONGODB_URI/);
    expect(load).not.toThrow(/secret-value/);
  });
});
