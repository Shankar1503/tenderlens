"""SHAP values from LightGBM itself. They explain the model, not the cause of a single bid."""

import numpy as np
import pandas as pd
from sklearn.pipeline import Pipeline

from tenderlens_ml.features.publication import CATEGORICAL, FEATURES


def original_name(column: str) -> str:
    """cat__buyer_PWD belongs to buyer, but num__buyer_past_tenders is its own feature."""
    kind, name = column.split("__", 1)
    if kind == "cat":
        return next(c for c in CATEGORICAL if name.startswith(c + "_"))
    return name


def shap_values(model: Pipeline, features: pd.DataFrame) -> tuple[pd.DataFrame, float]:
    """Effect of each feature on the log-odds for each row, and the starting value.

    One category becomes many yes/no columns inside the model. Their effects are added
    together, so that each original feature has one number.
    """
    prepare, booster = model.named_steps["prepare"], model.named_steps["model"]
    raw = np.asarray(booster.predict(prepare.transform(features[FEATURES]), pred_contrib=True))
    owner = [original_name(str(n)) for n in prepare.get_feature_names_out()]
    effects = pd.DataFrame(raw[:, :-1].T).groupby(np.array(owner)).sum().T
    effects.index = features.index
    return effects[FEATURES], float(raw[0, -1])


def global_importance(effects: pd.DataFrame) -> dict[str, float]:
    mean = effects.abs().mean().sort_values(ascending=False)
    return {str(k): round(float(v), 4) for k, v in mean.items()}
