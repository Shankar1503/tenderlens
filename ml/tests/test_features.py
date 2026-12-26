"""These tests fail if anything recorded after publication reaches the model."""

import numpy as np
import pandas as pd

from tenderlens_ml.features.publication import FEATURES, POST_PUBLICATION, build_features


def make_tenders(n: int = 60) -> pd.DataFrame:
    published = pd.date_range("2018-01-01", periods=n, freq="5D", tz="Asia/Kolkata")
    return pd.DataFrame(
        {
            "category": "Works",
            "product_category": np.where(np.arange(n) % 2, "Roads", "Bridges"),
            "tender_type": "Open Tender",
            "buyer": np.where(np.arange(n) % 3, "A", "B"),
            "title": "Repair of road",
            "estimated_value": 1e6,
            "bid_validity_days": 180,
            "published_at": published,
            "bid_deadline": published + pd.Timedelta(days=10),
            "bid_opening_at": published + pd.Timedelta(days=12),
            "bidding_window_days": 10.0,
            "bid_count": 1.0 + np.arange(n) % 4,
            "bid_count_source": "publisher_count",
            "status": "Completed",
            "stage": "AOC",
            "quality_issues": [[] for _ in range(n)],
        }
    )


def test_no_post_publication_field_is_a_feature() -> None:
    assert not set(FEATURES) & set(POST_PUBLICATION)


def test_a_tenders_own_outcome_cannot_change_its_features() -> None:
    tenders = make_tenders()
    last = tenders.index[-1]
    changed = tenders.copy()
    changed.loc[last, "bid_count"] = 99.0
    changed.loc[last, "bidding_window_days"] = 1.0
    changed.loc[last, ["status", "stage", "bid_count_source"]] = "changed"
    changed.loc[last, ["bid_deadline", "bid_opening_at"]] = pd.Timestamp(
        "2030-01-01", tz="Asia/Kolkata"
    )
    pd.testing.assert_series_equal(
        build_features(tenders).loc[last], build_features(changed).loc[last]
    )


def test_later_outcomes_cannot_change_earlier_features() -> None:
    tenders = make_tenders()
    changed = tenders.copy()
    changed.loc[30:, "bid_count"] = 1.0
    # Tender 30 opens after tender 32 is published, so rows up to 32 cannot know about it.
    pd.testing.assert_frame_equal(
        build_features(tenders).loc[:32], build_features(changed).loc[:32]
    )
    assert not build_features(tenders).loc[40:].equals(build_features(changed).loc[40:])


def test_history_counts_only_opened_tenders() -> None:
    features = build_features(make_tenders())
    past = np.expm1(features["buyer_past_tenders"]).round()
    # Published every 5 days and opened after 12, so tender 3 can see tender 0 only.
    assert past.loc[[0, 1, 2, 3]].tolist() == [0, 0, 0, 1]
