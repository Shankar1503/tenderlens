import mongoose from 'mongoose';
import { readFileSync } from 'node:fs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDb, disconnectDb } from '../src/db/connection.js';
import { migrate } from '../src/db/migrate.js';
import { Session } from '../src/db/models.js';
import { createAnalyst } from '../src/services/auth.js';

const base = process.env.MONGODB_TEST_URI;
const app = createApp({ corsOrigin: 'http://localhost:5173' });
const api = (path: string) => `/api/v1${path}`;
const PASSWORD = 'a-test-only-password';

function tender(id: string, changes: object = {}) {
  const date = new Date('2019-06-01T10:00:00Z');
  return {
    _id: id,
    source: 'assam',
    title: 'Repair of road',
    buyer: 'Public Works',
    buyer_chain: 'Public Works',
    tender_type: 'Open Tender',
    category: 'Works',
    product_category: 'Civil Works',
    published_at: date,
    bid_deadline: date,
    bid_opening_at: date,
    fiscal_year: new mongoose.mongo.Int32(2019),
    bid_count: new mongoose.mongo.Int32(3),
    bid_count_source: 'publisher_count',
    estimated_value: 1000,
    value_currency: 'INR',
    quality_issues: [],
    score: 0,
    score_parts: { rules: 0, anomaly: 0 },
    evidence: 1,
    anomaly_percentile: 0.5,
    flags: [],
    checks: [],
    similar: [],
    single_bid_probability: null,
    main_effects: null,
    run_id: 'run',
    ...changes,
  };
}

const one = new mongoose.mongo.Int32(1);

