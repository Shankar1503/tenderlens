import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDb, disconnectDb } from '../src/db/connection.js';

const uri = process.env.MONGODB_TEST_URI;

// CI always sets MONGODB_TEST_URI. Locally these are skipped unless you set it.
describe.skipIf(!uri)('API with MongoDB', () => {
  beforeAll(() => connectDb(uri!));
  afterAll(() => disconnectDb());

  it('reports healthy', async () => {
    const res = await request(createApp({ corsOrigin: 'http://localhost:5173' })).get(
      '/api/v1/health',
    );
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', database: 'connected' });
  });
});
