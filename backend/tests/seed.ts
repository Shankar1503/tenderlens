import mongoose from 'mongoose';
import { readFileSync } from 'node:fs';
import { migrate } from '../src/db/migrate.js';
import { createAnalyst } from '../src/services/auth.js';

export const PASSWORD = 'a-test-only-password';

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
    bidding_window_days: 21,
    location: 'Dhubri',
    status: null,
    stage: null,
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

/** Empties the connected database and fills it with a few made-up tenders. */
export async function seed(): Promise<void> {
  const name = mongoose.connection.name;
  if (!name.endsWith('_test')) throw new Error(`Refusing to empty the database "${name}"`);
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
}
