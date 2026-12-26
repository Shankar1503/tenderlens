import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectDb, disconnectDb } from '../src/db/connection.js';
import { migrate } from '../src/db/migrate.js';

const uri = process.env.MONGODB_TEST_URI;

describe.skipIf(!uri)('migrations', () => {
  // A separate database, so that dropping it can never touch real data.
  const db = () => mongoose.connection.useDb('tenderlens_migrate_test').db!;

  beforeAll(async () => {
    await connectDb(uri!);
    await db().dropDatabase();
  });
  afterAll(async () => {
    await db().dropDatabase();
    await disconnectDb();
  });

  it('runs once, then does nothing', async () => {
    expect(await migrate(db())).toEqual(['001-create-collections', '002-results-and-reviews']);
    expect(await migrate(db())).toEqual([]);
  });

  it('refuses a tender that breaks the rules', async () => {
    const bad = { source: 'assam', title: 'Road', bid_count: -1 };
    await expect(db().collection('tenders_assam').insertOne(bad)).rejects.toThrow(/validation/);
  });
});
