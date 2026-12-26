import { ApiError } from '../core/errors.js';
import { awards, buyerRates, tenders, type BuyerRate, type Source } from '../db/models.js';
import { perRun } from './cache.js';

export const LAST_COMPLETE_YEAR = 2020;

const NO_BID_ANALYSIS =
  'Bid patterns are analysed for Assam only. Himachal Pradesh is used for supplier patterns.';
const INCOMPLETE_YEARS = 'Bid counts after 2020-21 are incomplete, so no rate is given.';
const NO_KNOWN_BIDS = 'No tender here has a usable bid count.';

interface Totals {
  _id: string | number | null;
  tenders: number;
  flagged: number;
  known_bids: number;
  single_bids: number;
  known_value: number;
  value_total: number;
}

/** Counts per group. Bid counts are used only for years where they are complete. */
async function totals(source: Source, group: string | null, match: object = {}): Promise<Totals[]> {
  const usable = {
    $and: [{ $lte: ['$fiscal_year', LAST_COMPLETE_YEAR] }, { $gt: ['$bid_count', 0] }],
  };
  const inRupees = {
    $and: [{ $eq: ['$value_currency', 'INR'] }, { $gt: ['$estimated_value', 0] }],
  };
  const countIf = (condition: object) => ({ $sum: { $cond: [condition, 1, 0] } });
  return tenders(source)
    .aggregate<Totals>([
      { $match: match },
      {
        $group: {
          _id: group,
          tenders: { $sum: 1 },
          flagged: countIf({ $ne: ['$flags', []] }),
          known_bids: countIf(usable),
          single_bids: countIf({ $and: [usable, { $eq: ['$bid_count', 1] }] }),
          known_value: countIf(inRupees),
          value_total: { $sum: { $cond: [inRupees, '$estimated_value', 0] } },
        },
      },
      { $sort: { _id: 1 } },
    ])
    .toArray();
}

/** Every rate comes with its sample size. A missing rate is null with a reason, never 0. */
export function present(source: Source, row: Totals, incompleteYear = false) {
  let reason: string | null = null;
  if (source !== 'assam') reason = NO_BID_ANALYSIS;
  else if (incompleteYear) reason = INCOMPLETE_YEARS;
  else if (row.known_bids === 0) reason = NO_KNOWN_BIDS;
  return {
    tenders: row.tenders,
    flagged: { count: row.flagged, rate: row.flagged / row.tenders },
    single_bid: reason
      ? { rate: null, count: null, known: null, reason }
      : {
          rate: row.single_bids / row.known_bids,
          count: row.single_bids,
          known: row.known_bids,
          reason: null,
        },
    estimated_value: {
      total: row.known_value ? row.value_total : null,
      known: row.known_value,
      currency: 'INR',
    },
  };
}

async function byYear(source: Source, match: object = {}) {
  const rows = await totals(source, '$fiscal_year', match);
  return rows.map((row) => ({
    fiscal_year: Number(row._id),
    ...present(source, row, Number(row._id) > LAST_COMPLETE_YEAR),
  }));
}

