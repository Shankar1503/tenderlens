"""Similar tenders by title, using TF-IDF, and a sheet of pairs for a person to label."""

import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix
from sklearn.feature_extraction.text import TfidfVectorizer

SEED = 0
CHUNK = 500


def title_vectors(titles: pd.Series) -> csr_matrix:
    vectorizer = TfidfVectorizer(
        ngram_range=(1, 2), sublinear_tf=True, min_df=2, dtype=np.float32, strip_accents="unicode"
    )
    return csr_matrix(vectorizer.fit_transform(titles))


def most_similar(tenders: pd.DataFrame, top: int = 5, floor: float = 0.3) -> pd.DataFrame:
    """Up to `top` similar tenders from the same source, best first."""
    vectors, ids = title_vectors(tenders["title"]), tenders["tender_id"].to_numpy()
    rows = []
    for start in range(0, len(ids), CHUNK):
        scores = (vectors[start : start + CHUNK] @ vectors.T).toarray()
        scores[np.arange(len(scores)), np.arange(start, start + len(scores))] = -1  # itself
        best = np.argpartition(-scores, min(top, len(ids) - 1), axis=1)[:, :top]
        for i, columns in enumerate(best):
            for j in sorted(columns, key=lambda c: (-scores[i, c], ids[c])):
                if scores[i, j] >= floor:
                    rows.append((ids[start + i], ids[j], round(float(scores[i, j]), 3)))
    return pd.DataFrame(rows, columns=["tender_id", "similar_id", "similarity"])


def pairs_to_label(tenders: pd.DataFrame, count: int = 100) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Pairs of different titles from weak to strong similarity, and their scores separately.

    The scores stay out of the sheet, so that they cannot influence the person labelling it.
    """
    # A title that is only a code, such as "BR-1000/LAC-93/108", cannot be judged by a person.
    readable = tenders["title"].str.count(r"\b[A-Za-z]{3,}\b") >= 5
    titles = tenders[readable].drop_duplicates("title").sample(6000, random_state=SEED)
    vectors = title_vectors(titles["title"])
    rng = np.random.default_rng(SEED)
    text = titles["title"].to_numpy()
    found: list[tuple[str, str, float]] = []
    bands = [(0.05, 0.25), (0.25, 0.45), (0.45, 0.65), (0.65, 0.95)]
    order = rng.permutation(len(titles))
    for band, (low, high) in enumerate(bands):
        wanted = (band + 1) * count // len(bands)
        for i in order[band :: len(bands)]:
            if len(found) >= wanted:
                break
            scores = (vectors[i] @ vectors.T).toarray()[0]
            options = np.flatnonzero((scores >= low) & (scores < high))
            if len(options):
                j = rng.choice(options)
                found.append((text[i], text[j], round(float(scores[j]), 3)))
    pairs = pd.DataFrame(found, columns=["title_a", "title_b", "tfidf"])
    pairs = pairs.sample(frac=1, random_state=SEED).reset_index(drop=True)
    pairs.insert(0, "pair_id", pairs.index + 1)
    sheet = pairs[["pair_id", "title_a", "title_b"]].assign(similar="")
    return sheet, pairs[["pair_id", "tfidf"]]
