import type { Summary } from '@/lib/api';
import type { YearPoint } from './YearChart';

type Row = Summary & { fiscal_year: number };

/** Axis steps in whole percents from zero to just above the highest rate. */
export function rateTicks(rates: number[]): number[] {
  const highest = Math.max(1, ...rates.map((rate) => 100 * rate));
  const step = [1, 2, 5, 10, 20, 25].find((size) => highest / size <= 4) ?? 25;
  const steps = Math.ceil(highest / step);
  return Array.from({ length: steps + 1 }, (_, i) => (i * step) / 100);
}

export const flagPoints = (rows: Row[]): YearPoint[] =>
  rows.map((row) => ({
    year: row.fiscal_year,
    rate: row.flagged.rate,
    part: row.flagged.count,
    whole: row.tenders,
  }));

export const singleBidPoints = (rows: Row[]): YearPoint[] =>
  rows.map((row) => ({
    year: row.fiscal_year,
    rate: row.single_bid.rate,
    part: row.single_bid.count,
    whole: row.single_bid.known,
  }));
