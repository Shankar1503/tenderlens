"""Metrics for a rare outcome, with intervals that respect groups of related tenders."""

from collections.abc import Callable

import numpy as np
import pandas as pd
from numpy.typing import NDArray
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score

Array = NDArray[np.float64]
Metric = Callable[[Array, Array, Array], float]


def precision_at_top(y: Array, p: Array, weight: Array, share: float = 0.05) -> float:
    """Share of single bids among the highest-scored 5% of tenders."""
    order = np.argsort(-p, kind="stable")
    w = weight[order]
    before = np.cumsum(w) - w
    taken = np.clip(share * w.sum() - before, 0, w)
    return float((taken * y[order]).sum() / taken.sum())


METRICS: dict[str, Metric] = {
    "pr_auc": lambda y, p, w: float(average_precision_score(y, p, sample_weight=w)),
    "roc_auc": lambda y, p, w: float(roc_auc_score(y, p, sample_weight=w)),
    "brier": lambda y, p, w: float(brier_score_loss(y, p, sample_weight=w)),
    "precision_top_5pct": precision_at_top,
}


def resample_weights(groups: pd.Series, rounds: int, seed: int = 0) -> list[Array]:
    """Bootstrap whole notices, because lots of one notice tend to have the same outcome."""
    codes, names = pd.factorize(groups)
    rng = np.random.default_rng(seed)
    n = len(names)
    return [
        np.bincount(rng.integers(0, n, n), minlength=n)[codes].astype(float) for _ in range(rounds)
    ]


def interval(values: list[float]) -> list[float]:
    return [round(float(v), 4) for v in np.quantile(values, [0.025, 0.975])]


def evaluate(y: Array, p: Array, groups: pd.Series, rounds: int = 500) -> dict[str, object]:
    ones = np.ones(len(y))
    weights = resample_weights(groups, rounds)
    result: dict[str, object] = {
        "tenders": len(y),
        "single_bid": int(y.sum()),
        "base_rate": round(float(y.mean()), 4),
    }
    for name, metric in METRICS.items():
        result[name] = {
            "value": round(metric(y, p, ones), 4),
            "ci95": interval([metric(y, p, w) for w in weights]),
        }
    return result


def compare_pr_auc(
    y: Array, first: Array, second: Array, groups: pd.Series, rounds: int = 500
) -> dict[str, object]:
    """PR-AUC of `second` minus `first`, on the same resamples."""
    metric = METRICS["pr_auc"]
    ones = np.ones(len(y))
    weights = resample_weights(groups, rounds)
    return {
        "difference": round(metric(y, second, ones) - metric(y, first, ones), 4),
        "ci95": interval([metric(y, second, w) - metric(y, first, w) for w in weights]),
    }


def calibration(y: Array, p: Array, bins: int = 10) -> list[dict[str, float]]:
    """Predicted and actual rates in ten equal-sized groups, lowest predictions first."""
    table = pd.DataFrame({"y": y, "p": p})
    table["bin"] = pd.qcut(table["p"].rank(method="first"), bins, labels=False)
    grouped = table.groupby("bin").agg(p=("p", "mean"), y=("y", "mean"), n=("y", "size"))
    return [
        {"predicted": round(r["p"], 4), "actual": round(r["y"], 4), "tenders": int(r["n"])}
        for r in grouped.to_dict("records")
    ]
