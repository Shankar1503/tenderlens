"""Isolation Forest: finds unusual combinations of ordinary-looking values.

There are no true labels, so the check with made-up anomalies is a sanity check, not accuracy.
"""

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest
from sklearn.metrics import roc_auc_score

SEED = 0


def anomaly_features(tenders: pd.DataFrame) -> pd.DataFrame:
    value = np.log10(tenders["estimated_value"])
    typical = value.groupby(tenders["product_category"]).transform("median")
    published = tenders["published_at"].dt
    frame = pd.DataFrame(
        {
            "log_value": value,
            "value_against_product": value - typical,
            "log_window": np.log1p(tenders["bidding_window_days"]),
            "validity_days": tenders["bid_validity_days"].astype(float),
            "log_bids": np.log1p(tenders["bid_count"]),
            "publish_hour": published.hour + published.minute / 60,
            "publish_weekday": published.day_of_week.astype(float),
        }
    )
    # A missing value is set to the median, so that missing data never looks unusual.
    return frame.fillna(frame.median())


def fit_forest(features: pd.DataFrame) -> IsolationForest:
    sample = min(1024, len(features))
    return IsolationForest(n_estimators=300, max_samples=sample, random_state=SEED).fit(features)


def percentile(forest: IsolationForest, features: pd.DataFrame) -> pd.Series:
    """0 is the most ordinary tender, 1 the most unusual."""
    raw = pd.Series(-forest.score_samples(features), index=features.index)
    return raw.rank(pct=True)


def sanity_check(tenders: pd.DataFrame, count: int = 300) -> dict[str, float]:
    """Give some tenders a value and window from the far ends of the data, then look for them."""
    features = anomaly_features(tenders)
    rng = np.random.default_rng(SEED)
    chosen = rng.choice(len(features), count, replace=False)
    changed = features.copy()
    for column in ("value_against_product", "log_window"):
        low, high = features[column].quantile([0.01, 0.99])
        values = changed[column].to_numpy(copy=True)
        values[chosen] = rng.choice([low, high], count)
        changed[column] = values
    is_fake = np.zeros(len(features))
    is_fake[chosen] = 1
    score = percentile(fit_forest(changed), changed)
    return {
        "made_up_anomalies": count,
        "found_in_top_5pct": round(float((score[is_fake == 1] > 0.95).mean()), 3),
        "expected_by_chance": 0.05,
        "roc_auc": round(float(roc_auc_score(is_fake, score)), 3),
    }
