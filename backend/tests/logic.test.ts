import { readFileSync } from 'node:fs';
import type { Router } from 'express';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { parse } from '../src/core/validate.js';
import type { SingleBidModel } from '../src/db/models.js';
import { exportQuery, predictBody, tenderQuery } from '../src/schemas/inputs.js';
import { openApiDocument, routes } from '../src/schemas/openapi.js';
import { checkPassword, hashPassword } from '../src/services/auth.js';
import { buildFeatures, runModel, type Features } from '../src/services/predictor.js';
import { present, withShares } from '../src/services/summaries.js';
import { buildFilter, csvCell } from '../src/services/tenders.js';

describe('tender filter', () => {
  const filter = (query: object) => buildFilter(parse(exportQuery, { source: 'assam', ...query }));

  it('treats special characters in a search as plain text', () => {
    expect(filter({ q: 'road (.*' })).toEqual({
      $and: [
        { title: { $regex: 'road', $options: 'i' } },
        { title: { $regex: '\\(\\.\\*', $options: 'i' } },
      ],
    });
  });

  it('looks up a tender ID directly', () => {
    expect(filter({ q: '2019_PWD_1_1' })).toEqual({ _id: '2019_PWD_1_1' });
  });

  it('refuses operators, unknown fields and pages that are too large', () => {
    const bad = [{ buyer: { $gt: '' } }, { oops: '1' }, { pageSize: '101' }, { sort: 'password' }];
    for (const query of bad) {
      expect(() => parse(tenderQuery, { source: 'assam', ...query })).toThrow();
    }
  });
});

describe('CSV cells', () => {
  it('quotes commas and quotes, and leaves missing values empty', () => {
    expect(csvCell('a "b", c')).toBe('"a ""b"", c"');
    expect(csvCell(null)).toBe('');
    expect(csvCell(0)).toBe('0');
  });

  it('stops a spreadsheet from running text as a formula', () => {
    expect(csvCell('=1+1')).toBe("'=1+1");
  });
});

describe('summaries', () => {
  const row = {
    _id: null,
    tenders: 10,
    flagged: 2,
    known_bids: 0,
    single_bids: 0,
    known_value: 0,
    value_total: 0,
  };

  it('gives null and a reason when nothing is known, never zero', () => {
    const result = present('assam', row);
    expect(result.single_bid.rate).toBeNull();
    expect(result.single_bid.reason).toBeTruthy();
    expect(result.estimated_value.total).toBeNull();
    expect(result.flagged.rate).toBe(0.2);
  });

  it('gives no single-bid rate for Himachal Pradesh or for incomplete years', () => {
    const known = { ...row, known_bids: 5, single_bids: 1 };
    expect(present('assam', known).single_bid.rate).toBe(0.2);
    expect(present('assam', known, true).single_bid.rate).toBeNull();
    expect(present('hp_health', known).single_bid.rate).toBeNull();
  });

  it('counts supplier shares within one office', () => {
    const award = (office: string, supplier: string, awards: number) => ({
      buyer: 'Health',
      office,
      supplier_key: supplier,
      supplier_name: supplier,
      awards,
    });
    const shares = withShares([award('A', 'x', 3), award('A', 'y', 1), award('B', 'x', 1)]);
    expect(shares.map((link) => [link.office, link.supplier_key, link.share])).toEqual([
      ['B', 'x', 1],
      ['A', 'x', 0.75],
      ['A', 'y', 0.25],
    ]);
  });
});

describe('single-bid model', () => {
  // Written by ml/tests/make_model_fixture.py from made-up tenders.
  const { model, cases } = JSON.parse(
    readFileSync(new URL('./fixtures/model.json', import.meta.url), 'utf8'),
  ) as { model: SingleBidModel; cases: { features: Features; probability: number }[] };

  it('gives the same probabilities as Python', () => {
    expect(cases.length).toBeGreaterThan(10);
    expect(new Set(cases.map((item) => item.probability.toFixed(3))).size).toBeGreaterThan(5);
    for (const { features, probability } of cases) {
      expect(runModel(model, features).probability).toBeCloseTo(probability, 9);
    }
  });

  it('has effects that add up to the prediction', () => {
    const start = model.trees.reduce((sum, tree) => sum + tree[0], 0);
    const { probability, effects } = runModel(model, cases[2]!.features);
    const logOdds = effects.reduce((sum, item) => sum + item.effect, start);
    expect(1 / (1 + Math.exp(-logOdds))).toBeCloseTo(probability, 9);
  });

  it('builds features from a form, including an unknown buyer', () => {
    const input = parse(predictBody, {
      title: '  Repair of  road ',
      buyer: 'New buyer',
      category: 'Works',
      product_category: 'Roads',
      tender_type: 'Open Tender',
      estimated_value: 1000,
      bid_validity_days: null,
      month: 3,
    });
    const features = buildFeatures(input, model);
    const { overall } = model.history;
    expect(features).toMatchObject({ title_words: 3, value_missing: 0, buyer_past_tenders: 0 });
    expect(features.log_value).toBeCloseTo(3);
    expect(features.month_sin).toBeCloseTo(1);
    expect(features.buyer_past_single_rate).toBeCloseTo(
      (overall.past_single + 1) / (overall.past + 2),
    );
  });
});

describe('passwords', () => {
  it('accepts only the right one and never stores it', async () => {
    const stored = await hashPassword('correct horse battery');
    expect(stored).not.toContain('correct');
    expect(await checkPassword('correct horse battery', stored)).toBe(true);
    expect(await checkPassword('wrong', stored)).toBe(false);
    expect(await checkPassword('', '')).toBe(false);
  });
});

describe('API documentation', () => {
  it('lists exactly the routes that exist', () => {
    interface Layer {
      route?: { path: string; methods: Record<string, boolean> };
      handle: { stack?: Layer[] };
    }
    const collect = (stack: Layer[]): string[] =>
      stack.flatMap((layer) =>
        layer.route
          ? Object.keys(layer.route.methods).map((method) => `${method} ${layer.route!.path}`)
          : collect(layer.handle.stack ?? []),
      );
    const app = createApp({ corsOrigin: 'http://localhost:5173' });
    const real = collect((app.router as Router).stack as unknown as Layer[])
      .filter((route) => !route.includes('openapi.json'))
      .map((route) => route.replace(/:(\w+)/g, '{$1}'));
    expect(real.sort()).toEqual(routes.map(({ method, path }) => `${method} ${path}`).sort());
  });

  it('marks required and optional inputs', () => {
    const { parameters } = openApiDocument().paths['/tenders']!.get as {
      parameters: { name: string; required: boolean }[];
    };
    const required = parameters.filter((item) => item.required).map((item) => item.name);
    expect(required).toEqual(['source']);
  });
});
