"""Rules that cleaned data must meet before it is loaded. A failure stops the load."""

import pandas as pd
import pandera.pandas as pa

INDIA_TIME = pd.DatetimeTZDtype(unit="us", tz="Asia/Kolkata")

TENDERS = pa.DataFrameSchema(
    {
        "tender_id": pa.Column(str, pa.Check.str_matches(r"^\d{4}_\w+_\d+_\d+$"), unique=True),
        "source": pa.Column(str, pa.Check.isin(["assam", "hp_health"])),
        "title": pa.Column(str, pa.Check.str_length(min_value=1)),
        "buyer": pa.Column(str, pa.Check.str_length(min_value=1)),
        "category": pa.Column(str, pa.Check.isin(["Works", "Goods", "Services"])),
        "published_at": pa.Column(INDIA_TIME, coerce=True),
        "bid_deadline": pa.Column(INDIA_TIME, coerce=True),
        "bid_opening_at": pa.Column(INDIA_TIME, coerce=True),
        "bidding_window_days": pa.Column(float, pa.Check.ge(0), nullable=True),
        "fiscal_year": pa.Column(int, pa.Check.in_range(2010, 2030), coerce=True),
        "bid_count": pa.Column(float, pa.Check.ge(0), nullable=True, coerce=True),
        "estimated_value": pa.Column(float, pa.Check.gt(0), nullable=True, coerce=True),
    },
    checks=pa.Check(
        lambda df: df["bid_count"].isna() == df["bid_count_source"].isna(),
        error="a bid count and its source must be present or missing together",
    ),
)

AWARDS = pa.DataFrameSchema(
    {
        "award_id": pa.Column(str, unique=True),
        "tender_id": pa.Column(str),
        "buyer": pa.Column(str, pa.Check.str_length(min_value=1)),
        "supplier_name": pa.Column(str, pa.Check.str_length(min_value=1)),
        "supplier_key": pa.Column(str, pa.Check.str_length(min_value=1)),
        "awarded_at": pa.Column(INDIA_TIME, nullable=True, coerce=True),
        "value": pa.Column(float, pa.Check.gt(0), nullable=True, coerce=True),
        "currency": pa.Column(str, pa.Check.isin(["INR", "USD"])),
    }
)
