import request from 'supertest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/core/config.js';

const app = createApp();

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

describe('bad requests', () => {
  it('blames the sender, not the server', async () => {
    const send = (body: string) =>
      request(app).post('/api/v1/predict').set('content-type', 'application/json').send(body);
    expect((await send('{bad')).status).toBe(400);
    expect((await send(JSON.stringify('a'.repeat(200_000)))).status).toBe(413);
  });

  it('limits each visitor separately behind a proxy', async () => {
    const proxied = createApp({ trustProxy: 1 });
    const from = (ip: string) =>
      request(proxied).get('/api/v1/tenders').set('x-forwarded-for', `9.9.9.9, ${ip}`);
    await from('1.1.1.1');
    expect((await from('1.1.1.1')).headers['ratelimit-remaining']).toBe('298');
    expect((await from('2.2.2.2')).headers['ratelimit-remaining']).toBe('299');
  });
});

describe('website', () => {
  const folder = mkdtempSync(join(tmpdir(), 'tenderlens-'));
  mkdirSync(join(folder, 'assets'));
  writeFileSync(join(folder, 'index.html'), '<title>TenderLens</title>');
  writeFileSync(join(folder, 'assets/app.js'), '1');
  const site = createApp({ webDir: folder, secureCookies: true });
  afterAll(() => rmSync(folder, { recursive: true }));

  it('opens the same page for every address, but not for files or the API', async () => {
    for (const path of ['/', '/tenders/assam/2019_PWD_1_1']) {
      const res = await request(site).get(path);
      expect(res.text).toContain('TenderLens');
      expect(res.headers['strict-transport-security']).toBeDefined();
    }
    expect((await request(site).get('/assets/app.js')).headers['cache-control']).toContain(
      'immutable',
    );
    expect((await request(site).get('/assets/old.js')).status).toBe(404);
    expect((await request(site).get('/api/v1/nope')).headers['content-type']).toContain('json');
    expect((await request(site).get('/..%2f..%2fpackage.json')).text).not.toContain('dependencies');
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
