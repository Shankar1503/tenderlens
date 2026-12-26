import numpy as np
import pandas as pd
import pytest
from test_models import many_tenders

from tenderlens_ml.features.publication import CATEGORICAL, NUMERIC, build_features
from tenderlens_ml.ingest.load import attach
from tenderlens_ml.ingest.results import combine
from tenderlens_ml.models.export import export_model, months, score_scale
from tenderlens_ml.models.single_bid import boosted
from tenderlens_ml.models.train import dataset, fit, predict

SCORES = pd.DataFrame(
    {
        "tender_id": ["a", "b"],
        "score": [35.0, 0.0],
        "rule_part": [0.5, 0.0],
        "anomaly_part": [0.0, 0.0],
        "evidence": [1.0, 0.5],
        "anomaly_percentile": [0.2, 0.3],
    }
)
FLAGS = pd.DataFrame(
    {
        "tender_id": ["a", "b"],
        "rule_id": ["R1", "R1"],
        "result": ["flagged", "not_assessed"],
        "reason": [np.nan, "bid_count is not recorded"],
        "explanation": ["One bid.", np.nan],
        "peer_group": [np.nan, np.nan],
        "peer_size": [40.0, np.nan],
        "severity": [3, 3],
    }
)
SIMILAR = pd.DataFrame({"tender_id": ["a"], "similar_id": ["b"], "similarity": [0.5]})
PREDICTIONS = pd.DataFrame(
    {"tender_id": ["a"], "single_bid_probability": [0.1], "main_effects": [{"buyer": 0.2}]}
)


def test_results_are_grouped_by_tender_and_missing_is_none() -> None:
    result = combine(FLAGS, SCORES, SIMILAR, PREDICTIONS)
    assert result["a"]["flags"] == ["R1"]
    assert result["a"]["main_effects"] == [{"feature": "buyer", "effect": 0.2}]
    assert result["b"]["flags"] == []
    assert result["b"]["checks"][0]["reason"] == "bid_count is not recorded"
    assert result["b"]["checks"][0]["peer_size"] is None
    assert result["b"]["single_bid_probability"] is None


def test_every_tender_needs_results() -> None:
    result = combine(FLAGS, SCORES, SIMILAR, PREDICTIONS)
    assert attach([{"_id": "a"}], result)[0]["score"] == 35
    with pytest.raises(ValueError, match="1 tenders have no results"):
        attach([{"_id": "a"}, {"_id": "new"}], result)


def test_exported_model_gives_the_same_answers() -> None:
    tenders = many_tenders()
    model = fit(boosted(7, 20), dataset(tenders))
    data = export_model(model, tenders)
    features = build_features(tenders).head(50)
    for (_, row), expected in zip(features.iterrows(), predict(model, features), strict=True):
        columns: dict[int, float] = {}
        for category, name in zip(data["categories"], CATEGORICAL, strict=True):
            known = {n["name"]: n["column"] for n in category["names"]}
            columns[known.get(row[name], category["other_column"])] = 1.0
        for number, name in zip(data["numbers"], NUMERIC, strict=True):
            columns[number["column"]] = (row[name] - number["mean"]) / number["scale"]
        total = 0.0
        for node in data["trees"]:
            while len(node) > 1:
                node = node[3] if columns.get(node[1], 0.0) <= node[2] else node[4]
            total += node[0]
        assert np.isclose(1 / (1 + np.exp(-total)), expected)


def test_exported_months_are_exactly_the_training_values() -> None:
    features = build_features(many_tenders())
    used = set(zip(features["month_sin"], features["month_cos"], strict=True))
    assert used == {(m["sin"], m["cos"]) for m in months()}


def test_score_scale_is_ordered() -> None:
    scale = score_scale(pd.Series([0.3, 0.1, 0.2]))
    assert len(scale) == 101
    assert scale == sorted(scale)
