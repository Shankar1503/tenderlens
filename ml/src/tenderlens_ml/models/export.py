"""Turn the fitted single-bid model into plain data, so the Node API can run it without Python.

The API follows the same steps: encode the categories, scale the numbers, walk down each tree,
add up the leaves. A shared test file checks that both sides give the same answers.
"""

from typing import Any

import numpy as np
import pandas as pd
from sklearn.pipeline import Pipeline

from tenderlens_ml.features.publication import (
    CATEGORICAL,
    NUMERIC,
    PRIOR_STRENGTH,
    month_position,
)

Node = list[Any]


def compact(node: dict[str, Any]) -> Node:
    """A leaf is [value]. A split is [value, column, threshold, left, right]."""
    if "leaf_value" in node:
        return [node["leaf_value"]]
    if node["decision_type"] != "<=":
        raise ValueError("only numeric splits are supported")
    children = [compact(node["left_child"]), compact(node["right_child"])]
    return [node["internal_value"], node["split_feature"], node["threshold"], *children]


def encoders(prepare: Any) -> list[dict[str, Any]]:
    """For each category, the model column of every known name and of all other names."""
    encoder = prepare.named_transformers_["cat"]
    result, column = [], 0
    for i, feature in enumerate(CATEGORICAL):
        rare = encoder.infrequent_categories_[i]
        rare_names = set() if rare is None else set(rare)
        common = [str(c) for c in encoder.categories_[i] if c not in rare_names]
        names = [{"name": name, "column": column + k} for k, name in enumerate(common)]
        column += len(common)
        other = column if rare_names else None
        column += 1 if rare_names else 0
        result.append({"feature": feature, "names": names, "other_column": other})
    return result


def history(tenders: pd.DataFrame) -> dict[str, Any]:
    """Known outcomes so far. The API uses them for a buyer's past single-bid rate."""
    known = tenders[tenders["bid_count"] > 0]
    single = known["bid_count"].eq(1)

    def by(column: str) -> list[dict[str, Any]]:
        table = single.groupby(known[column]).agg(["size", "sum"])
        return [
            {"name": str(name), "past": int(past), "past_single": int(one)}
            for name, past, one in table.itertuples()
        ]

    return {
        "overall": {"past": len(known), "past_single": int(single.sum())},
        "buyer": by("buyer"),
        "product_category": by("product_category"),
        "prior_strength": PRIOR_STRENGTH,
    }


def months() -> list[dict[str, float]]:
    """The exact month values used in training.

    May and July have the same cosine except in the last digit, and the trees split on that
    digit. Another language may round it differently, so the API must not recalculate it.
    """
    number = pd.Series(range(1, 13))
    sin, cos = month_position(number)
    return [
        {"month": m, "sin": float(s), "cos": float(c)}
        for m, s, c in zip(number, sin, cos, strict=True)
    ]


def export_model(model: Pipeline, tenders: pd.DataFrame) -> dict[str, Any]:
    prepare = model.named_steps["prepare"]
    booster = model.named_steps["model"].booster_
    impute, scale = (step for _, step in prepare.named_transformers_["num"].steps)
    categories = encoders(prepare)
    first_numeric = len(prepare.get_feature_names_out()) - len(NUMERIC)
    numbers = zip(NUMERIC, impute.statistics_, scale.mean_, scale.scale_, strict=True)
    return {
        "categories": categories,
        "numbers": [
            {
                "feature": name,
                "column": first_numeric + i,
                "median": float(median),
                "mean": float(mean),
                "scale": float(spread),
            }
            for i, (name, median, mean, spread) in enumerate(numbers)
        ],
        "trees": [compact(t["tree_structure"]) for t in booster.dump_model()["tree_info"]],
        "months": months(),
        "history": history(tenders),
    }


def score_scale(probabilities: pd.Series) -> list[float]:
    """The 0th to 100th percentiles, to say how a prediction compares with real tenders."""
    return [round(float(v), 5) for v in np.quantile(probabilities, np.linspace(0, 1, 101))]


def model_document(
    model: Pipeline, tenders: pd.DataFrame, predictions: pd.DataFrame, year: int
) -> dict[str, Any]:
    """The exported model, with real results from `year` to put a prediction in context."""
    known = tenders.loc[
        tenders["fiscal_year"].eq(year) & (tenders["bid_count"] > 0), ["tender_id", "bid_count"]
    ].merge(predictions, on="tender_id")
    return {
        "_id": "single_bid",
        "compared_with": {
            "fiscal_year": year,
            "tenders": len(known),
            "single_bid_rate": round(float(known["bid_count"].eq(1).mean()), 4),
            "percentiles": score_scale(known["single_bid_probability"]),
        },
        **export_model(model, tenders),
    }
