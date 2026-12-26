import { pathToFileURL } from 'node:url';
import mongoose, { type mongo } from 'mongoose';
import { loadConfig } from '../core/config.js';
import { connectDb, disconnectDb } from './connection.js';
import { createCollections } from './migrations/001-create-collections.js';
import { addResultsAndReviews } from './migrations/002-results-and-reviews.js';

/** Add new migrations to the end. Never edit one that has already run. */
const migrations = [
  { id: '001-create-collections', up: createCollections },
  { id: '002-results-and-reviews', up: addResultsAndReviews },
];

/** Runs each migration that has not run yet and returns their ids. */
export async function migrate(db: mongo.Db): Promise<string[]> {
  const log = db.collection<{ _id: string; applied_at: Date }>('migrations');
  const done = new Set((await log.find().toArray()).map((item) => item._id));
  const applied: string[] = [];
  for (const { id, up } of migrations) {
    if (done.has(id)) continue;
    await up(db);
    await log.insertOne({ _id: id, applied_at: new Date() });
    applied.push(id);
  }
  return applied;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await connectDb(loadConfig().MONGODB_URI);
  try {
    const applied = await migrate(mongoose.connection.db!);
    console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Nothing to migrate');
  } finally {
    await disconnectDb();
  }
}
