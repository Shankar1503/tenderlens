import type { Source, Verdict } from './api';

export interface Rule {
  name: string;
  meaning: string;
  sources: Source[];
}

export const RULES: Record<string, Rule> = {
  R1: {
    name: 'One bid received',
    meaning: 'A tender open to competition received exactly one bid.',
    sources: ['assam'],
  },
  R2: {
    name: 'Short bidding window',
    meaning:
      'The approximate bidding window is shorter than for 95% of similar tenders, and at most half the typical window.',
    sources: ['assam'],
  },
  R3: {
    name: 'Restricted tender type',
    meaning: 'The tender was limited or single, while at least 90% of similar tenders were open.',
    sources: ['assam'],
  },
  R4: {
    name: 'Possible split purchase',
    meaning:
      'The buyer published very similar titles in separate notices within 30 days. This is the weakest rule.',
    sources: ['assam', 'hp_health'],
  },
  R6: {
    name: 'High supplier share',
    meaning:
      'One supplier received at least 20% of the awards of an office with 10 or more awards.',
    sources: ['hp_health'],
  },
  R7: {
    name: 'Unusual estimated value',
    meaning: 'The estimated value is far from the typical value of similar tenders.',
    sources: ['assam', 'hp_health'],
  },
};

export const ruleName = (id: string) => RULES[id]?.name ?? id;

export const VERDICTS: Record<Verdict, string> = {
  worth_checking: 'Worth checking',
  explained: 'Explained',
  false_alarm: 'False alarm',
};

const FEATURES: Record<string, string> = {
  category: 'Category',
  product_category: 'Product category',
  tender_type: 'Tender type',
  buyer: 'Buyer',
  log_value: 'Estimated value',
  value_missing: 'Missing value',
  bid_validity_days: 'Bid validity',
  month_sin: 'Month',
  month_cos: 'Month',
  title_words: 'Length of the title',
  buyer_past_tenders: 'Number of earlier tenders by this buyer',
  buyer_past_single_rate: 'Earlier single-bid rate of this buyer',
  product_past_single_rate: 'Earlier single-bid rate of this product category',
};

export const featureName = (id: string) => FEATURES[id] ?? id;
