import { ApiError } from '../core/errors.js';
import { models, type PastOutcomes, type SingleBidModel, type TreeNode } from '../db/models.js';
import type { PredictInput } from '../schemas/inputs.js';
import { perRun } from './cache.js';

export type Features = Record<string, string | number | null>;

/** Share of single bids so far, pulled towards the overall rate when there are few tenders. */
function pastRate(own: PastOutcomes | undefined, model: SingleBidModel): number {
  const { overall, prior_strength } = model.history;
  const base = (overall.past_single + 1) / (overall.past + 2);
  return ((own?.past_single ?? 0) + prior_strength * base) / ((own?.past ?? 0) + prior_strength);
}

/** The same steps as features/publication.py. The history is everything known in the data. */
export function buildFeatures(input: PredictInput, model: SingleBidModel): Features {
  const buyer = model.history.buyer.find((item) => item.name === input.buyer);
  const product = model.history.product_category.find(
    (item) => item.name === input.product_category,
  );
  // Not recalculated here: the trees depend on the last digit of these values.
  const month = model.months.find((item) => item.month === input.month)!;
  return {
    category: input.category,
    product_category: input.product_category,
    tender_type: input.tender_type,
    buyer: input.buyer,
    log_value: input.estimated_value === null ? null : Math.log10(input.estimated_value),
    value_missing: input.estimated_value === null ? 1 : 0,
    bid_validity_days: input.bid_validity_days,
    month_sin: month.sin,
    month_cos: month.cos,
    title_words: input.title.trim().split(/\s+/).length,
    buyer_past_tenders: Math.log1p(buyer?.past ?? 0),
    buyer_past_single_rate: pastRate(buyer, model),
    product_past_single_rate: pastRate(product, model),
  };
}

/**
 * Walks down every tree. Each step moves the running value, and that move belongs to the feature
 * that was tested. So the effects always add up to the prediction.
 */
export function runModel(model: SingleBidModel, features: Features) {
  const values = new Map<number, number>();
  const owner = new Map<number, string>();
  for (const { feature, names, other_column } of model.categories) {
    for (const { column } of names) owner.set(column, feature);
    if (other_column !== null) owner.set(other_column, feature);
    const column = names.find((item) => item.name === features[feature])?.column ?? other_column;
    if (column !== null) values.set(column, 1);
  }
  for (const { feature, column, median, mean, scale } of model.numbers) {
    owner.set(column, feature);
    values.set(column, (Number(features[feature] ?? median) - mean) / scale);
  }

  let logOdds = 0;
  const effects = new Map<string, number>();
  for (const tree of model.trees) {
    let node: TreeNode = tree;
    while (node.length > 1) {
      const [value, column, threshold, left, right] = node as Exclude<TreeNode, [number]>;
      node = (values.get(column) ?? 0) <= threshold ? left : right;
      const feature = owner.get(column)!;
      effects.set(feature, (effects.get(feature) ?? 0) + node[0] - value);
    }
    logOdds += node[0];
  }
  return {
    probability: 1 / (1 + Math.exp(-logOdds)),
    effects: [...effects]
      .map(([feature, effect]) => ({ feature, effect }))
      .sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect)),
  };
}

const WARNING =
  'This model is weak and its high predictions are too high. Use it as a rough guide. ' +
  'The effects explain the model, not the cause, and one bid is not evidence of wrongdoing.';

export async function predictSingleBid(input: PredictInput) {
  const model = await perRun('model', () => models().findOne({ _id: 'single_bid' }));
  if (!model) throw new ApiError(503, 'no_model', 'The model has not been loaded yet');
  const { probability, effects } = runModel(model, buildFeatures(input, model));
  const { percentiles, fiscal_year, single_bid_rate, tenders } = model.compared_with;
  const buyer = model.history.buyer.find((item) => item.name === input.buyer);
  return {
    probability,
    compared_with: {
      fiscal_year,
      tenders,
      single_bid_rate,
      higher_than_percent: Math.min(100, percentiles.filter((value) => value < probability).length),
    },
    main_effects: effects.slice(0, 5),
    buyer_history: buyer ? { tenders: buyer.past, single_bids: buyer.past_single } : null,
    warning: WARNING,
  };
}
