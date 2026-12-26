"""Clean, validate and load both datasets into MongoDB. Safe to run again and again.

Run from ml/:  uv run --env-file ../.env python -m tenderlens_ml.ingest.load
Check without a database:  uv run python -m tenderlens_ml.ingest.load --dry-run
"""

import os
import sys
from collections.abc import Iterator
from datetime import UTC, datetime
from typing import Any
from uuid import uuid4

import pandas as pd
from pymongo import MongoClient, ReplaceOne
from pymongo.database import Database

from tenderlens_ml.ingest import assam, hp_health
from tenderlens_ml.validate.clean import Cleaned, clean_assam, clean_hp_awards, clean_hp_tenders
from tenderlens_ml.validate.schemas import AWARDS, TENDERS

Document = dict[str, Any]
BATCH = 1000
WHOLE_NUMBERS = {"fiscal_year", "bid_count", "bid_validity_days"}


def documents(frame: pd.DataFrame, id_column: str) -> Iterator[Document]:
    """Convert rows to MongoDB documents, with None for every missing value."""
    for row in frame.to_dict("records"):
        document: Document = {"_id": row[id_column]}
        for name, value in row.items():
            key = str(name)
            if key == id_column:
                continue
            if not isinstance(value, list) and pd.isna(value):
                document[key] = None
            elif key in WHOLE_NUMBERS:
                document[key] = int(value)
            elif isinstance(value, pd.Timestamp):
                document[key] = value.to_pydatetime()
            else:
                document[key] = value
        yield document


def attach(docs: list[Document], results: dict[str, Document]) -> list[Document]:
    """Add flags and scores to the tenders. Every tender must have them."""
    missing = [d["_id"] for d in docs if d["_id"] not in results]
    if missing:
        raise ValueError(f"{len(missing)} tenders have no results. Run the rules and models again")
    return [d | results[d["_id"]] for d in docs]


def sync(db: Database[Document], name: str, docs: list[Document], run_id: str) -> None:
    """Make a collection match `docs`: replace by _id, then remove rows not in this run."""
    if not docs:
        raise ValueError(f"refusing to empty {name}: there is nothing to load")
    for start in range(0, len(docs), BATCH):
        batch = docs[start : start + BATCH]
        db[name].bulk_write(
            [ReplaceOne({"_id": d["_id"]}, d | {"run_id": run_id}, upsert=True) for d in batch],
            ordered=False,
        )
    db[name].delete_many({"run_id": {"$ne": run_id}})
    stored = db[name].count_documents({})
    if stored != len(docs):
        raise RuntimeError(f"{name}: expected {len(docs)} documents, found {stored}")


def prepare() -> dict[str, Cleaned]:
    """Read, clean and validate everything. Raises if any check fails."""
    main = hp_health.read_table("main")
    cleaned = {
        "tenders_assam": clean_assam(
            assam.read_raw(), assam.read_publisher_counts(), assam.identical_copies()
        ),
        "tenders_hp_health": clean_hp_tenders(main, hp_health.read_table("tender_items")),
        "awards_hp_health": clean_hp_awards(
            hp_health.read_table("awards"), hp_health.read_table("awards_suppliers"), main
        ),
    }
    for name, result in cleaned.items():
        result.check()
        schema = AWARDS if name.startswith("awards") else TENDERS
        result.rows = schema.validate(result.rows, lazy=True)
    return cleaned


def summary(cleaned: dict[str, Cleaned]) -> Document:
    return {
        name: {
            "raw_rows": result.raw_rows,
            "loaded": len(result.rows),
            "rejected": {
                str(k): int(v) for k, v in result.rejected["reason"].value_counts().items()
            },
            "quality_issues": {
                str(k): int(v)
                for k, v in result.rows["quality_issues"].explode().value_counts().items()
            },
        }
        for name, result in cleaned.items()
    }


def load(
    db: Database[Document],
    cleaned: dict[str, Cleaned],
    results: dict[str, Document] | None = None,
    extra: dict[str, list[Document]] | None = None,
) -> None:
    """`results` holds flags and scores by tender ID. `extra` holds other whole collections."""
    started = datetime.now(UTC)
    run_id = uuid4().hex
    rejected: list[Document] = []
    for name, result in cleaned.items():
        id_column = "award_id" if name.startswith("awards") else "tender_id"
        docs = list(documents(result.rows, id_column))
        if results is not None and name.startswith("tenders"):
            docs = attach(docs, results)
        sync(db, name, docs, run_id)
        rejected += [
            {"collection": name, **doc, "_id": f"{name}:{doc['_id']}"}
            for doc in documents(result.rejected, "raw_id")
        ]
    if rejected:
        sync(db, "rejected_rows", rejected, run_id)
    for name, docs in (extra or {}).items():
        sync(db, name, docs, run_id)
    db["pipeline_runs"].insert_one(
        {
            "_id": run_id,
            "started_at": started,
            "finished_at": datetime.now(UTC),
            "collections": summary(cleaned),
        }
    )


def main() -> None:
    dry_run = "--dry-run" in sys.argv[1:]
    uri = os.environ.get("MONGODB_URI")
    if not dry_run and not uri:
        raise SystemExit("Set MONGODB_URI in .env, or use --dry-run")
    # Imported here because the model code itself uses prepare() from this file.
    from tenderlens_ml.ingest import results

    if missing := results.missing_files():
        raise SystemExit(f"Run the rules and models first. Missing: {', '.join(missing)}")
    cleaned = prepare()
    extra = {
        "buyer_rates": results.read_buyer_rates(),
        "models": results.read_model(cleaned["tenders_assam"].rows),
    }
    by_tender = results.read_results()
    for name, result in cleaned.items():
        if name.startswith("tenders"):
            attach(list(documents(result.rows, "tender_id")), by_tender)
    if not dry_run:
        with MongoClient[Document](uri, serverSelectionTimeoutMS=10_000, tz_aware=True) as client:
            db = client.get_default_database()  # fails if the URI names none
            load(db, cleaned, by_tender, extra)
    for name, counts in summary(cleaned).items():
        print(name, counts)
    print("Checked only, nothing was loaded" if dry_run else "Loaded")


if __name__ == "__main__":
    main()
