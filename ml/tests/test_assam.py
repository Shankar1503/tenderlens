import pandas as pd

from tenderlens_ml.ingest.assam import combine, fiscal_year, parse_tender

BID_TABLE_FIRST = """\ufeffTender ID,Bidder Name,Submitted Date,Awarded Value,Bidder Name.1
T1,Asha,13-Jan-2023 06:10 PM,500,Asha
,Bala,14-Jan-2023 06:10 PM,,
"""
AWARD_TABLE_FIRST = """\ufeffAwarded Value,Bidder Name,Tender ID,Bidder Name.1,Submitted Date
500,Asha,T1,Asha,13-Jan-2023 06:10 PM
,,,Bala,14-Jan-2023 06:10 PM
"""


def make_raw(**changes: object) -> pd.DataFrame:
    row = {
        "tender_id": "T1",
        "listed_bids": None,
        "batch": "2016-21",
        "published_at": pd.Timestamp("2019-04-01 10:00"),
        "bid_deadline": pd.Timestamp("2019-04-11 22:00"),
    }
    return pd.DataFrame([row | changes])


def make_counts(count: float | None) -> pd.DataFrame:
    return pd.DataFrame([{"tender_id": "T1", "published_count": count, "status": "Active"}])


def test_bids_are_counted_whatever_the_table_order() -> None:
    assert parse_tender(BID_TABLE_FIRST)["listed_bids"] == 2
    assert parse_tender(AWARD_TABLE_FIRST)["listed_bids"] == 2


def test_no_bid_table_means_missing_not_zero() -> None:
    assert parse_tender("Tender ID\nT1\n")["listed_bids"] is None


def test_bidder_list_wins_over_the_publisher_count() -> None:
    row = combine(make_raw(listed_bids=3), make_counts(9)).iloc[0]
    assert (row["bid_count"], row["bid_count_source"]) == (3, "bidder_list")


def test_zero_and_missing_counts_stay_different() -> None:
    zero = combine(make_raw(), make_counts(0)).iloc[0]
    missing = combine(make_raw(), make_counts(None)).iloc[0]
    assert (zero["bid_count"], zero["bid_count_source"]) == (0, "publisher_count")
    assert pd.isna(missing["bid_count"])
    assert missing["bid_count_source"] is None


def test_a_tender_in_both_batches_keeps_the_newer_page() -> None:
    raw = pd.concat([make_raw(batch="2022-23", listed_bids=4), make_raw()])
    frame = combine(raw, make_counts(None))
    assert frame["bid_count"].tolist() == [4]


def test_bidding_window_and_fiscal_year() -> None:
    frame = combine(make_raw(), make_counts(1))
    assert frame["bidding_window_days"].tolist() == [10.5]
    dates = pd.Series(pd.to_datetime(["2020-03-31", "2020-04-01"]))
    assert fiscal_year(dates).tolist() == [2019, 2020]
