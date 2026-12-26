"""Read the Himachal Pradesh tables."""

import tarfile
from pathlib import Path

import pandas as pd

from tenderlens_ml.paths import RAW_DIR

RAW_TAR = RAW_DIR / "hp_health/full.csv.tar.gz"


def read_table(name: str, path: Path = RAW_TAR) -> pd.DataFrame:
    """Read one table, such as "main" or "awards", with every value as text."""
    with tarfile.open(path) as archive:
        member = archive.extractfile(f"full/{name}.csv")
        assert member is not None
        return pd.read_csv(member, dtype=str)


def supplier_key(names: pd.Series) -> pd.Series:
    """Group spellings that differ only in case, spacing or punctuation."""
    return names.str.lower().str.replace(r"[^a-z0-9]+", " ", regex=True).str.strip()
