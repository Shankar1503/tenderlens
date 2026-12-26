import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/core/config.js';

const app = createApp('http://localhost:5173');

describe('API without a database', () => {
  it('reports degraded health', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'degraded', database: 'disconnected' });
  });

  it('returns a JSON 404 for an unknown route', async () => {
    const res = await request(app).get('/api/v1/nope');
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
