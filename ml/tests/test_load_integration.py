"""Needs MongoDB with migrations applied. CI sets MONGODB_TEST_URI; otherwise this is skipped."""

import os
from collections.abc import Iterator
from typing import Any

import pandas as pd
import pytest
from pymongo import MongoClient
from pymongo.database import Database
from pymongo.errors import BulkWriteError
from test_clean import assam_row, clean

from tenderlens_ml.ingest.load import load

URI = os.environ.get("MONGODB_TEST_URI")
pytestmark = pytest.mark.skipif(not URI, reason="MONGODB_TEST_URI is not set")


@pytest.fixture
def db() -> Iterator[Database[dict[str, Any]]]:
    with MongoClient[dict[str, Any]](URI) as client:
        database = client.get_default_database()
        assert database.name.endswith("_test")
        yield database


def test_loading_twice_changes_nothing_and_removes_stale_rows(
    db: Database[dict[str, Any]],
) -> None:
    second = assam_row(tender_id="2019_PWD_2_1", file="b.csv")
    both = clean(assam_row(), second, copies=["copy.csv"])
    load(db, {"tenders_assam": both})
    load(db, {"tenders_assam": both})
    assert db["tenders_assam"].count_documents({}) == 2
    assert db["rejected_rows"].count_documents({}) == 1

    load(db, {"tenders_assam": clean(assam_row(), copies=["copy.csv"])})
    assert [d["_id"] for d in db["tenders_assam"].find()] == ["2019_PWD_1_1"]


def test_results_are_stored_with_the_tender(db: Database[dict[str, Any]]) -> None:
    rows = clean(assam_row())
    results = {"2019_PWD_1_1": {"score": 35.0, "flags": ["R1"]}}
    extra = {"models": [{"_id": "single_bid", "trees": [[0.5, 1, 2.0, [0.1], [0.2]]]}]}
    load(db, {"tenders_assam": rows}, results, extra)
    stored = db["tenders_assam"].find_one({"_id": "2019_PWD_1_1"})
    assert stored is not None
    assert (stored["score"], stored["flags"]) == (35.0, ["R1"])
    assert db["models"].count_documents({}) == 1


def test_the_database_refuses_a_row_from_the_wrong_state(db: Database[dict[str, Any]]) -> None:
    wrong = clean(assam_row())
    wrong.rows = pd.DataFrame(wrong.rows).assign(source="hp_health")
    with pytest.raises(BulkWriteError):
        load(db, {"tenders_assam": wrong})
