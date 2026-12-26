"""Read the Assam files into one row per tender.

The raw zip has one small CSV per tender. Each CSV is several tables from a web page
placed side by side, in an order that changes from file to file, so columns must be
found by name and never by position.
"""

import csv
import io
import zipfile
from pathlib import Path

import pandas as pd

from tenderlens_ml.paths import RAW_DIR

RAW_ZIP = RAW_DIR / "assam/raw_data_fy_2016_2022.zip"
MAPPED_CSV = RAW_DIR / "assam/ocds_mapped_data_fiscal_year_2016_2022_v2.csv"
DATE_FORMAT = "%d-%b-%Y %I:%M %p"

TEXT_FIELDS = {
    "Tender ID": "tender_id",
    "Title": "title",
    "Organisation Chain": "buyer_chain",
    "Tender Type": "tender_type",
    "Tender Category": "category",
    "Product Category": "product_category",
    "Location": "location",
}
DATE_FIELDS = {
    "Publish Date": "published_at",
    "Bid Submission End Date": "bid_deadline",
    "Bid Opening Date": "bid_opening_at",
}
NUMBER_FIELDS = {
    "Tender Value in ₹": "estimated_value",
    "Bid Validity(Days)": "bid_validity_days",
}


def parse_tender(text: str) -> dict[str, str | int | None]:
    """Turn one CSV into one flat record. Values stay as text."""
    header, *rows = csv.reader(io.StringIO(text.removeprefix("\ufeff")))
    columns: dict[str, list[str]] = {}
    for i, name in enumerate(header):
        cells = [row[i].strip() for row in rows if i < len(row)]
        columns.setdefault(name.strip(), [cell for cell in cells if cell])

    record: dict[str, str | int | None] = {
        new: next(iter(columns.get(old, [])), None)
        for old, new in (TEXT_FIELDS | DATE_FIELDS | NUMBER_FIELDS).items()
    }
    # "Bidder Name" is the bid table in some files and the award table in others.
    # "Submitted Date" only ever belongs to the bid table, so count that instead.
    bids = columns.get("Submitted Date", [])
    record["listed_bids"] = len(bids) or None
    record["has_award"] = int(bool(columns.get("Awarded Value")))
    return record


def read_raw(path: Path = RAW_ZIP) -> pd.DataFrame:
    """One row per CSV. Skips the second copy of the 2022-23 files inside the zip."""
    records = []
    with zipfile.ZipFile(path) as archive:
        for name in archive.namelist():
            folder, _, file = name.rpartition("/")
            if folder != "concatinated_csvs" or not file.endswith(".csv"):
                continue
            record = parse_tender(archive.read(name).decode("utf-8"))
            record["file"] = file
            record["batch"] = "2022-23" if file.startswith("final_") else "2016-21"
            records.append(record)
    frame = pd.DataFrame(records)
    for column in DATE_FIELDS.values():
        frame[column] = pd.to_datetime(frame[column], format=DATE_FORMAT, errors="coerce")
    for column in NUMBER_FIELDS.values():
        frame[column] = pd.to_numeric(frame[column].str.replace(",", ""), errors="coerce")
    return frame


def identical_copies(path: Path = RAW_ZIP) -> list[str]:
    """Files in the zip's sub-folder. Stops if any is not an exact copy of a main file."""
    with zipfile.ZipFile(path) as archive:
        checksums = {i.filename: i.CRC for i in archive.infolist() if i.filename.endswith(".csv")}
    copies = []
    for name, checksum in checksums.items():
        folder, _, file = name.rpartition("/")
        if folder.startswith("concatinated_csvs/"):
            if checksums.get(f"concatinated_csvs/{file}") != checksum:
                raise ValueError(f"{name} is not an exact copy")
            copies.append(name)
    return copies


def read_publisher_counts(path: Path = MAPPED_CSV) -> pd.DataFrame:
    """Bid counts and status from the publisher's file, for the 2016-21 batch only.

    Its counts for the 2022-23 batch disagree with the raw bidder lists, so they are dropped.
    """
    frame = pd.read_csv(path, dtype=str, encoding="utf-8-sig")
    frame = frame[~frame["fiscal_year"].str.contains("-", na=False)]
    return pd.DataFrame(
        {
            "tender_id": frame["tender/id"],
            "published_count": pd.to_numeric(frame["tender/numberOfTenderers"], errors="coerce"),
            "status": frame["tender/status"],
            "stage": frame["tender/stage"],
        }
    ).drop_duplicates("tender_id")


def fiscal_year(dates: pd.Series) -> pd.Series:
    """Indian fiscal year, named by its first year: 1 April 2019 starts 2019."""
    year: pd.Series = dates.dt.year - (dates.dt.month < 4).astype(int)
    return year


def latest_pages(raw: pd.DataFrame) -> pd.DataFrame:
    """A tender with two pages keeps the newer one, which sorts last."""
    ordered = raw.sort_values("batch", kind="stable")
    return ordered.drop_duplicates("tender_id", keep="last")


def combine(raw: pd.DataFrame, counts: pd.DataFrame) -> pd.DataFrame:
    """One row per tender, with the best available bid count and where it came from."""
    frame = latest_pages(raw).merge(counts, on="tender_id", how="left", validate="one_to_one")
    frame["bid_count"] = frame["listed_bids"].fillna(frame["published_count"])
    frame["bid_count_source"] = None
    frame.loc[frame["published_count"].notna(), "bid_count_source"] = "publisher_count"
    frame.loc[frame["listed_bids"].notna(), "bid_count_source"] = "bidder_list"
    frame["fiscal_year"] = fiscal_year(frame["published_at"])
    window = frame["bid_deadline"] - frame["published_at"]
    frame["bidding_window_days"] = window.dt.total_seconds() / 86400
    return frame.reset_index(drop=True)
