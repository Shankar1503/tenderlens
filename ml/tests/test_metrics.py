import numpy as np
import pandas as pd

from tenderlens_ml.evaluate.metrics import (
    METRICS,
    calibration,
    compare_pr_auc,
    precision_at_top,
    resample_weights,
)


def test_precision_at_top_uses_the_highest_scores() -> None:
    y = np.array([1.0] * 5 + [0.0] * 95)
    p = np.linspace(1, 0, 100)
    assert precision_at_top(y, p, np.ones(100)) == 1
    assert precision_at_top(y, -p, np.ones(100)) == 0


def test_weights_match_repeating_rows() -> None:
    rng = np.random.default_rng(1)
    y, p = (rng.random(200) < 0.2).astype(float), rng.random(200)
    w = rng.integers(0, 3, 200).astype(float)
    repeat = w.astype(int)
    for name, metric in METRICS.items():
        full = metric(np.repeat(y, repeat), np.repeat(p, repeat), np.ones(repeat.sum()))
        assert np.isclose(metric(y, p, w), full), name


def test_lots_of_one_notice_are_resampled_together() -> None:
    groups = pd.Series(["a", "a", "b", "c", "c", "c"])
    for w in resample_weights(groups, 20):
        assert w[0] == w[1]
        assert w[3] == w[4] == w[5]


def test_a_better_model_is_clearly_better() -> None:
    rng = np.random.default_rng(0)
    y = (rng.random(1000) < 0.2).astype(float)
    groups = pd.Series(np.arange(1000))
    result = compare_pr_auc(y, rng.random(1000), y + rng.random(1000), groups, rounds=50)
    assert isinstance(result["ci95"], list)
    assert result["ci95"][0] > 0


def test_calibration_groups_are_equal_and_ordered() -> None:
    table = calibration(np.zeros(100), np.linspace(0, 1, 100))
    assert [row["tenders"] for row in table] == [10] * 10
    assert table[0]["predicted"] < table[-1]["predicted"]
