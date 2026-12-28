export type Source = 'assam' | 'hp_health';

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface TenderRow {
  _id: string;
  source: Source;
  title: string;
  buyer: string;
  category: string;
  product_category: string;
  tender_type: string | null;
  published_at: string;
  fiscal_year: number;
  bid_count: number | null;
  estimated_value: number | null;
  value_currency: string | null;
  score: number;
  evidence: number;
  flags: string[];
}

export interface Check {
  rule_id: string;
  result: 'flagged' | 'clear' | 'not_assessed' | 'not_applicable';
  reason: string | null;
  explanation: string | null;
  severity: number;
}

export type Verdict = 'worth_checking' | 'explained' | 'false_alarm';

export interface Review {
  rule_id: string;
  verdict: Verdict;
  note: string;
  updated_at: string;
}

export interface Effect {
  feature: string;
  effect: number;
}

export interface Tender extends TenderRow {
  buyer_chain: string;
  location: string | null;
  bid_deadline: string;
  bid_opening_at: string;
  bidding_window_days: number | null;
  status: string | null;
  stage: string | null;
  quality_issues: string[];
  score_parts: { rules: number; anomaly: number };
  anomaly_percentile: number;
  checks: Check[];
  similar: {
    _id: string;
    title: string;
    buyer: string;
    published_at: string;
    score: number;
    similarity: number;
  }[];
  reviews: Review[];
  single_bid_probability: number | null;
  main_effects: Effect[] | null;
}

export interface Summary {
  tenders: number;
  flagged: { count: number; rate: number };
  single_bid: {
    rate: number | null;
    count: number | null;
    known: number | null;
    reason: string | null;
  };
  estimated_value: { total: number | null; known: number };
}

export interface Interval {
  rate: number;
  low: number;
  high: number;
}

export interface BuyerRow extends Summary {
  buyer: string;
  adjusted_single_bid: Interval | null;
}

type YearRow = Summary & { fiscal_year: number };
export interface RuleCount {
  rule_id: string;
  tenders: number;
}

export interface Overview extends Summary {
  source: Source;
  by_year: YearRow[];
  by_category: (Summary & { category: string })[];
  by_rule: RuleCount[];
  largest_buyers: BuyerRow[];
}

export interface BuyerProfile extends BuyerRow {
  by_year: YearRow[];
  by_rule: RuleCount[];
  all_buyers: Pick<Summary, 'flagged' | 'single_bid'>;
  rank: { position: number; of: number } | null;
}

export interface Filters {
  buyers: string[];
  years: number[];
  categories: string[];
  product_categories: string[];
  tender_types: string[];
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

export interface Prediction {
  probability: number;
  compared_with: {
    fiscal_year: number;
    tenders: number;
    single_bid_rate: number;
    higher_than_percent: number;
  };
  main_effects: Effect[];
  buyer_history: { tenders: number; single_bids: number } | null;
  warning: string;
}

export class RequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const BASE = '/api/v1';

type Query = Record<string, string | number | undefined>;

export function toUrl(path: string, query: Query = {}): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  const text = params.toString();
  return `${BASE}${path}${text ? `?${text}` : ''}`;
}

async function send<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new RequestError(0, 'The server cannot be reached. Check your connection.');
  }
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new RequestError(response.status, body?.error?.message ?? 'The server had a problem.');
  }
  return body as T;
}

export const get = <T>(path: string, query?: Query) => send<T>(toUrl(path, query));

export const change = <T>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown) =>
  send<T>(toUrl(path), {
    method,
    ...(body !== undefined && {
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
