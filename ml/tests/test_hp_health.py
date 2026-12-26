import pandas as pd

from tenderlens_ml.ingest.hp_health import supplier_key


def test_supplier_key_ignores_case_and_punctuation() -> None:
    names = pd.Series(["M/s.Pawan Kumar", "m/s  PAWAN KUMAR "])
    assert supplier_key(names).nunique() == 1
