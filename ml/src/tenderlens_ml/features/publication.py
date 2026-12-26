"""Features known on the day a tender is published, and nothing recorded later.

The bidding window is left out on purpose. The data holds the final deadline, and 22% of
Assam tenders had a date change after publication, sometimes because few bids had arrived.
"""

import numpy as np
import pandas as pd

CATEGORICAL = ["category", "product_category", "tender_type", "buyer"]
NUMERIC = [
    "log_value",
    "value_missing",
    "bid_validity_days",
    "month_sin",
    "month_cos",
    "title_words",
    "buyer_past_tenders",
    "buyer_past_single_rate",
    "product_past_single_rate",
]
FEATURES = CATEGORICAL + NUMERIC

# Recorded after publication. A test fails if one of these can influence a feature.
POST_PUBLICATION = [
    "bid_count",
    "bid_count_source",
    "status",
    "stage",
    "bid_deadline",
    "bid_opening_at",
    "bidding_window_days",
    "quality_issues",
]

PRIOR_STRENGTH = 20  # a group with 20 past tenders is trusted as much as the overall rate


def past_outcomes(tenders: pd.DataFrame, group: str | None) -> pd.DataFrame:
    """Past tenders and past single bids in the same group, for each tender.

    A tender counts as past only if its bids were opened before this one was published.
    """
    known = tenders[tenders["bid_count"] > 0]
    events = pd.DataFrame(
        {
            "when": known["bid_opening_at"],
            "group": known[group] if group else "all",
            "single": known["bid_count"].eq(1).astype(float),
        }
    ).sort_values("when", kind="stable")
    events["past"] = events.groupby("group").cumcount() + 1.0
    events["past_single"] = events.groupby("group")["single"].cumsum()
    asked = pd.DataFrame(
        {"when": tenders["published_at"], "group": tenders[group] if group else "all"}
    )
    asked["row"] = np.arange(len(asked))
    joined = pd.merge_asof(
        asked.sort_values("when", kind="stable"),
        events[["when", "group", "past", "past_single"]],
        on="when",
        by="group",
        allow_exact_matches=False,
    ).sort_values("row")
    result = joined[["past", "past_single"]].fillna(0.0)
    result.index = tenders.index
    return result


def past_rate(tenders: pd.DataFrame, group: str) -> tuple[pd.Series, pd.Series]:
    """Number of past tenders, and past single-bid rate pulled towards the overall rate."""
    own, everyone = past_outcomes(tenders, group), past_outcomes(tenders, None)
    # Before any outcome is known, assume a rate of 0.5 from two imaginary tenders.
    overall = (everyone["past_single"] + 1) / (everyone["past"] + 2)
    rate = (own["past_single"] + PRIOR_STRENGTH * overall) / (own["past"] + PRIOR_STRENGTH)
    return own["past"], rate


def month_position(month: pd.Series) -> tuple[pd.Series, pd.Series]:
    """Month as a point on a circle, so that December is next to January."""
    angle = 2 * np.pi * month / 12
    return np.sin(angle), np.cos(angle)


def build_features(tenders: pd.DataFrame) -> pd.DataFrame:
    """One row of features per tender, in the same order."""
    value = tenders["estimated_value"]
    month = tenders["published_at"].dt.month
    buyer_past, buyer_rate = past_rate(tenders, "buyer")
    _, product_rate = past_rate(tenders, "product_category")
    features = tenders[CATEGORICAL].astype("object").copy()
    features["log_value"] = np.log10(value)
    features["value_missing"] = value.isna().astype(float)
    features["bid_validity_days"] = tenders["bid_validity_days"].astype(float)
    features["month_sin"], features["month_cos"] = month_position(month)
    features["title_words"] = tenders["title"].str.split().map(len).astype(float)
    features["buyer_past_tenders"] = np.log1p(buyer_past)
    features["buyer_past_single_rate"] = buyer_rate
    features["product_past_single_rate"] = product_rate
    return features[FEATURES]
