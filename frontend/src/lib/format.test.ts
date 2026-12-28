import { expect, it } from 'vitest';
import { rateTicks } from '@/features/charts/points';
import { date, fiscalYear, rupees, tenderValue } from './format';

it('writes rupees in lakh and crore', () => {
  expect(rupees(85_000)).toBe('₹85,000');
  expect(rupees(1_250_000)).toBe('₹12.5 lakh');
  expect(rupees(32_000_000)).toBe('₹3.2 crore');
  expect(rupees(1_489_960_000_000)).toBe('₹1,48,996 crore');
});

it('never shows a missing value as zero, or guesses the currency', () => {
  expect(tenderValue(null, null)).toBe('not recorded');
  expect(tenderValue(500_000, null)).toBe('5,00,000 (currency not recorded)');
});

it('uses Indian financial years and Indian time', () => {
  expect(fiscalYear(1999)).toBe('1999-00');
  expect(fiscalYear(2019)).toBe('2019-20');
  expect(date('2020-03-31T20:00:00Z')).toBe('1 Apr 2020');
});

it('draws axis steps in whole percents that cover the highest rate', () => {
  expect(rateTicks([0.29, 0.1])).toEqual([0, 0.1, 0.2, 0.3]);
  expect(rateTicks([0.26])).toEqual([0, 0.1, 0.2, 0.3]);
  expect(rateTicks([1])).toEqual([0, 0.25, 0.5, 0.75, 1]);
  expect(rateTicks([0])).toEqual([0, 0.01]);
});