describe.skipIf(!base)('API with data', () => {
  beforeAll(async () => {
    // Its own database, because test files run at the same time.
    const uri = new URL(base!);
    uri.pathname = '/tenderlens_api_test';
    await connectDb(uri.href);
    const db = mongoose.connection.db!;
    await db.dropDatabase();
    await migrate(db);
    await db.collection<{ _id: string }>('tenders_assam').insertMany([
      tender('2019_PWD_1_1', {
        title: 'Bridge (new) over river',
        bid_count: one,
        score: 50,
        flags: ['R1'],
        checks: [{ rule_id: 'R1', result: 'flagged', explanation: 'One bid.', severity: 3 }],
        similar: [
          { tender_id: '2019_PWD_2_1', similarity: 0.8 },
          { tender_id: '2019_GONE_1_1', similarity: 0.7 },
        ],
      }),
      tender('2019_PWD_2_1', { title: '=Bridge repair', score: 10 }),
      tender('2022_PWD_3_1', { fiscal_year: new mongoose.mongo.Int32(2022), bid_count: one }),
      tender('2019_EDU_4_1', { buyer: 'Schools / Colleges', bid_count: null, category: 'Goods' }),
    ]);
    await db
      .collection<{ _id: string }>('tenders_hp_health')
      .insertOne(tender('2016_HP_1_1', { source: 'hp_health', value_currency: null }));
    await db.collection<{ _id: string }>('buyer_rates').insertOne({
      _id: 'Public Works',
      ...{ tenders: 2, single: 1, raw_rate: 0.5, adjusted_rate: 0.3, low: 0.1, high: 0.6 },
    });
    await db.collection<{ _id: string }>('awards_hp_health').insertMany(
      ['a', 'a', 'b'].map((supplier, i) => ({
        _id: `award${i}`,
        source: 'hp_health',
        tender_id: '2016_HP_1_1',
        buyer: 'Health',
        buyer_chain: 'Health||Office 1',
        supplier_name: supplier,
        supplier_key: supplier,
        value: 5,
        run_id: 'run',
      })),
    );
    const { model } = JSON.parse(
      readFileSync(new URL('./fixtures/model.json', import.meta.url), 'utf8'),
    );
    await db.collection<{ _id: string }>('models').insertOne({
      _id: 'single_bid',
      ...model,
      compared_with: {
        fiscal_year: 2020,
        tenders: 10,
        single_bid_rate: 0.1,
        percentiles: Array.from({ length: 101 }, (_, i) => i / 100),
      },
    });
    await createAnalyst('analyst', PASSWORD);
  });
  afterAll(async () => {
    await mongoose.connection.db!.dropDatabase();
    await disconnectDb();
  });

  const get = (path: string, query: object = {}) => request(app).get(api(path)).query(query);
  const ids = (res: request.Response) => res.body.items.map((item: { _id: string }) => item._id);

  it('lists tenders by score, one state at a time', async () => {
    const res = await get('/tenders', { source: 'assam', pageSize: 2 });
    expect(res.body).toMatchObject({ total: 4, page: 1, pageSize: 2 });
    expect(ids(res)).toEqual(['2019_PWD_1_1', '2019_PWD_2_1']);
    expect(res.body.items[0].checks).toBeUndefined();
    const next = await get('/tenders', { source: 'assam', pageSize: 2, page: 2 });
    expect(ids(next)).toEqual(['2019_EDU_4_1', '2022_PWD_3_1']);
    expect(ids(await get('/tenders', { source: 'hp_health' }))).toEqual(['2016_HP_1_1']);
  });

  it('searches and filters', async () => {
    const search = (query: object) => get('/tenders', { source: 'assam', ...query }).then(ids);
    expect(await search({ q: 'river BRIDGE' })).toEqual(['2019_PWD_1_1']);
    expect(await search({ q: '(new)' })).toEqual(['2019_PWD_1_1']);
    expect(await search({ q: '2019_PWD_2_1' })).toEqual(['2019_PWD_2_1']);
    expect(await search({ rule: 'R1' })).toEqual(['2019_PWD_1_1']);
    expect(await search({ year: 2022 })).toEqual(['2022_PWD_3_1']);
    expect(await search({ buyer: 'Schools / Colleges' })).toEqual(['2019_EDU_4_1']);
    expect(await search({ minScore: 5, category: 'Works' })).toHaveLength(2);
    expect(await search({ q: 'nothing' })).toEqual([]);
  });

  it('refuses bad input', async () => {
    for (const query of ['', '?source=delhi', '?source=assam&page=0', '?source[$ne]=x']) {
      const res = await request(app).get(api(`/tenders${query}`));
      expect(res.status, query).toBe(400);
      expect(res.body.error.code).toBe('invalid_input');
    }
  });

  it('shows one tender with the similar tenders that exist', async () => {
    const res = await get('/tenders/assam/2019_PWD_1_1');
    expect(res.status).toBe(200);
    expect(res.body.similar).toHaveLength(1);
    expect(res.body.similar[0]).toMatchObject({ _id: '2019_PWD_2_1', similarity: 0.8 });
    expect(res.body.reviews).toEqual([]);
    expect(res.body.run_id).toBeUndefined();
    expect((await get('/tenders/hp_health/2019_PWD_1_1')).status).toBe(404);
  });

  it('exports a safe CSV', async () => {
    const res = await get('/tenders/export.csv', { source: 'assam', q: 'bridge' });
    expect(res.headers['content-type']).toContain('text/csv');
    const lines = res.text.trim().split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('tender_id,source,title');
    expect(lines[2]).toContain("'=Bridge repair");
    expect((await get('/tenders/export.csv')).status).toBe(400);
  });

  it('summarises a state without counting incomplete years', async () => {
    const { body } = await get('/overview', { source: 'assam' });
    expect(body.tenders).toBe(4);
    expect(body.flagged).toEqual({ count: 1, rate: 0.25 });
    expect(body.single_bid).toMatchObject({ count: 1, known: 2, rate: 0.5 });
    expect(body.estimated_value.total).toBe(4000);
    expect(body.by_year.map((row: { fiscal_year: number }) => row.fiscal_year)).toEqual([
      2019, 2022,
    ]);
    expect(body.by_year[1].single_bid.rate).toBeNull();
    expect(body.by_rule).toEqual([{ rule_id: 'R1', tenders: 1 }]);
    const other = await get('/overview', { source: 'hp_health' });
    expect(other.body.single_bid.rate).toBeNull();
    expect(other.body.estimated_value.total).toBeNull();
    expect((await get('/overview')).status).toBe(400);
  });

  it('lists filter values', async () => {
    const { body } = await get('/filters', { source: 'assam' });
    expect(body.buyers).toEqual(['Public Works', 'Schools / Colleges']);
    expect(body.years).toEqual([2019, 2022]);
    expect((await get('/filters')).status).toBe(400);
  });

  it('shows buyers', async () => {
    const list = await get('/buyers', { source: 'assam' });
    expect(list.body).toMatchObject({ total: 2 });
    expect(list.body.items[0].buyer).toBe('Public Works');
    const { body } = await get('/buyers/profile', { source: 'assam', buyer: 'Public Works' });
    expect(body.adjusted_single_bid).toEqual({ rate: 0.3, low: 0.1, high: 0.6 });
    expect(body.rank).toEqual({ position: 1, of: 1 });
    expect(body.all_buyers.single_bid.known).toBe(2);
    expect((await get('/buyers/profile', { source: 'assam', buyer: 'Nobody' })).status).toBe(404);
    expect((await get('/buyers/profile', { source: 'assam' })).status).toBe(400);
  });

  it('shows supplier shares', async () => {
    const all = await get('/suppliers', { minAwards: 1, minOfficeAwards: 1 });
    expect(all.body.items[0]).toMatchObject({ supplier_key: 'a', awards: 2, office_awards: 3 });
    expect(all.body.total).toBe(2);
    expect((await get('/suppliers')).body.total).toBe(0);
    expect((await get('/suppliers', { minAwards: 'x' })).status).toBe(400);
  });

  it('predicts from a form', async () => {
    const form = {
      title: 'Repair of road',
      buyer: 'A',
      category: 'Works',
      product_category: 'Roads',
      tender_type: 'Open Tender',
      estimated_value: null,
      bid_validity_days: 180,
      month: 5,
    };
    const res = await request(app).post(api('/predict')).send(form);
    expect(res.status).toBe(200);
    expect(res.body.probability).toBeGreaterThan(0);
    expect(res.body.probability).toBeLessThan(1);
    expect(res.body.buyer_history.tenders).toBeGreaterThan(0);
    const bad = await request(app)
      .post(api('/predict'))
      .send({ ...form, bid_count: 1 });
    expect(bad.status).toBe(400);
  });

  it('lets only a signed-in analyst review, and only a real flag', async () => {
    const review = api('/tenders/assam/2019_PWD_1_1/reviews/R1');
    const body = { verdict: 'explained', note: 'Remote site' };
    expect((await request(app).put(review).send(body)).status).toBe(401);
    expect((await request(app).delete(review)).status).toBe(401);

    const agent = request.agent(app);
    const wrong = await agent.post(api('/auth/login')).send({ username: 'analyst', password: 'x' });
    expect(wrong.status).toBe(401);
    const attack = await agent
      .post(api('/auth/login'))
      .send({ username: { $ne: '' }, password: PASSWORD });
    expect(attack.status).toBe(400);
    const login = await agent
      .post(api('/auth/login'))
      .send({ username: 'Analyst', password: PASSWORD });
    expect(login.status).toBe(200);
    const cookie = String(login.headers['set-cookie']);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    const stored = await Session.findOne().lean();
    expect(cookie).not.toContain(stored!._id);
    expect((await agent.get(api('/auth/me'))).body).toEqual({ username: 'analyst' });

    expect((await agent.put(review).send({ verdict: 'guess' })).status).toBe(400);
    expect((await agent.put(review.replace('R1', 'R2')).send(body)).status).toBe(404);
    expect((await agent.put(review).send({ verdict: 'worth_checking' })).status).toBe(200);
    expect((await agent.put(review).send(body)).status).toBe(200);
    const { reviews } = (await get('/tenders/assam/2019_PWD_1_1')).body;
    expect(reviews).toHaveLength(1);
    expect(reviews[0]).toMatchObject({ rule_id: 'R1', ...body });
    expect(reviews[0].reviewed_by).toBeUndefined();

    expect((await agent.delete(review)).status).toBe(204);
    expect((await agent.delete(review)).status).toBe(404);
    expect((await agent.post(api('/auth/logout'))).status).toBe(204);
    expect((await agent.get(api('/auth/me'))).body).toEqual({ username: null });
    expect((await agent.put(review).send(body)).status).toBe(401);
  });

  it('slows down password guessing', async () => {
    const fresh = createApp({ corsOrigin: 'http://localhost:5173' });
    const attempt = () =>
      request(fresh).post(api('/auth/login')).send({ username: 'analyst', password: 'x' });
    const statuses = (await Promise.all(Array.from({ length: 11 }, attempt))).map((r) => r.status);
    expect(statuses.filter((status) => status === 429)).toHaveLength(1);
  });
});
