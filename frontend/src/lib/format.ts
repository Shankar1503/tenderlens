import type { Source } from './api';

const integer = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const short = new Intl.NumberFormat('en-IN', { maximumSignificantDigits: 3 });
const day = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' });

export const NOT_RECORDED = 'not recorded';
export const SOURCE_NAMES: Record<Source, string> = {
  assam: 'Assam',
  hp_health: 'Himachal Pradesh',
};

export const count = (value: number) => integer.format(value);
export const date = (value: string) => day.format(new Date(value));
export const percent = (rate: number, digits = 0) => `${(100 * rate).toFixed(digits)}%`;

/** 2019 is the financial year 2019-20. */
export const fiscalYear = (year: number) => `${year}-${String((year + 1) % 100).padStart(2, '0')}`;

/** Indian units: ₹85,000, ₹12.5 lakh, ₹3.2 crore. */
export function rupees(value: number): string {
  if (value >= 1e7) {
    const crore = value / 1e7;
    return `₹${crore >= 1000 ? integer.format(crore) : short.format(crore)} crore`;
  }
  if (value >= 1e5) return `₹${short.format(value / 1e5)} lakh`;
  return `₹${integer.format(value)}`;
}

/** Himachal Pradesh often gives a value without a currency, so the reader is told. */
export function tenderValue(value: number | null, currency: string | null): string {
  if (value === null) return NOT_RECORDED;
  return currency === 'INR' ? rupees(value) : `${integer.format(value)} (currency not recorded)`;
}
