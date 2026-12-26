"""Measure both datasets and write docs/data-profile.json, the source for the data report.

Run from ml/:  uv run python -m tenderlens_ml.validate.profile
"""

import json
from typing import Any

import pandas as pd

from tenderlens_ml.ingest import assam, hp_health
from tenderlens_ml.paths import PROJECT_ROOT

OUTPUT = PROJECT_ROOT / "docs/data-profile.json"


def counts(series: pd.Series, top: int = 10) -> dict[str, int]:
    return {str(k): int(v) for k, v in series.value_counts(dropna=False).head(top).items()}


def quantiles(series: pd.Series) -> dict[str, float]:
    points = [0, 0.01, 0.05, 0.25, 0.5, 0.75, 0.95, 0.99, 1]
    return {f"p{round(p * 100)}": round(float(series.quantile(p)), 1) for p in points}


def bids_by_year(year: pd.Series, bids: pd.Series) -> dict[str, dict[str, float]]:
    result = {}
    for value in sorted(year.dropna().unique()):
        group = bids[year == value]
        known = int((group > 0).sum())
        single = int((group == 1).sum())
        result[str(int(value))] = {
            "tenders": len(group),
            "count_missing": int(group.isna().sum()),
            "zero_bids": int((group == 0).sum()),
            "positive_bids": known,
            "single_bid": single,
            "single_bid_pct": round(100 * single / known, 1) if known else 0.0,
        }
    return result


def profile_assam() -> dict[str, Any]:
    raw = assam.read_raw()
    published = assam.read_publisher_counts()
    data = assam.combine(raw, published)
    both = data[data["listed_bids"].notna() & data["published_count"].notna()]
    window = data["bidding_window_days"]
    value = data["estimated_value"]
    buyer = data["buyer_chain"].str.split("||", regex=False).str[0].str.strip()
    repeats = data.groupby([buyer, "title"]).size()
    single = data["bid_count"].eq(1).where(data["bid_count"] > 0)
    closed = data["status"].eq("Completed")
    return {
        "raw_files_without_copies": len(raw),
        "duplicate_tender_ids": int(raw["tender_id"].duplicated().sum()),
        "tenders": len(data),
        "published_from": str(data["published_at"].min()),
        "published_to": str(data["published_at"].max()),
        "bid_count_source": counts(data["bid_count_source"]),
        "bid_count_check": {
            "tenders_with_both": len(both),
            "equal": int((both["listed_bids"] == both["published_count"]).sum()),
        },
        "bids_by_fiscal_year": bids_by_year(data["fiscal_year"], data["bid_count"]),
        "bid_count_quantiles": quantiles(data["bid_count"].dropna()),
        "single_bid_pct_by_status": {
            str(k): round(100 * float(v), 1)
            for k, v in single.astype("float").groupby(data["status"]).mean().dropna().items()
        },
        "completed_single_bid_pct": round(100 * float(single[closed].astype("float").mean()), 1),
        "missing": {c: int(data[c].isna().sum()) for c in data.columns if data[c].isna().any()},
        "bidding_window_days": quantiles(window),
        "bidding_window_negative": int((window < 0).sum()),
        "bidding_window_over_180": int((window > 180).sum()),
        "bid_validity_days_top": counts(data["bid_validity_days"], 5),
        "bid_validity_window_correlation": round(
            float(data["bid_validity_days"].corr(window.clip(0, 365))), 3
        ),
        "estimated_value_zero": int((value == 0).sum()),
        "estimated_value_quantiles_above_zero": quantiles(value[value > 0]),
        "value_present_pct_by_fiscal_year": {
            str(k): round(100 * float(v), 1)
            for k, v in (value > 0).groupby(data["fiscal_year"]).mean().items()
        },
        "tender_type": counts(data["tender_type"]),
        "category": counts(data["category"]),
        "top_level_buyers": int(buyer.nunique()),
        "largest_buyers": counts(buyer, 5),
        "tenders_sharing_buyer_and_title": int(repeats[repeats > 1].sum()),
        "tenders_with_award": int(data["has_award"].sum()),
    }


def profile_hp() -> dict[str, Any]:
    main = hp_health.read_table("main")
    awards = hp_health.read_table("awards")
    suppliers = hp_health.read_table("awards_suppliers")
    published = pd.to_datetime(main["tender_datePublished"], utc=True)
    deadline = pd.to_datetime(main["tender_tenderPeriod_endDate"], utc=True)
    bids = pd.to_numeric(main["tender_numberOfTenderers"], errors="coerce")
    award_value = pd.to_numeric(awards["value_amount"], errors="coerce")
    key = hp_health.supplier_key(suppliers["name"])
    buyers = suppliers["_link_main"].map(main.set_index("_link")["buyer_name"])
    per_buyer = buyers.value_counts()
    return {
        "tenders": len(main),
        "duplicate_tender_ids": int(main["tender_id"].duplicated().sum()),
        "published_from": str(published.min()),
        "published_to": str(published.max()),
        "bids_by_fiscal_year": bids_by_year(assam.fiscal_year(published), bids),
        "missing_pct": {
            c: round(100 * float(main[c].isna().mean()), 1)
            for c in main.columns
            if main[c].isna().any()
        },
        "bidding_window_days": quantiles((deadline - published).dt.total_seconds() / 86400),
        "tender_type": counts(main["tender_procurementMethod"]),
        "category": counts(main["tender_mainProcurementCategory"]),
        "tender_currency": counts(main["tender_value_currency"]),
        "buyers": int(main["buyer_name"].nunique()),
        "awards": len(awards),
        "award_currency": counts(awards["value_currency"]),
        "award_value_zero": int((award_value == 0).sum()),
        "supplier_spellings": int(suppliers["name"].nunique()),
        "suppliers_after_basic_cleaning": int(key.nunique()),
        "largest_buyers_by_awards": {str(k): int(v) for k, v in per_buyer.head(3).items()},
        "buyers_with_10_or_more_awards": int((per_buyer >= 10).sum()),
    }


def main() -> None:
    result = {"assam": profile_assam(), "hp_health": profile_hp()}
    OUTPUT.write_text(
        json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n"
    )
    print(f"Wrote {OUTPUT}")


if __name__ == "__main__":
    main()
