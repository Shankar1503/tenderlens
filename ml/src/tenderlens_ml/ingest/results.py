"""Read the saved flags, scores and predictions, ready to be loaded with the tenders.

They are stored inside each tender document, so the site needs one query to filter, sort and
show tenders by score. Only saved files are read, so loading needs no machine learning library.
"""

import json
from typing import Any

import pandas as pd

from tenderlens_ml.paths import PROCESSED_DIR

Document = dict[str, Any]
MODEL_JSON = "single_bid_model.json"
FILES = (
    "flags.jsonl",
    "scores.csv",
    "similar.csv",
    "predictions.jsonl",
    "buyer_rates.csv",
    MODEL_JSON,
)


def missing_files() -> list[str]:
    return [name for name in FILES if not (PROCESSED_DIR / name).exists()]


def combine(
    flags: pd.DataFrame, scores: pd.DataFrame, similar: pd.DataFrame, predictions: pd.DataFrame
) -> dict[str, Document]:
    """One set of results per tender ID."""
    result: dict[str, Document] = {}
    for row in scores.to_dict("records"):
        result[str(row["tender_id"])] = {
            "score": float(row["score"]),
            "score_parts": {"rules": row["rule_part"], "anomaly": row["anomaly_part"]},
            "evidence": float(row["evidence"]),
            "anomaly_percentile": float(row["anomaly_percentile"]),
            "flags": [],
            "checks": [],
            "similar": [],
            "single_bid_probability": None,
            "main_effects": None,
        }
    for row in flags.to_dict("records"):
        target = result[str(row["tender_id"])]
        check = {
            key: None if pd.isna(row[key]) else row[key]
            for key in ("rule_id", "result", "reason", "explanation", "peer_group", "peer_size")
        }
        check["severity"] = int(row["severity"])
        target["checks"].append(check)
        if row["result"] == "flagged":
            target["flags"].append(row["rule_id"])
    for row in similar.to_dict("records"):
        result[str(row["tender_id"])]["similar"].append(
            {"tender_id": row["similar_id"], "similarity": float(row["similarity"])}
        )
    for row in predictions.to_dict("records"):
        target = result[str(row["tender_id"])]
        target["single_bid_probability"] = float(row["single_bid_probability"])
        target["main_effects"] = [
            {"feature": name, "effect": effect} for name, effect in row["main_effects"].items()
        ]
    return result


def read_results() -> dict[str, Document]:
    return combine(
        pd.read_json(PROCESSED_DIR / "flags.jsonl", lines=True),
        pd.read_csv(PROCESSED_DIR / "scores.csv"),
        pd.read_csv(PROCESSED_DIR / "similar.csv"),
        pd.read_json(PROCESSED_DIR / "predictions.jsonl", lines=True),
    )


def read_buyer_rates() -> list[Document]:
    table = pd.read_csv(PROCESSED_DIR / "buyer_rates.csv")
    return [
        {"_id": row["buyer"], **{str(k): v for k, v in row.items()}}
        for row in table.to_dict("records")
    ]


def read_model() -> list[Document]:
    return [json.loads((PROCESSED_DIR / MODEL_JSON).read_text(encoding="utf-8"))]
