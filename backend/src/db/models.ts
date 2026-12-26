import mongoose, { Schema, type mongo } from 'mongoose';

export type Source = 'assam' | 'hp_health';

// --- Written by the Python pipeline. The API only reads these. ---

export interface Check {
  rule_id: string;
  result: 'flagged' | 'clear' | 'not_assessed' | 'not_applicable';
  reason: string | null;
  explanation: string | null;
  peer_group: string | null;
  peer_size: number | null;
  severity: number;
}

export interface Tender {
  _id: string;
  source: Source;
  title: string;
  buyer: string;
  buyer_chain: string; // the exact office within the buyer
  tender_type: string | null;
  category: string;
  product_category: string;
  location: string | null;
  published_at: Date;
  bid_deadline: Date;
  bid_opening_at: Date;
  bidding_window_days: number | null;
  bid_validity_days: number | null;
  fiscal_year: number;
  bid_count: number | null;
  bid_count_source: string | null;
  estimated_value: number | null;
  value_currency: string | null;
  status: string | null;
  stage: string | null;
  quality_issues: string[];
  score: number;
  score_parts: { rules: number; anomaly: number };
  evidence: number;
  anomaly_percentile: number;
  flags: string[];
  checks: Check[];
  similar: { tender_id: string; similarity: number }[];
  single_bid_probability: number | null;
  main_effects: { feature: string; effect: number }[] | null;
}

export interface Award {
  _id: string;
  tender_id: string;
  buyer: string;
  buyer_chain: string;
  supplier_name: string;
  supplier_key: string;
}

export interface BuyerRate {
  _id: string;
  tenders: number;
  single: number;
  raw_rate: number;
  adjusted_rate: number;
  low: number;
  high: number;
}

/** A leaf is [value]. A split is [value, column, threshold, left, right]. */
export type TreeNode = [number] | [number, number, number, TreeNode, TreeNode];

export interface PastOutcomes {
  past: number;
  past_single: number;
}

export interface SingleBidModel {
  categories: {
    feature: string;
    names: { name: string; column: number }[];
    other_column: number | null;
  }[];
  numbers: { feature: string; column: number; median: number; mean: number; scale: number }[];
  trees: TreeNode[];
  months: { month: number; sin: number; cos: number }[];
  history: {
    overall: PastOutcomes;
    buyer: (PastOutcomes & { name: string })[];
    product_category: (PastOutcomes & { name: string })[];
    prior_strength: number;
  };
}

export interface ModelDocument extends SingleBidModel {
  _id: string;
  compared_with: {
    fiscal_year: number;
    tenders: number;
    single_bid_rate: number;
    percentiles: number[];
  };
}

export interface PipelineRun {
  _id: string;
  finished_at: Date;
}

const collection = <T extends mongo.Document>(name: string) =>
  mongoose.connection.db!.collection<T>(name);

/** Each state has its own collection, so a query can never mix the two markets. */
export const tenders = (source: Source) => collection<Tender>(`tenders_${source}`);
export const awards = () => collection<Award>('awards_hp_health');
export const buyerRates = () => collection<BuyerRate>('buyer_rates');
export const models = () => collection<ModelDocument>('models');
export const pipelineRuns = () => collection<PipelineRun>('pipeline_runs');

// --- Written by the API. ---

// Migrations create every collection and index, so Mongoose must not do it by itself.
const options = { autoIndex: false, autoCreate: false, versionKey: false } as const;

const userSchema = new Schema(
  { username: { type: String, required: true }, password_hash: { type: String, required: true } },
  options,
);

const sessionSchema = new Schema(
  {
    _id: { type: String, required: true }, // a hash of the token, never the token itself
    user_id: { type: Schema.Types.ObjectId, required: true },
    expires_at: { type: Date, required: true },
  },
  options,
);

export const VERDICTS = ['worth_checking', 'explained', 'false_alarm'] as const;

const reviewSchema = new Schema(
  {
    source: { type: String, required: true },
    tender_id: { type: String, required: true },
    rule_id: { type: String, required: true },
    verdict: { type: String, enum: VERDICTS, required: true },
    note: { type: String, default: '' },
    reviewed_by: { type: String, required: true },
    updated_at: { type: Date, required: true },
  },
  options,
);

export const User = mongoose.model('User', userSchema, 'users');
export const Session = mongoose.model('Session', sessionSchema, 'sessions');
export const Review = mongoose.model('Review', reviewSchema, 'reviews');
