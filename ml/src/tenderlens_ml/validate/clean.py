"""Turn the raw tables into clean tenders and awards, and explain every row left out.

A bad value inside a good row becomes missing and is named in `quality_issues`.
A row is rejected only when it is not a separate, real tender.
"""

from dataclasses import dataclass

import pandas as pd

from tenderlens_ml.ingest import assam, hp_health

INDIA = "Asia/Kolkata"

TENDER_COLUMNS = [
    "tender_id",
    "source",
    "title",
    "buyer",
    "buyer_chain",
    "tender_type",
    "category",
    "product_category",
    "location",
    "published_at",
    "bid_deadline",
    "bid_opening_at",
    "bidding_window_days",
    "bid_validity_days",
    "fiscal_year",
    "bid_count",
    "bid_count_source",
    "estimated_value",
    "value_currency",
    "status",
    "stage",
    "quality_issues",
]


@dataclass
class Cleaned:
    raw_rows: int
    rows: pd.DataFrame
    rejected: pd.DataFrame  # columns: raw_id, tender_id, reason

    def check(self) -> None:
        """Every raw row is either loaded or rejected, exactly once."""
        accounted = len(self.rows) + len(self.rejected)
        if accounted != self.raw_rows:
            raise ValueError(f"{self.raw_rows} raw rows but {accounted} accounted for")


def rejects(raw_ids: pd.Series, tender_ids: pd.Series, reason: str) -> pd.DataFrame:
    return pd.DataFrame({"raw_id": raw_ids, "tender_id": tender_ids, "reason": reason})


def fix_values(frame: pd.DataFrame) -> pd.DataFrame:
    """Blank out impossible values and record what was wrong with each row."""
    frame = frame.copy()
    backwards = frame["bidding_window_days"] < 0
    long_window = frame["bidding_window_days"] > 180
    zero_value = frame["estimated_value"] == 0
    low_value = frame["estimated_value"].between(0, 1000, inclusive="neither")
    checks = {
        "deadline_before_publication": backwards,
        "window_over_180_days": long_window,
        "value_zero": zero_value,
        "value_under_1000": low_value,
    }
    frame["quality_issues"] = [
        [name for name, bad in zip(checks, row, strict=True) if bad]
        for row in zip(*checks.values(), strict=True)
    ]
    frame.loc[backwards, "bidding_window_days"] = None
    frame.loc[zero_value, "estimated_value"] = None
    return frame


def top_level(chain: pd.Series) -> pd.Series:
    return chain.str.split("||", regex=False).str[0].str.strip()


def clean_assam(
    raw: pd.DataFrame, published_counts: pd.DataFrame, copies: list[str] | None = None
) -> Cleaned:
    copies = copies or []
    is_test = raw["title"].str.match(r"test tender", case=False)
    real = raw[~is_test]
    kept = assam.latest_pages(real)
    older = real.drop(index=kept.index)

    frame = assam.combine(kept, published_counts)
    frame["source"] = "assam"
    frame["buyer"] = top_level(frame["buyer_chain"])
    frame["value_currency"] = "INR"  # the source column is "Tender Value in ₹"
    for column in assam.DATE_FIELDS.values():
        frame[column] = frame[column].dt.tz_localize(INDIA)
    copied = pd.Series(copies, dtype=str)
    rejected = pd.concat(
        [
            rejects(copied, pd.Series(None, index=copied.index, dtype=object), "identical_copy"),
            rejects(older["file"], older["tender_id"], "older_page_of_same_tender"),
            rejects(raw.loc[is_test, "file"], raw.loc[is_test, "tender_id"], "test_tender"),
        ],
        ignore_index=True,
    )
    return Cleaned(len(raw) + len(copies), fix_values(frame)[TENDER_COLUMNS], rejected)


def india_time(text: pd.Series) -> pd.Series:
    """The source marks times as UTC, but they are Indian office hours."""
    naive = pd.to_datetime(text.str.removesuffix("Z"), errors="coerce")
    localized: pd.Series = naive.dt.tz_localize(INDIA)
    return localized


def clean_hp_tenders(main: pd.DataFrame, items: pd.DataFrame) -> Cleaned:
    published = india_time(main["tender_datePublished"])
    deadline = india_time(main["tender_tenderPeriod_endDate"])
    bids = pd.to_numeric(main["tender_numberOfTenderers"], errors="coerce")
    frame = pd.DataFrame(
        {
            "tender_id": main["tender_id"],
            "source": "hp_health",
            "title": main["tender_title"].str.strip(),
            "buyer": top_level(main["buyer_name"]),
            "buyer_chain": main["buyer_name"],
            # The source says "limited" for nearly every tender, which is not usable.
            "tender_type": None,
            "category": main["tender_mainProcurementCategory"].str.capitalize(),
            "product_category": main["_link"].map(items.set_index("_link_main")["id"]),
            "location": None,
            "published_at": published,
            "bid_deadline": deadline,
            "bid_opening_at": india_time(main["tender_awardPeriod_startDate"]),
            "bidding_window_days": (deadline - published).dt.total_seconds() / 86400,
            "bid_validity_days": pd.to_numeric(
                main["tender_tenderPeriod_durationInDays"], errors="coerce"
            ),
            "fiscal_year": assam.fiscal_year(published),
            "bid_count": bids,
            "bid_count_source": bids.notna().map({True: "publisher_count", False: None}),
            "estimated_value": pd.to_numeric(main["tender_value_amount"], errors="coerce"),
            "value_currency": main["tender_value_currency"],
            "status": None,
            "stage": None,
        }
    )
    none_rejected = rejects(pd.Series(dtype=str), pd.Series(dtype=str), "")
    return Cleaned(len(main), fix_values(frame)[TENDER_COLUMNS], none_rejected)


def clean_hp_awards(awards: pd.DataFrame, suppliers: pd.DataFrame, main: pd.DataFrame) -> Cleaned:
    frame = awards.merge(
        suppliers[["_link_awards", "name"]],
        left_on="_link",
        right_on="_link_awards",
        validate="one_to_one",
    ).merge(
        main[["_link", "tender_id", "buyer_name", "award_date"]],
        left_on="_link_main",
        right_on="_link",
        suffixes=("", "_tender"),
        validate="many_to_one",
    )
    value = pd.to_numeric(frame["value_amount"], errors="coerce")
    result = pd.DataFrame(
        {
            "award_id": frame["tender_id"] + ":" + frame["_link"].str.split(".").str[-1],
            "source": "hp_health",
            "tender_id": frame["tender_id"],
            "buyer": top_level(frame["buyer_name"]),
            "buyer_chain": frame["buyer_name"],
            "supplier_name": frame["name"].str.strip(),
            "supplier_key": hp_health.supplier_key(frame["name"]),
            "awarded_at": india_time(frame["award_date"]),
            "value": value.mask(value == 0),
            "currency": frame["value_currency"],
            "quality_issues": [["value_zero"] if v == 0 else [] for v in value],
        }
    )
    return Cleaned(len(awards), result, rejects(pd.Series(dtype=str), pd.Series(dtype=str), ""))
