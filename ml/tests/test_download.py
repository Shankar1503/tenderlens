import json
from pathlib import Path

import pytest

from tenderlens_ml.ingest.download import Source, check_unchanged, fetch, sha256


def make_source(tmp_path: Path) -> Source:
    published = tmp_path / "published.csv"
    published.write_bytes(b"a,b\n1,2\n")
    return Source("demo", published.as_uri(), "demo/file.csv", "test")


def test_fetch_saves_the_file_and_describes_it(tmp_path: Path) -> None:
    entry = fetch(make_source(tmp_path), tmp_path / "raw")
    saved = tmp_path / "raw/demo/file.csv"
    assert saved.read_bytes() == b"a,b\n1,2\n"
    assert entry["bytes"] == 8
    assert entry["sha256"] == sha256(saved)


def test_fetch_never_overwrites_a_raw_file(tmp_path: Path) -> None:
    source = make_source(tmp_path)
    fetch(source, tmp_path / "raw")
    (tmp_path / "published.csv").write_bytes(b"changed")
    fetch(source, tmp_path / "raw")
    assert (tmp_path / "raw/demo/file.csv").read_bytes() == b"a,b\n1,2\n"


def test_a_changed_raw_file_is_reported(tmp_path: Path) -> None:
    manifest = tmp_path / "manifest.json"
    manifest.write_text(json.dumps({"demo": {"sha256": "old"}}), encoding="utf-8")
    with pytest.raises(ValueError, match="does not match"):
        check_unchanged("demo", {"sha256": "new"}, manifest)
