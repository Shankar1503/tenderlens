"""Single-bid rate per buyer, adjusted so that tiny samples do not top the ranking."""

import numpy as np
import pandas as pd


def fit_prior(single: pd.Series, total: pd.Series) -> tuple[float, float]:
    """Beta prior (a, b) from the spread of buyer rates, by the method of moments."""
    mean = float(single.sum() / total.sum())
    rate = single / total
    observed = float((total * (rate - mean) ** 2).sum() / total.sum())
    # Part of the spread is only chance. What is left is real difference between buyers.
    chance = mean * (1 - mean) * len(total) / float(total.sum())
    between = max(observed - chance, 1e-6)
    strength = max(mean * (1 - mean) / between - 1, 1.0)
    return mean * strength, (1 - mean) * strength


def buyer_rates(tenders: pd.DataFrame, seed: int = 0) -> pd.DataFrame:
    """Raw and adjusted rates with a 95% interval, highest adjusted rate first."""
    known = tenders[tenders["bid_count"] > 0]
    grouped = known["bid_count"].eq(1).groupby(known["buyer"])
    table = pd.DataFrame({"tenders": grouped.size(), "single": grouped.sum()})
    a, b = fit_prior(table["single"], table["tenders"])
    post_a = a + table["single"].to_numpy()
    post_b = b + (table["tenders"] - table["single"]).to_numpy()
    table["raw_rate"] = table["single"] / table["tenders"]
    table["adjusted_rate"] = post_a / (post_a + post_b)
    draws = np.random.default_rng(seed).beta(post_a, post_b, size=(20_000, len(table)))
    table["low"], table["high"] = np.quantile(draws, [0.025, 0.975], axis=0)
    return table.sort_values("adjusted_rate", ascending=False).reset_index()