async function byRule(source: Source, match: object = {}) {
  const rows = await tenders(source)
    .aggregate<{ _id: string; tenders: number }>([
      { $match: match },
      { $unwind: '$flags' },
      { $group: { _id: '$flags', tenders: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ])
    .toArray();
  return rows.map((row) => ({ rule_id: row._id, tenders: row.tenders }));
}

const allBuyers = (source: Source) =>
  perRun(`buyers:${source}`, async () => {
    const [rows, rates] = await Promise.all([
      totals(source, '$buyer'),
      source === 'assam' ? buyerRates().find().toArray() : [],
    ]);
    const rateOf = new Map(rates.map((rate) => [rate._id, rate]));
    return rows
      .map((row) => {
        const rate = rateOf.get(String(row._id));
        return {
          buyer: String(row._id),
          ...present(source, row),
          adjusted_single_bid: rate ? adjusted(rate) : null,
        };
      })
      .sort((a, b) => b.tenders - a.tenders || a.buyer.localeCompare(b.buyer));
  });

const adjusted = ({ adjusted_rate, low, high }: BuyerRate) => ({ rate: adjusted_rate, low, high });

export const getOverview = (source: Source) =>
  perRun(`overview:${source}`, async () => {
    const [all, by_year, categories, by_rule, buyers] = await Promise.all([
      totals(source, null),
      byYear(source),
      totals(source, '$category'),
      byRule(source),
      allBuyers(source),
    ]);
    if (!all[0]) throw new ApiError(503, 'no_data', 'The tender data has not been loaded yet');
    return {
      source,
      ...present(source, all[0]),
      by_year,
      by_category: categories.map((row) => ({ category: row._id, ...present(source, row) })),
      by_rule,
      largest_buyers: buyers.slice(0, 10),
    };
  });

/** The values a visitor can filter by. */
export const getFilters = (source: Source) =>
  perRun(`filters:${source}`, async () => {
    const list = async (field: string) => (await tenders(source).distinct(field)).filter(Boolean);
    const [buyers, years, categories, product_categories, tender_types] = await Promise.all(
      ['buyer', 'fiscal_year', 'category', 'product_category', 'tender_type'].map(list),
    );
    return { source, buyers, years, categories, product_categories, tender_types };
  });

export async function listBuyers(query: { source: Source; page: number; pageSize: number }) {
  const { page, pageSize } = query;
  const buyers = await allBuyers(query.source);
  const start = (page - 1) * pageSize;
  return { items: buyers.slice(start, start + pageSize), page, pageSize, total: buyers.length };
}

/** One buyer next to all buyers in the same state. */
export async function getBuyer(source: Source, buyer: string) {
  const buyers = await allBuyers(source);
  const found = buyers.find((item) => item.buyer === buyer);
  if (!found) throw new ApiError(404, 'buyer_not_found', `No buyer "${buyer}" in ${source}`);
  const [by_year, by_rule, overview] = await Promise.all([
    byYear(source, { buyer }),
    byRule(source, { buyer }),
    getOverview(source),
  ]);
  const rates = buyers
    .flatMap((item) => (item.adjusted_single_bid ? [item.adjusted_single_bid.rate] : []))
    .sort((a, b) => b - a);
  const own = found.adjusted_single_bid?.rate;
  return {
    source,
    ...found,
    by_year,
    by_rule,
    all_buyers: { flagged: overview.flagged, single_bid: overview.single_bid },
    // 1 is the highest adjusted single-bid rate.
    rank: own === undefined ? null : { position: rates.indexOf(own) + 1, of: rates.length },
  };
}

export interface SupplierLink {
  buyer: string;
  office: string;
  supplier_key: string;
  supplier_name: string;
  awards: number;
  office_awards: number;
  share: number;
}

type AwardCount = Omit<SupplierLink, 'office_awards' | 'share'>;

/** Adds each supplier's share of the office's awards, largest first. Rule R6 counts the same way. */
export function withShares(rows: AwardCount[]): SupplierLink[] {
  const total = new Map<string, number>();
  for (const row of rows) total.set(row.office, (total.get(row.office) ?? 0) + row.awards);
  return rows
    .map((row) => {
      const office_awards = total.get(row.office)!;
      return { ...row, office_awards, share: row.awards / office_awards };
    })
    .sort((a, b) => b.share - a.share || b.awards - a.awards || (a.office < b.office ? -1 : 1));
}

const supplierLinks = () =>
  perRun('suppliers', async () => {
    const rows = await awards()
      .aggregate<AwardCount>([
        { $sort: { _id: 1 } },
        {
          $group: {
            _id: { office: '$buyer_chain', supplier_key: '$supplier_key' },
            buyer: { $first: '$buyer' },
            supplier_name: { $first: '$supplier_name' },
            awards: { $sum: 1 },
          },
        },
        {
          $project: {
            _id: 0,
            buyer: 1,
            office: '$_id.office',
            supplier_key: '$_id.supplier_key',
            supplier_name: 1,
            awards: 1,
          },
        },
      ])
      .toArray();
    return withShares(rows);
  });

/** Himachal Pradesh only. The list doubles as the links of the buyer and supplier network. */
export async function listSupplierShares(query: {
  buyer?: string | undefined;
  minAwards: number;
  minOfficeAwards: number;
  page: number;
  pageSize: number;
}) {
  const { page, pageSize } = query;
  const links = (await supplierLinks()).filter(
    (link) =>
      link.awards >= query.minAwards &&
      link.office_awards >= query.minOfficeAwards &&
      (!query.buyer || link.buyer === query.buyer),
  );
  const start = (page - 1) * pageSize;
  return { items: links.slice(start, start + pageSize), page, pageSize, total: links.length };
}
