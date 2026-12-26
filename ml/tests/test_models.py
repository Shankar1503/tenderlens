import numpy as np
import pandas as pd
import pytest
from test_features import make_tenders

from tenderlens_ml.evaluate.explain import original_name, shap_values
from tenderlens_ml.features.publication import FEATURES
from tenderlens_ml.models.anomaly import anomaly_features, fit_forest, percentile, sanity_check
from tenderlens_ml.models.similar import most_similar, pairs_to_label
from tenderlens_ml.models.single_bid import boosted
from tenderlens_ml.models.train import dataset, fit, predict
from tenderlens_ml.rules.score import load_score_config, priority_scores, sensitivity


def many_tenders(n: int = 600) -> pd.DataFrame:
    tenders = make_tenders(n)
    rng = np.random.default_rng(0)
    tenders["tender_id"] = [f"2018_X_{i}_1" for i in range(n)]
    tenders["fiscal_year"] = 2018
    tenders["estimated_value"] = 10 ** rng.normal(6, 0.3, n)
    tenders["bidding_window_days"] = rng.normal(15, 3, n)
    return tenders


def test_effects_add_up_to_the_prediction() -> None:
    data = dataset(many_tenders())
    model = fit(boosted(7, 20), data)
    effects, start = shap_values(model, data)
    log_odds = effects.sum(axis=1).to_numpy() + start
    assert list(effects.columns) == FEATURES
    assert np.allclose(1 / (1 + np.exp(-log_odds)), predict(model, data))


def test_encoded_columns_map_back_to_their_feature() -> None:
    assert original_name("cat__buyer_PWD") == "buyer"
    assert original_name("cat__product_category_Roads") == "product_category"
    assert original_name("num__buyer_past_tenders") == "buyer_past_tenders"


def test_anomaly_model_finds_an_extreme_tender_but_not_missing_data() -> None:
    tenders = many_tenders()
    tenders.loc[0, ["estimated_value", "bidding_window_days"]] = [1e11, 200.0]
    tenders.loc[1, ["estimated_value", "bidding_window_days", "bid_count"]] = np.nan
    features = anomaly_features(tenders)
    score = percentile(fit_forest(features), features)
    assert score[0] == 1
    assert score[1] < 0.9
    assert sanity_check(tenders, count=20)["roc_auc"] > 0.7


def test_similar_titles_come_first() -> None:
    titles = ["repair bridge north", "repair bridge south", "supply school desks"]
    tenders = pd.DataFrame({"tender_id": ["a", "b", "c"], "title": titles})
    result = most_similar(tenders, top=1, floor=0.1)
    assert result.set_index("tender_id")["similar_id"].to_dict() == {"a": "b", "b": "a"}


def test_label_sheet_hides_the_scores() -> None:
    words = np.random.default_rng(0).integers(0, 40, (7000, 5))
    names = [f"word{chr(97 + w // 26)}{chr(97 + w % 26)}" for w in range(40)]
    titles = ["BR-1000/LAC-93/108"]
    titles += [f"{i} " + " ".join(names[w] for w in row) for i, row in enumerate(words)]
    sheet, key = pairs_to_label(pd.DataFrame({"title": titles}), count=20)
    assert list(sheet.columns) == ["pair_id", "title_a", "title_b", "similar"]
    assert len(sheet) == len(key) == 20
    assert not sheet["title_a"].str.startswith("BR-").any()


FLAGS = pd.DataFrame(
    [
        ("a", "R1", "flagged", 3),
        ("a", "R2", "flagged", 3),
        ("b", "R1", "clear", 3),
        ("b", "R2", "not_assessed", 3),
        ("c", "R1", "not_applicable", 3),
        ("c", "R2", "clear", 3),
    ],
    columns=["tender_id", "rule_id", "result", "severity"],
)


def test_priority_score_and_evidence() -> None:
    unusual = pd.Series({"a": 1.0, "b": 0.95, "c": 0.5})
    table = priority_scores(FLAGS, unusual, load_score_config()).set_index("tender_id")
    assert table["score"].to_dict() == pytest.approx({"a": 100, "b": 15, "c": 0})
    assert table["evidence"].to_dict() == {"a": 1, "b": 0.5, "c": 1}


def test_sensitivity_covers_every_weight() -> None:
    result = sensitivity(FLAGS, pd.Series({"a": 1.0, "b": 0.95, "c": 0.5}), load_score_config())
    assert len(result) == 2 * (2 + 2)
    assert all(kept == 3 for kept in result.values())
