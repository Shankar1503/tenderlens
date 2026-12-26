import pandas as pd
from test_rules import tender

from tenderlens_ml.analysis.run import QUERIES, connect, run


def test_every_query_runs_and_is_explained() -> None:
    rows = [tender(i, bid_count=float(1 + i % 3), quality_issues=[]) for i in range(20)]
    awards = pd.DataFrame(
        {"buyer_chain": ["A"] * 12, "supplier_key": ["s"] * 12, "quality_issues": [[]] * 12}
    )
    tenders = pd.DataFrame(rows)
    report = run(connect({"assam": tenders, "hp_tenders": tenders, "hp_awards": awards}))
    queries = list(QUERIES.glob("*.sql"))
    assert len(queries) >= 8
    assert report.count("\n## ") == len(queries)
    assert all(path.read_text(encoding="utf-8").startswith("-- ") for path in queries)
    assert "| 2019 | 20 | 35.0 | not recorded |" in report
