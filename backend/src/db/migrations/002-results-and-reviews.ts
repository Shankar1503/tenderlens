import type { mongo } from 'mongoose';

/** Indexes for sorting and filtering by score, and the collections that the API writes. */
export async function addResultsAndReviews(db: mongo.Db): Promise<void> {
  for (const name of ['tenders_assam', 'tenders_hp_health']) {
    await db
      .collection(name)
      .createIndexes([
        { key: { score: -1, _id: 1 } },
        { key: { estimated_value: -1, _id: 1 } },
        { key: { bid_count: -1, _id: 1 } },
        { key: { buyer: 1, score: -1, _id: 1 } },
        { key: { category: 1, score: -1, _id: 1 } },
        { key: { fiscal_year: 1, score: -1, _id: 1 } },
        { key: { flags: 1, score: -1, _id: 1 } },
        { key: { title: 1 } },
      ]);
  }
  await db.collection('users').createIndex({ username: 1 }, { unique: true });
  // MongoDB deletes each session by itself once it has expired.
  await db.collection('sessions').createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 });
  await db
    .collection('reviews')
    .createIndex({ source: 1, tender_id: 1, rule_id: 1 }, { unique: true });
}
