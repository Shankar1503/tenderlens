"""Run the rules on both sources and save the results.

Run from ml/:  uv run python -m tenderlens_ml.rules.run
Writes data/processed/flags.jsonl, data/processed/buyer_rates.csv and docs/rules-summary.json.
"""

import json

import pandas as pd

from tenderlens_ml.ingest.load import prepare
from tenderlens_ml.paths import PROCESSED_DIR, PROJECT_ROOT
from tenderlens_ml.rules.buyer_rates import buyer_rates
from tenderlens_ml.rules.engine import load_config, run_rules

SUMMARY = PROJECT_ROOT / "docs/rules-summary.json"
LAST_COMPLETE_YEAR = 2020  # bid counts after FY2020 are incomplete, see docs/data-report.md


def summarise(flags: pd.DataFrame) -> dict[str, object]:
    summary: dict[str, object] = {}
    for source, group in flags.groupby("source"):
        flagged = group[group["result"] == "flagged"]
        per_tender = flagged.groupby("tender_id").size()
        summary[str(source)] = {
            "tenders": int(group["tender_id"].nunique()),
            "tenders_with_a_flag": len(per_tender),
            "flags_per_flagged_tender": {
                str(k): int(v) for k, v in per_tender.value_counts().sort_index().items()
            },
            "rules": {
                str(rule): {str(k): int(v) for k, v in rows["result"].value_counts().items()}
                for rule, rows in group.groupby("rule_id")
            },
        }
    return summary


def main() -> None:
    config = load_config()
    cleaned = prepare()
    awards = cleaned["awards_hp_health"].rows
    assam = cleaned["tenders_assam"].rows
    flags = pd.concat(
        [
            run_rules(assam, awards.iloc[:0], config),
            run_rules(cleaned["tenders_hp_health"].rows, awards, config),
        ],
        ignore_index=True,
    )
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    flags.to_json(PROCESSED_DIR / "flags.jsonl", orient="records", lines=True, force_ascii=False)
    comparable = assam[assam["fiscal_year"] <= LAST_COMPLETE_YEAR]
    buyer_rates(comparable).to_csv(PROCESSED_DIR / "buyer_rates.csv", index=False)
    text = json.dumps(summarise(flags), indent=2) + "\n"
    SUMMARY.write_text(text, encoding="utf-8", newline="\n")
    print(text)


if __name__ == "__main__":
    main()
