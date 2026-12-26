"""Anomaly scores, similar titles and the priority score. Run tenderlens_ml.rules.run first.

Run from ml/:  uv run python -m tenderlens_ml.models.run_unsupervised
"""

import json
from typing import Any

import pandas as pd

from tenderlens_ml.ingest.load import prepare
from tenderlens_ml.models.anomaly import anomaly_features, fit_forest, percentile, sanity_check
from tenderlens_ml.models.similar import most_similar, pairs_to_label
from tenderlens_ml.paths import DATA_DIR, PROCESSED_DIR, PROJECT_ROOT
from tenderlens_ml.rules.score import load_score_config, priority_scores, sensitivity

REPORT = PROJECT_ROOT / "docs/score-results.json"
QUANTILES = (50, 90, 95, 99, 100)
LABEL_SHEET = DATA_DIR / "labels/title_pairs.csv"


def main() -> None:
    config = load_score_config()
    flags = pd.read_json(PROCESSED_DIR / "flags.jsonl", lines=True)
    cleaned = prepare()
    report: dict[str, Any] = {}
    scores, similar = [], []
    for source, name in (("assam", "tenders_assam"), ("hp_health", "tenders_hp_health")):
        tenders = cleaned[name].rows
        features = anomaly_features(tenders)
        unusual = percentile(fit_forest(features), features)
        unusual.index = pd.Index(tenders["tender_id"])
        own_flags = flags[flags["source"] == source]
        table = priority_scores(own_flags, unusual, config)
        table["source"] = source
        table["anomaly_percentile"] = unusual.to_numpy().round(4)
        scores.append(table)
        similar.append(most_similar(tenders).assign(source=source))
        report[source] = {
            "sanity_check": sanity_check(tenders),
            "score_quantiles": {
                f"p{q}": round(float(table["score"].quantile(q / 100)), 1) for q in QUANTILES
            },
            "score_above_zero": int((table["score"] > 0).sum()),
            "evidence_below_half": int((table["evidence"] < 0.5).sum()),
            "top_100_kept": sensitivity(own_flags, unusual, config),
        }
        if source == "assam":
            top = table.nlargest(50, "anomaly_percentile")[["tender_id", "anomaly_percentile"]]
            columns = ["tender_id", "title", "estimated_value", "bidding_window_days", "bid_count"]
            review = top.merge(tenders[columns], on="tender_id").assign(worth_a_look="", note="")
            review.to_csv(PROCESSED_DIR / "anomaly_top50.csv", index=False, encoding="utf-8-sig")
            sheet, key = pairs_to_label(tenders)
            if not LABEL_SHEET.exists():  # never overwrite labels a person has filled in
                LABEL_SHEET.parent.mkdir(parents=True, exist_ok=True)
                sheet.to_csv(LABEL_SHEET, index=False, encoding="utf-8-sig")
            key.to_csv(PROCESSED_DIR / "title_pair_scores.csv", index=False)
    pd.concat(scores).to_csv(PROCESSED_DIR / "scores.csv", index=False)
    pd.concat(similar).to_csv(PROCESSED_DIR / "similar.csv", index=False)
    REPORT.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps(report, indent=1))


if __name__ == "__main__":
    main()
