import pandas as pd
import pytest

from tenderlens_ml.ingest.load import documents
from tenderlens_ml.validate.clean import Cleaned, clean_assam, clean_hp_awards, clean_hp_tenders
from tenderlens_ml.validate.schemas import AWARDS, TENDERS


def assam_row(**changes: object) -> dict[str, object]:
    row: dict[str, object] = {
        "tender_id": "2019_PWD_1_1",
        "title": "Road repair",
        "buyer_chain": "PWD||North",
        "tender_type": "Open Tender",
        "category": "Works",
        "product_category": "Civil Works",
        "location": "Dhubri",
        "published_at": pd.Timestamp("2019-05-01 10:00"),
        "bid_deadline": pd.Timestamp("2019-05-11 10:00"),
        "bid_opening_at": pd.Timestamp("2019-05-12 10:00"),
        "estimated_value": 500000.0,
        "bid_validity_days": 180,
        "listed_bids": None,
        "has_award": 0,
        "file": "a.csv",
        "batch": "2016-21",
    }
    return row | changes


def clean(*rows: dict[str, object], count: float | None = 1, copies: list[str] | None = None):  # type: ignore[no-untyped-def]
    ids = sorted({str(r["tender_id"]) for r in rows})
    counts = pd.DataFrame(
        {"tender_id": ids, "published_count": count, "status": "Active", "stage": "AOC"}
    )
    result = clean_assam(pd.DataFrame(rows), counts, copies)
    result.check()
    result.rows = TENDERS.validate(result.rows)
    return result


def test_a_good_row_is_kept_as_it_is() -> None:
    row = clean(assam_row()).rows.iloc[0]
    assert (row["buyer"], row["bidding_window_days"], row["quality_issues"]) == ("PWD", 10, [])
    assert row["published_at"].isoformat() == "2019-05-01T10:00:00+05:30"


def test_impossible_values_become_missing_with_a_reason() -> None:
    early = pd.Timestamp("2019-04-01")
    row = clean(assam_row(bid_deadline=early, estimated_value=0.0)).rows.iloc[0]
    assert pd.isna(row["bidding_window_days"])
    assert pd.isna(row["estimated_value"])
    assert row["quality_issues"] == ["deadline_before_publication", "value_zero"]


def test_every_rejected_row_has_a_reason() -> None:
    result = clean(
        assam_row(),
        assam_row(file="b.csv", batch="2022-23"),
        assam_row(file="c.csv", tender_id="2019_PWD_2_1", title="Test Tender for payment"),
        copies=["copy.csv"],
    )
    assert result.raw_rows == 4
    assert dict(zip(result.rejected["raw_id"], result.rejected["reason"], strict=True)) == {
        "copy.csv": "identical_copy",
        "a.csv": "older_page_of_same_tender",
        "c.csv": "test_tender",
    }


def test_an_unexplained_row_stops_the_load() -> None:
    with pytest.raises(ValueError, match="2 raw rows but 1"):
        Cleaned(2, pd.DataFrame({"a": [1]}), pd.DataFrame()).check()


def test_missing_and_zero_bids_reach_the_database_differently() -> None:
    missing = next(documents(clean(assam_row(), count=None).rows, "tender_id"))
    zero = next(documents(clean(assam_row(), count=0).rows, "tender_id"))
    assert missing["bid_count"] is None
    assert zero["bid_count"] == 0
    assert isinstance(zero["bid_count"], int)


def test_himachal_pradesh_rows() -> None:
    main = pd.DataFrame(
        {
            "_link": ["0.0"],
            "tender_id": ["2017_PWD_9_1"],
            "tender_title": ["Road"],
            "buyer_name": ["PWD"],
            "tender_mainProcurementCategory": ["works"],
            "tender_datePublished": ["2017-04-01T10:00:00Z"],
            "tender_tenderPeriod_endDate": ["2017-04-11T10:00:00Z"],
            "tender_awardPeriod_startDate": ["2017-04-12T10:00:00Z"],
            "tender_tenderPeriod_durationInDays": ["180"],
            "tender_numberOfTenderers": ["3"],
            "tender_value_amount": ["900000"],
            "tender_value_currency": [None],
            "award_date": ["2017-05-01T00:00:00Z"],
        }
    )
    items = pd.DataFrame({"_link_main": ["0.0"], "id": ["Civil Works"]})
    awards = pd.DataFrame(
        {
            "_link": ["0.0.awards.0"],
            "_link_main": ["0.0"],
            "value_amount": ["0"],
            "value_currency": ["INR"],
        }
    )
    suppliers = pd.DataFrame({"_link_awards": ["0.0.awards.0"], "name": ["M/s.Example "]})

    tender = TENDERS.validate(clean_hp_tenders(main, items).rows).iloc[0]
    assert tender["tender_type"] is None
    assert tender["published_at"].isoformat() == "2017-04-01T10:00:00+05:30"
    award = AWARDS.validate(clean_hp_awards(awards, suppliers, main).rows).iloc[0]
    assert (award["award_id"], award["supplier_key"]) == ("2017_PWD_9_1:0", "m s example")
    assert pd.isna(award["value"])
