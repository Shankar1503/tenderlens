import type { mongo } from 'mongoose';
import { ApiError } from '../core/errors.js';
import { Review, tenders, type Source, type Tender } from '../db/models.js';
import type { TenderFilters, TenderQuery } from '../schemas/inputs.js';

const LIST_FIELDS = {
  source: 1,
  title: 1,
  buyer: 1,
  category: 1,
  product_category: 1,
  tender_type: 1,
  published_at: 1,
  fiscal_year: 1,
  bid_count: 1,
  estimated_value: 1,
  value_currency: 1,
  score: 1,
  evidence: 1,
  flags: 1,
} as const;

/** Makes characters such as "(" and "." lose their special meaning in a regular expression. */
export const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function buildFilter(query: TenderFilters): mongo.Filter<Tender> {
  const filter: mongo.Filter<Tender> = {};
  if (query.buyer) filter.buyer = query.buyer;
  if (query.category) filter.category = query.category;
  if (query.year) filter.fiscal_year = query.year;
  if (query.rule) filter.flags = query.rule;
  if (query.minScore) filter.score = { $gte: query.minScore };
  if (query.q && /^\d{4}_\w+_\d+$/.test(query.q)) {
    filter._id = query.q;
  } else if (query.q) {
    // Every word must appear in the title, in any order.
    const words = query.q.split(/\s+/);
    filter.$and = words.map((word) => ({ title: { $regex: escapeRegex(word), $options: 'i' } }));
  }
  return filter;
}

const sortBy = (query: TenderFilters): mongo.Sort => ({
  [query.sort]: query.order === 'asc' ? 1 : -1,
  _id: 1, // keeps pages stable when many tenders share a score
});

export async function listTenders(query: TenderQuery) {
  const { page, pageSize } = query;
  const filter = buildFilter(query);
  const [items, total] = await Promise.all([
    tenders(query.source)
      .find(filter, { projection: LIST_FIELDS })
      .sort(sortBy(query))
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .toArray(),
    tenders(query.source).countDocuments(filter),
  ]);
  return { items, page, pageSize, total };
}

/** One tender with its checks, similar tenders and reviews. */
export async function getTender(source: Source, id: string) {
  const tender = await tenders(source).findOne({ _id: id }, { projection: { run_id: 0 } });
  if (!tender) throw new ApiError(404, 'tender_not_found', `No tender ${id} in ${source}`);
  const [found, reviews] = await Promise.all([
    tenders(source)
      .find(
        { _id: { $in: tender.similar.map((item) => item.tender_id) } },
        { projection: { title: 1, buyer: 1, published_at: 1, score: 1 } },
      )
      .toArray(),
    // The reviewer's name is left out, because this page is public.
    Review.find(
      { source, tender_id: id },
      { _id: 0, rule_id: 1, verdict: 1, note: 1, updated_at: 1 },
    )
      .sort({ rule_id: 1 })
      .lean(),
  ]);
  const byId = new Map(found.map((item) => [item._id, item]));
  const similar = tender.similar.flatMap(({ tender_id, similarity }) => {
    const match = byId.get(tender_id);
    return match ? [{ ...match, similarity }] : [];
  });
  return { ...tender, similar, reviews };
}

const CSV_COLUMNS = ['_id', ...Object.keys(LIST_FIELDS)] as (keyof Tender)[];

/** Quotes one value. Text that starts like a formula gets an apostrophe, so Excel cannot run it. */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  let text = value instanceof Date ? value.toISOString() : String(value);
  if (Array.isArray(value)) text = value.join(' ');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

const EXPORT_BLOCK = 500;

/** Yields blocks of rows, so a large export never sits in memory. */
export async function* exportTenders(query: TenderFilters): AsyncGenerator<string> {
  yield `\uFEFF${CSV_COLUMNS.map((name) => (name === '_id' ? 'tender_id' : name)).join(',')}\r\n`;
  const cursor = tenders(query.source)
    .find(buildFilter(query), { projection: LIST_FIELDS })
    .sort(sortBy(query))
    .batchSize(EXPORT_BLOCK);
  let lines = '';
  let rows = 0;
  for await (const row of cursor) {
    lines += `${CSV_COLUMNS.map((name) => csvCell(row[name])).join(',')}\r\n`;
    rows += 1;
    if (rows % EXPORT_BLOCK === 0) {
      yield lines;
      lines = '';
    }
  }
  if (lines) yield lines;
}
