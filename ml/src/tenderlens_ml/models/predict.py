"""Save the single-bid probability and its main reasons for tenders after the training years.

Also saves the model as plain JSON, which the loader sends to MongoDB for the API.

Run from ml/, after train --final:  uv run python -m tenderlens_ml.models.predict
"""

import json

import joblib
import pandas as pd

from tenderlens_ml.evaluate.explain import shap_values
from tenderlens_ml.features.publication import FEATURES, build_features
from tenderlens_ml.ingest.load import prepare
from tenderlens_ml.ingest.results import MODEL_JSON
from tenderlens_ml.models.export import model_document
from tenderlens_ml.models.train import MODEL_FILE, TEST
from tenderlens_ml.paths import PROCESSED_DIR


def main() -> None:
    tenders = prepare()["tenders_assam"].rows
    # Earlier tenders trained the model, so its predictions for them would look too good.
    features = build_features(tenders)[tenders["fiscal_year"] >= TEST]
    model = joblib.load(MODEL_FILE)
    effects, _ = shap_values(model, features)
    top = effects.abs().rank(axis=1, ascending=False, method="first") <= 3
    result = pd.DataFrame(
        {
            "tender_id": tenders.loc[features.index, "tender_id"],
            "single_bid_probability": model.predict_proba(features[FEATURES])[:, 1].round(4),
            "main_effects": [
                {k: round(float(v), 3) for k, v in row[keep].items()}
                for (_, row), (_, keep) in zip(effects.iterrows(), top.iterrows(), strict=True)
            ],
        }
    )
    result.to_json(PROCESSED_DIR / "predictions.jsonl", orient="records", lines=True)
    document = model_document(model, tenders, result, TEST)
    (PROCESSED_DIR / MODEL_JSON).write_text(json.dumps(document), encoding="utf-8")
    print("Predictions saved:", len(result))


if __name__ == "__main__":
    main()
