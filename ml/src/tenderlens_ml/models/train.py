"""Train and evaluate the single-bid model.

Run from ml/:
  uv run python -m tenderlens_ml.models.train          choose a model on validation
  uv run python -m tenderlens_ml.models.train --final  then test it once and save it
"""

import json
import os
import subprocess
import sys
from typing import Any

import joblib
import mlflow
import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.pipeline import Pipeline

from tenderlens_ml.evaluate.explain import global_importance, shap_values
from tenderlens_ml.evaluate.metrics import METRICS, Array, calibration, compare_pr_auc, evaluate
from tenderlens_ml.features.publication import FEATURES, build_features
from tenderlens_ml.ingest.load import prepare
from tenderlens_ml.models.single_bid import CANDIDATES
from tenderlens_ml.paths import DATA_DIR, PROCESSED_DIR, PROJECT_ROOT

TRAIN, VALIDATE, TEST, EXTRA = range(2016, 2019), 2019, 2020, 2022
REPORT = PROJECT_ROOT / "docs/model-results.json"
MODEL_FILE = PROCESSED_DIR / "single_bid_model.joblib"


def dataset(tenders: pd.DataFrame) -> pd.DataFrame:
    """Features and target for tenders with a known positive bid count."""
    data = build_features(tenders)
    data["y"] = tenders["bid_count"].eq(1).astype(float)
    data["fiscal_year"] = tenders["fiscal_year"]
    data["notice"] = tenders["tender_id"].str.rsplit("_", n=1).str[0]
    return data[tenders["bid_count"] > 0]


def predict(model: Pipeline, data: pd.DataFrame) -> Array:
    return np.asarray(model.predict_proba(data[FEATURES])[:, 1], dtype=float)


def fit(model: Pipeline, data: pd.DataFrame) -> Pipeline:
    return clone(model).fit(data[FEATURES], data["y"])


def choose(train: pd.DataFrame, valid: pd.DataFrame) -> tuple[str, Pipeline, dict[str, Any]]:
    """Best setting of each kind, then the simplest kind unless a stronger one is clearly better."""
    y = valid["y"].to_numpy()
    best: dict[str, tuple[Pipeline, Array]] = {}
    report: dict[str, Any] = {}
    for kind, candidates in CANDIDATES.items():
        scored = []
        for candidate in candidates:
            p = predict(fit(candidate, train), valid)
            scored.append((METRICS["pr_auc"](y, p, np.ones(len(y))), candidate, p))
        _, model, p = max(scored, key=lambda item: item[0])
        best[kind] = (model, p)
        report[kind] = evaluate(y, p, valid["notice"])
    chosen = "baseline"
    report["comparisons"] = {}
    for kind in ("logistic", "lightgbm"):
        result = compare_pr_auc(y, best[chosen][1], best[kind][1], valid["notice"])
        report["comparisons"][f"{kind} minus {chosen}"] = result
        low = result["ci95"]
        if isinstance(low, list) and low[0] > 0:
            chosen = kind
    report["chosen"] = chosen
    settings = best[chosen][0].named_steps["model"].get_params()
    report["settings"] = {
        k: settings[k] for k in ("alpha", "num_leaves", "n_estimators") if k in settings
    }
    return chosen, best[chosen][0], report


def by_group(data: pd.DataFrame, p: Array, column: str) -> dict[str, Any]:
    result = {}
    for name, rows in data.assign(p=p).groupby(column):
        if len(rows) >= 100 and rows["y"].sum() >= 20:
            result[str(name)] = evaluate(rows["y"].to_numpy(), rows["p"].to_numpy(), rows["notice"])
    return result


def git_commit() -> str:
    """The current commit, or "unknown" where Git is missing, as in the Docker image."""
    command = ["git", "rev-parse", "--short", "HEAD"]
    try:
        return subprocess.run(command, capture_output=True, text=True, check=True).stdout.strip()
    except OSError, subprocess.CalledProcessError:
        return "unknown"


def log_run(report: dict[str, Any], final: bool) -> None:
    os.environ.setdefault("MLFLOW_ALLOW_FILE_STORE", "true")  # plain files need no database
    mlflow.set_tracking_uri((PROJECT_ROOT / "ml/mlruns").as_uri())
    mlflow.set_experiment("single-bid")
    manifest = json.loads((DATA_DIR / "manifest.json").read_text(encoding="utf-8"))
    with mlflow.start_run(run_name="final" if final else "validation"):
        mlflow.set_tag("git_commit", git_commit())
        mlflow.log_params({f"sha256_{k}": v["sha256"] for k, v in manifest.items()})
        mlflow.log_param("years_train", list(TRAIN))
        mlflow.log_param("years_validate", VALIDATE)
        mlflow.log_param("years_test", TEST if final else "not used")
        mlflow.log_param("features", ",".join(FEATURES))
        mlflow.log_param("chosen", report["validation"]["chosen"])
        mlflow.log_params(report["validation"]["settings"])
        parts = {"validation": report["validation"][report["validation"]["chosen"]]}
        if final:
            parts["test"] = report["test"]
        for part, scores in parts.items():
            for name in METRICS:
                mlflow.log_metric(f"{part}_{name}", scores[name]["value"])


def main() -> None:
    final = "--final" in sys.argv[1:]
    data = dataset(prepare()["tenders_assam"].rows)
    year = data["fiscal_year"]
    train, valid = data[year.isin(TRAIN)], data[year == VALIDATE]
    chosen, model, validation = choose(train, valid)
    report: dict[str, Any] = {"validation": validation}
    if final:
        # Settings are fixed now, so the validation year can be used for training too.
        fitted = fit(model, data[year <= VALIDATE])
        test = data[year == TEST]
        p = predict(fitted, test)
        report["test"] = evaluate(test["y"].to_numpy(), p, test["notice"])
        report["test_calibration"] = calibration(test["y"].to_numpy(), p)
        report["test_by_category"] = by_group(test, p, "category")
        extra = data[year == EXTRA]
        report["extra_2022"] = evaluate(
            extra["y"].to_numpy(), predict(fitted, extra), extra["notice"]
        )
        if chosen == "lightgbm":
            report["global_shap"] = global_importance(shap_values(fitted, test)[0])
        joblib.dump(fitted, MODEL_FILE)
        REPORT.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps(report, indent=1))
    log_run(report, final)
    print("Chosen:", chosen, "| tested once" if final else "| test year not used")


if __name__ == "__main__":
    main()
