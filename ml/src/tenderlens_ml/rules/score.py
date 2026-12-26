"""Combine rule severity and the anomaly score, and test how much the weights matter."""

import copy
import tomllib
from pathlib import Path
from typing import Any

import pandas as pd

Config = dict[str, Any]
SCORE_FILE = Path(__file__).with_name("score.toml")


def load_score_config(path: Path = SCORE_FILE) -> Config:
    return tomllib.loads(path.read_text(encoding="utf-8"))


def priority_scores(flags: pd.DataFrame, anomaly: pd.Series, config: Config) -> pd.DataFrame:
    """One row per tender. `anomaly` is a percentile from 0 to 1, indexed by tender ID.

    `evidence` is the share of rule severity that could be assessed. It is reported next to
    the score, so that a low score from missing data is not mistaken for low priority.
    """
    applicable = flags[flags["result"] != "not_applicable"]
    severity = applicable["severity"].astype(float)
    by_tender = applicable["tender_id"]
    flagged = severity.where(applicable["result"] == "flagged", 0).groupby(by_tender).sum()
    assessed = severity.where(applicable["result"] != "not_assessed", 0).groupby(by_tender).sum()
    possible = severity.groupby(by_tender).sum()

    table = pd.DataFrame(index=anomaly.index)
    table["rule_part"] = (flagged / config["rules"]["full_marks"]).clip(upper=1)
    table["rule_part"] = table["rule_part"].fillna(0.0)
    start = config["anomaly"]["starts_at"]
    table["anomaly_part"] = ((anomaly - start) / (1 - start)).clip(lower=0)
    weights = config["weights"]
    table["score"] = (
        100
        * (weights["rules"] * table["rule_part"] + weights["anomaly"] * table["anomaly_part"])
        / (weights["rules"] + weights["anomaly"])
    ).round(1)
    table["evidence"] = (assessed / possible).reindex(table.index).fillna(0.0).round(2)
    return table.rename_axis("tender_id").reset_index()


def top_ids(table: pd.DataFrame, count: int = 100) -> set[str]:
    ordered = table.sort_values(
        ["score", "anomaly_part", "tender_id"], ascending=[False, False, True]
    )
    return set(ordered["tender_id"].head(count))


def sensitivity(flags: pd.DataFrame, anomaly: pd.Series, config: Config) -> dict[str, int]:
    """How many of the top 100 stay when each weight or severity moves by 20%."""
    normal = top_ids(priority_scores(flags, anomaly, config))
    result = {}
    for change in (0.8, 1.2):
        sign = f"{round(100 * (change - 1)):+d}%"
        for name in config["weights"]:
            changed = copy.deepcopy(config)
            changed["weights"][name] *= change
            kept = normal & top_ids(priority_scores(flags, anomaly, changed))
            result[f"{name} weight {sign}"] = len(kept)
        for rule in sorted(flags["rule_id"].unique()):
            severity, rows = flags["severity"].astype(float), flags["rule_id"] == rule
            moved = flags.assign(severity=severity.where(~rows, severity * change))
            kept = normal & top_ids(priority_scores(moved, anomaly, config))
            result[f"{rule} severity {sign}"] = len(kept)
    return result
