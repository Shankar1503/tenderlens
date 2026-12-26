import type { mongo } from 'mongoose';

type Db = mongo.Db;

const text = { bsonType: 'string' };
const optionalText = { bsonType: ['string', 'null'] };
const date = { bsonType: 'date' };
const optionalNumber = { bsonType: ['int', 'long', 'double', 'null'], minimum: 0 };

const tender = (source: string) => ({
  bsonType: 'object',
  required: ['source', 'title', 'buyer', 'published_at', 'fiscal_year', 'bid_count', 'run_id'],
  properties: {
    source: { enum: [source] },
    title: text,
    buyer: text,
    category: { enum: ['Works', 'Goods', 'Services'] },
    published_at: date,
    bid_deadline: date,
    fiscal_year: { bsonType: 'int' },
    bid_count: { bsonType: ['int', 'null'], minimum: 0 },
    bid_count_source: { enum: ['bidder_list', 'publisher_count', null] },
    bidding_window_days: optionalNumber,
    estimated_value: optionalNumber,
    value_currency: optionalText,
    quality_issues: { bsonType: 'array', items: text },
  },
});

const award = {
  bsonType: 'object',
  required: ['source', 'tender_id', 'buyer', 'supplier_name', 'supplier_key', 'value', 'run_id'],
  properties: {
    source: { enum: ['hp_health'] },
    supplier_key: text,
    value: optionalNumber,
    currency: text,
  },
};

const collections: Record<string, object | undefined> = {
  tenders_assam: tender('assam'),
  tenders_hp_health: tender('hp_health'),
  awards_hp_health: award,
  rejected_rows: undefined,
  pipeline_runs: undefined,
};

/** Creates each collection with its validation rules and first indexes. */
export async function createCollections(db: Db): Promise<void> {
  const existing = new Set((await db.listCollections().toArray()).map((item) => item.name));
  for (const [name, schema] of Object.entries(collections)) {
    if (existing.has(name)) continue;
    await db.createCollection(name, schema ? { validator: { $jsonSchema: schema } } : {});
  }
  for (const name of ['tenders_assam', 'tenders_hp_health']) {
    await db
      .collection(name)
      .createIndexes([
        { key: { published_at: -1, _id: 1 } },
        { key: { buyer: 1, published_at: -1 } },
        { key: { fiscal_year: 1, category: 1 } },
      ]);
  }
  await db
    .collection('awards_hp_health')
    .createIndexes([{ key: { tender_id: 1 } }, { key: { buyer: 1, supplier_key: 1 } }]);
}
