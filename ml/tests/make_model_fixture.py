"""Writes a small model and its answers for the backend tests, from made-up tenders.

Run from ml/:  uv run python tests/make_model_fixture.py
"""

import json
from pathlib import Path

import numpy as np
import pandas as pd
from test_models import many_tenders

from tenderlens_ml.evaluate.metrics import Array
from tenderlens_ml.features.publication import FEATURES, build_features
from tenderlens_ml.models.export import export_model
from tenderlens_ml.models.single_bid import boosted
from tenderlens_ml.models.train import dataset, fit, predict

TARGET = Path(__file__).parents[2] / "backend/tests/fixtures/model.json"


def plain(row: pd.Series) -> dict[str, object]:
    """Keeps every digit, which to_json would not."""
    return {str(k): None if pd.isna(v) else v for k, v in row.items()}


def main() -> None:
    tenders = many_tenders(2000)
    # Cheap tenders, buyer B and the first months get one bid more often, so there is a pattern.
    chance = 0.5 - 0.4 * tenders["estimated_value"].rank(pct=True)
    chance += 0.25 * tenders["buyer"].eq("B") + 0.2 * tenders["published_at"].dt.month.le(4)
    lucky = np.random.default_rng(0).random(len(tenders)) < chance
    tenders["bid_count"] = np.where(lucky, 1.0, 3.0)
    model = fit(boosted(7, 20), dataset(tenders))
    # Half-known names and a missing value take the less common paths.
    features = build_features(tenders).iloc[::40].copy()
    features.iloc[0, FEATURES.index("buyer")] = "A buyer the model has never seen"
    features.iloc[1, FEATURES.index("log_value")] = float("nan")
    answers: Array = predict(model, features)
    cases = [
        {"features": plain(row), "probability": float(p)}
        for (_, row), p in zip(features.iterrows(), answers, strict=True)
    ]
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    content = {"model": export_model(model, tenders), "cases": cases}
    TARGET.write_text(json.dumps(content, indent=1) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
