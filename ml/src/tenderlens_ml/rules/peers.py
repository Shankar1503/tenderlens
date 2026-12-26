"""Compare each tender with similar tenders, widening the group when it is too small."""

import numpy as np
import pandas as pd

Level = list[str]


def value_band(values: pd.Series, edges: list[float]) -> pd.Series:
    """Number of band edges at or below the value. Missing values stay missing."""
    band = pd.Series(np.searchsorted(edges, values, side="right"), index=values.index)
    return band.astype("float").where(values.notna())


def peer_stats(
    frame: pd.DataFrame,
    column: str,
    levels: list[Level],
    stats: dict[str, str | float],
    min_peers: int,
) -> pd.DataFrame:
    """For each row, statistics of `column` from the first level with enough peers.

    `stats` maps a new column name to "mean", "median" or a quantile between 0 and 1.
    Adds `peer_size` and `peer_group`, which stay missing if every level is too small.
    """
    result = pd.DataFrame(index=frame.index, columns=[*stats, "peer_size"], dtype="float")
    result["peer_group"] = pd.Series(None, index=frame.index, dtype="object")
    for level in levels:
        groups = frame.groupby(level, dropna=True)[column]
        size = groups.transform("count")
        use = result["peer_size"].isna() & (size >= min_peers)
        if not use.any():
            continue
        for name, stat in stats.items():
            quantile = {"mean": None, "median": 0.5}.get(str(stat), stat)
            value = (
                groups.transform("mean")
                if quantile is None
                else groups.transform("quantile", quantile)
            )
            result.loc[use, name] = value[use]
        result.loc[use, "peer_size"] = size[use]
        result.loc[use, "peer_group"] = ", ".join(level)
    return result
