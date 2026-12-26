"""The three candidate models for "will this tender receive only one bid?"."""

from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from tenderlens_ml.features.publication import CATEGORICAL, NUMERIC

SEED = 0


def preprocess() -> ColumnTransformer:
    """Everything here is learned from the training rows only."""
    # Names seen fewer than 50 times share one "infrequent" column, as do unseen names.
    encode = OneHotEncoder(
        handle_unknown="infrequent_if_exist", min_frequency=50, sparse_output=False
    )
    scale = make_pipeline(SimpleImputer(strategy="median"), StandardScaler())
    return ColumnTransformer(
        [("cat", encode, CATEGORICAL), ("num", scale, NUMERIC)], sparse_threshold=0
    )


def baseline() -> Pipeline:
    return Pipeline([("prepare", preprocess()), ("model", DummyClassifier(strategy="prior"))])


def logistic(alpha: float) -> Pipeline:
    """A larger alpha means stronger regularisation."""
    model = LogisticRegression(alpha=alpha, max_iter=5000)
    return Pipeline([("prepare", preprocess()), ("model", model)])


def boosted(leaves: int, trees: int) -> Pipeline:
    from lightgbm import LGBMClassifier

    model = LGBMClassifier(
        num_leaves=leaves,
        n_estimators=trees,
        learning_rate=0.03,
        min_child_samples=100,
        subsample=0.8,
        subsample_freq=1,
        colsample_bytree=0.8,
        reg_lambda=5.0,
        random_state=SEED,
        n_jobs=4,
        deterministic=True,
        force_row_wise=True,
        verbose=-1,
    )
    return Pipeline([("prepare", preprocess()), ("model", model)])


CANDIDATES = {
    "baseline": [baseline()],
    "logistic": [logistic(alpha) for alpha in (1.0, 10.0, 100.0)],
    "lightgbm": [boosted(leaves, trees) for leaves in (7, 15, 31) for trees in (150, 400)],
}
