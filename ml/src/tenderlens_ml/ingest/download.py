"""Download the published datasets and record where each file came from.

Run from ml/:  uv run python -m tenderlens_ml.ingest.download
"""

import hashlib
import json
import shutil
import urllib.request
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from tenderlens_ml.paths import DATA_DIR, RAW_DIR

MANIFEST = DATA_DIR / "manifest.json"


@dataclass(frozen=True)
class Source:
    name: str
    url: str
    path: str  # relative to data/raw
    licence: str


SOURCES = (
    Source(
        name="assam",
        url="https://raw.githubusercontent.com/CivicDataLab/assam-tenders-data/main/data/RawData/raw_data_fy_2016_2022.zip",
        path="assam/raw_data_fy_2016_2022.zip",
        licence="ODbL-1.0",
    ),
    Source(  # needed only for its 2016-2021 bid counts, which the raw zip lacks
        name="assam_mapped_v2",
        url="https://raw.githubusercontent.com/CivicDataLab/assam-tenders-data/main/data/ProcessedData/ocds-mapped-data/v2/ocds_mapped_data_fiscal_year_2016_2022_v2.csv",
        path="assam/ocds_mapped_data_fiscal_year_2016_2022_v2.csv",
        licence="ODbL-1.0",
    ),
    Source(
        name="hp_health",
        url="https://data.open-contracting.org/en/publication/77/download?name=full.csv.tar.gz",
        path="hp_health/full.csv.tar.gz",
        licence="CC-BY-4.0",
    ),
)


def sha256(path: Path) -> str:
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def fetch(source: Source, raw_dir: Path = RAW_DIR) -> dict[str, str | int]:
    """Download one file, unless it is already there, and describe it."""
    target = raw_dir / source.path
    if not target.exists():
        target.parent.mkdir(parents=True, exist_ok=True)
        partial = target.with_name(target.name + ".part")
        request = urllib.request.Request(source.url, headers={"User-Agent": "tenderlens/0.1"})
        with urllib.request.urlopen(request, timeout=60) as response, partial.open("wb") as out:
            shutil.copyfileobj(response, out)
        partial.replace(target)  # a half-finished download never looks complete
    return {
        "url": source.url,
        "path": f"raw/{source.path}",
        "licence": source.licence,
        "downloaded_at": datetime.fromtimestamp(target.stat().st_mtime, UTC).date().isoformat(),
        "bytes": target.stat().st_size,
        "sha256": sha256(target),
    }


def check_unchanged(name: str, new: dict[str, str | int], manifest: Path = MANIFEST) -> None:
    """Stop if a raw file differs from the one recorded earlier."""
    if not manifest.exists():
        return
    old = json.loads(manifest.read_text(encoding="utf-8")).get(name)
    if old and old["sha256"] != new["sha256"]:
        raise ValueError(f"{name}: the raw file does not match the SHA-256 in {manifest.name}")


def main() -> None:
    entries = {}
    for source in SOURCES:
        try:
            entries[source.name] = fetch(source)
        except OSError as error:
            raise SystemExit(
                f"Could not download {source.name} ({error}).\n"
                f"Download it yourself from: {source.url}\n"
                f"Save it as: {RAW_DIR / source.path}"
            ) from error
        check_unchanged(source.name, entries[source.name])
        print(f"{source.name}: {entries[source.name]['bytes']:,} bytes")
    MANIFEST.write_text(json.dumps(entries, indent=2) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
