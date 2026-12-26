import { z } from 'zod';
import { VERDICTS } from '../db/models.js';

export const source = z.enum(['assam', 'hp_health']);
const category = z.enum(['Works', 'Goods', 'Services']);
const ruleId = z.enum(['R1', 'R2', 'R3', 'R4', 'R6', 'R7']);
const name = z.string().trim().min(1).max(300);
const paging = {
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
};

const tenderFilters = {
  source,
  q: z.string().trim().min(2).max(100).optional().describe('Words in the title, or a tender ID'),
  buyer: name.optional(),
  category: category.optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional().describe('2019 means 2019-20'),
  rule: ruleId.optional().describe('Only tenders flagged by this rule'),
  minScore: z.coerce.number().min(0).max(100).optional(),
  sort: z
    .enum(['score', 'published_at', 'estimated_value', 'bid_count'])
    .default('score')
    .describe('Missing values come last when descending and first when ascending'),
  order: z.enum(['asc', 'desc']).default('desc'),
};

export const sourceQuery = z.strictObject({ source });
export const exportQuery = z.strictObject(tenderFilters);
export const tenderQuery = z.strictObject({ ...tenderFilters, ...paging });
export const buyerListQuery = z.strictObject({ source, ...paging });
export const buyerQuery = z.strictObject({ source, buyer: name });
export const supplierQuery = z.strictObject({
  buyer: name.optional(),
  minOfficeAwards: z.coerce
    .number()
    .int()
    .min(1)
    .max(1000)
    .default(10)
    .describe('Leaves out offices with very few awards, as rule R6 does'),
  minAwards: z.coerce.number().int().min(1).max(1000).default(5),
  ...paging,
});

export const tenderParams = z.object({ source, id: z.string().regex(/^[\w.-]{1,60}$/) });
export const reviewParams = tenderParams.extend({ ruleId });
export const reviewBody = z.strictObject({
  verdict: z.enum(VERDICTS),
  note: z.string().trim().max(1000).default(''),
});

export const loginBody = z.strictObject({
  username: z.string().trim().toLowerCase().min(1).max(50),
  password: z.string().min(1).max(200),
});
export const newAnalyst = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,50}$/, 'use 3 to 50 letters, numbers, dots, dashes or underscores'),
  password: z.string().min(12, 'use at least 12 characters').max(200),
});

export const predictBody = z.strictObject({
  title: z.string().trim().min(3).max(1000),
  buyer: name,
  category,
  product_category: name,
  tender_type: name,
  estimated_value: z.number().positive().max(1e13).nullable().describe('Rupees, or null'),
  bid_validity_days: z.number().int().min(1).max(3650).nullable(),
  month: z.number().int().min(1).max(12).describe('Month of publication'),
});

export type TenderFilters = z.output<typeof exportQuery>;
export type TenderQuery = z.output<typeof tenderQuery>;
export type PredictInput = z.output<typeof predictBody>;
