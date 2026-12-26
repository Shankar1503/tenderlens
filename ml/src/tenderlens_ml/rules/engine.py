"""Red-flag rules R1 to R7. Every result says what it was based on.

Each rule returns one row per tender with a `result`:
  flagged         worth a human look
  clear           assessed, nothing unusual
  not_assessed    a field it needs is missing, or there are too few similar tenders
  not_applicable  the rule does not make sense for this tender
"""

import tomllib
from collections.abc import Callable, Hashable
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from tenderlens_ml.rules.peers import Level, peer_stats, value_band

Config = dict[str, Any]
Facts = dict[Hashable, Any]
CONFIG_FILE = Path(__file__).with_name("rules.toml")
TOO_FEW = "too few similar tenders"

# From most to least similar. The first group with enough tenders is used.
PEER_LEVELS: list[Level] = [
    ["source", "category", "value_band", "fiscal_year"],
    ["source", "category", "value_band"],
    ["source", "category", "fiscal_year"],
    ["source", "category"],
]
VALUE_LEVELS: list[Level] = [
    ["source", "category", "product_category", "fiscal_year"],
    ["source", "category", "product_category"],
    ["source", "category"],
]


def load_config(path: Path = CONFIG_FILE) -> Config:
    return tomllib.loads(path.read_text(encoding="utf-8"))


def blank(frame: pd.DataFrame) -> pd.DataFrame:
    out = pd.DataFrame(index=frame.index)
    out["result"] = "clear"
    for column in ("reason", "explanation", "peer_group"):
        out[column] = pd.Series(None, index=frame.index, dtype="object")
    out["peer_size"] = np.nan
    return out


def mark(out: pd.DataFrame, rows: pd.Series, result: str, reason: str) -> None:
    out.loc[rows, "result"] = result
    out.loc[rows, "reason"] = reason


def use_peers(out: pd.DataFrame, peers: pd.DataFrame, needed: pd.Series) -> None:
    """Record the peer group used, or mark the row not assessed when there is none."""
    out.loc[needed, "peer_group"] = peers["peer_group"]
    out.loc[needed, "peer_size"] = peers["peer_size"]
    mark(out, needed & peers["peer_size"].isna(), "not_assessed", TOO_FEW)


def flag(
    out: pd.DataFrame, rows: pd.Series, facts: pd.DataFrame, explain: Callable[[Facts], str]
) -> None:
    """Flag these rows. `explain` turns one row of `facts` into a sentence."""
    out.loc[rows, "result"] = "flagged"
    # A Series, not a list, because pandas rejects an empty list when nothing is flagged.
    sentences = [explain(f) for f in facts[rows].to_dict("records")]
    out.loc[rows, "explanation"] = pd.Series(sentences, index=out.index[rows], dtype="object")


def one_bid(tenders: pd.DataFrame, config: Config) -> pd.DataFrame:
    """R1"""
    out = blank(tenders)
    competitive = tenders["tender_type"].isin(config["R1"]["competitive_types"])
    missing = tenders["bid_count"].isna()
    mark(out, missing, "not_assessed", "bid_count is not recorded")
    mark(out, ~competitive, "not_applicable", "not a competitive tender type")
    known = tenders[competitive & (tenders["bid_count"] > 0)]
    single = known.assign(single=known["bid_count"].eq(1).astype(float))
    peers = peer_stats(single, "single", PEER_LEVELS, {"rate": "mean"}, config["min_peers"])
    peers = peers.reindex(tenders.index)
    rows = competitive & tenders["bid_count"].eq(1)
    out.loc[rows, "peer_group"] = peers["peer_group"]
    out.loc[rows, "peer_size"] = peers["peer_size"]

    def explain(f: Facts) -> str:
        text = "This tender received one bid."
        if pd.notna(f["rate"]):
            text += (
                f" {100 * f['rate']:.0f}% of {f['peer_size']:,.0f}"
                " similar tenders also received one."
            )
        return text + " Specialised work or a remote location can explain this."

    flag(out, rows, peers, explain)
    return out


def short_window(tenders: pd.DataFrame, config: Config) -> pd.DataFrame:
    """R2"""
    rule, out, days = config["R2"], blank(tenders), tenders["bidding_window_days"]
    mark(out, days.isna(), "not_assessed", "bidding window is not recorded")
    stats: dict[str, str | float] = {"low": rule["peer_quantile"], "median": "median"}
    peers = peer_stats(tenders, "bidding_window_days", PEER_LEVELS, stats, config["min_peers"])
    use_peers(out, peers, days.notna())
    rows = (days < peers["low"]) & (days <= rule["max_share_of_median"] * peers["median"])
    flag(
        out,
        rows,
        peers.assign(days=days),
        lambda f: (
            f"The bidding window was {f['days']:.1f} days; the typical window for"
            f" {f['peer_size']:,.0f} similar tenders is {f['median']:.1f}."
            " Urgent work can explain this."
        ),
    )
    return out


def restricted_type(tenders: pd.DataFrame, config: Config) -> pd.DataFrame:
    """R3"""
    rule, out, kind = config["R3"], blank(tenders), tenders["tender_type"]
    mark(out, kind.isna(), "not_assessed", "tender type is not recorded")
    is_open = kind.isin(rule["open_types"]).astype(float).where(kind.notna())
    peers = peer_stats(
        tenders.assign(is_open=is_open),
        "is_open",
        PEER_LEVELS,
        {"share": "mean"},
        config["min_peers"],
    )
    restricted = kind.isin(rule["restricted_types"])
    use_peers(out, peers, restricted)
    rows = restricted & (peers["share"] >= rule["min_open_share"])
    flag(
        out,
        rows,
        peers.assign(kind=kind),
        lambda f: (
            f'This tender used the type "{f["kind"]}". {100 * f["share"]:.1f}% of'
            f" {f['peer_size']:,.0f} similar tenders were open."
            " Rules allow restricted tenders in some cases."
        ),
    )
    return out


def title_key(titles: pd.Series) -> pd.Series:
    """The set of words in a title, ignoring order, case, numbers and words like "package"."""
    words = titles.str.lower().str.replace(r"[^a-z]+", " ", regex=True)
    words = words.str.replace(r"\b(?:package|pkg|no|part|phase|group|gr|lot|sl)\b", " ", regex=True)
    return words.str.split().map(lambda parts: " ".join(sorted(set(parts))))


def split_purchase(tenders: pd.DataFrame, config: Config) -> pd.DataFrame:
    """R4. Lots of one notice do not count, and nor do repeats after a cancelled tender."""
    rule, out = config["R4"], blank(tenders)
    key = title_key(tenders["title"])
    failed = tenders["status"].isin(["Cancelled", "Unsuccessful"]) | tenders["bid_count"].eq(0)
    unknown = tenders["status"].isna() & tenders["bid_count"].isna()
    short = key.str.split().map(len) < rule["min_title_words"]
    mark(out, short, "not_assessed", "title is too short to compare")
    mark(out, unknown, "not_assessed", "outcome is not recorded, so a repeat cannot be ruled out")
    mark(out, failed, "not_applicable", "tender was cancelled or received no bids")

    # IDs look like 2020_PWD_16002_215: the last number is the lot within one notice.
    notice = tenders["tender_id"].str.rsplit("_", n=1).str[0]
    use = tenders.assign(key=key, notice=notice)[~(failed | unknown | short)]
    use = use.sort_values(["source", "buyer_chain", "key", "published_at"])
    groups = use.groupby(["source", "buyer_chain", "key"])
    gap = groups["published_at"].diff()
    starts_new = gap.isna() | (gap > pd.Timedelta(days=rule["max_days_apart"]))
    cluster = use.groupby(starts_new.cumsum())
    published = cluster["published_at"]
    facts = pd.DataFrame(
        {
            "notices": cluster["notice"].transform("nunique"),
            "tenders": cluster["tender_id"].transform("size"),
            "days": (published.transform("max") - published.transform("min")).dt.days + 1,
        }
    ).reindex(tenders.index)
    flag(
        out,
        facts["notices"] >= 2,
        facts,
        lambda f: (
            f"{f['tenders']:.0f} tenders with very similar titles were published by this buyer"
            f" in {f['notices']:.0f} separate notices"
            f" {'on the same day' if f['days'] == 1 else f'within {f["days"]:.0f} days'}."
            " Phased work can explain this."
        ),
    )
    return out


def supplier_share(tenders: pd.DataFrame, awards: pd.DataFrame, config: Config) -> pd.DataFrame:
    """R6. Flags the tenders that the high-share supplier was awarded."""
    rule, out = config["R6"], blank(tenders)
    counts = awards.groupby(["buyer_chain", "supplier_key"]).size().rename("won").reset_index()
    counts["total"] = counts.groupby("buyer_chain")["won"].transform("sum")
    counts["share"] = counts["won"] / counts["total"]
    total = tenders["buyer_chain"].map(counts.groupby("buyer_chain")["total"].first())
    has_award = tenders["tender_id"].isin(awards["tender_id"])
    mark(out, total < rule["min_buyer_awards"], "not_assessed", "buyer has too few awards")
    mark(out, ~has_award, "not_assessed", "no award is recorded")
    high = counts[
        (counts["total"] >= rule["min_buyer_awards"])
        & (counts["won"] >= rule["min_supplier_awards"])
        & (counts["share"] >= rule["min_share"])
    ]
    hits = awards.merge(high, on=["buyer_chain", "supplier_key"])
    best = hits.sort_values("share").drop_duplicates("tender_id", keep="last")
    facts = best.set_index("tender_id")[["share", "total"]].reindex(tenders["tender_id"])
    facts.index = tenders.index
    flag(
        out,
        facts["share"].notna(),
        facts,
        lambda f: (
            f"One supplier received {100 * f['share']:.0f}% of this buyer's"
            f" {f['total']:.0f} awards. Few qualified suppliers can explain this."
        ),
    )
    return out


def unusual_value(tenders: pd.DataFrame, config: Config) -> pd.DataFrame:
    """R7. Distance from the peer median on a log scale, in robust standard deviations."""
    out, value = blank(tenders), tenders["estimated_value"]
    usable = value.notna() & tenders["value_currency"].eq("INR")
    mark(out, tenders["value_currency"].isna(), "not_assessed", "currency is not recorded")
    mark(out, value.isna(), "not_assessed", "estimated value is not recorded")
    data = tenders.assign(log=np.log10(value.where(usable)))
    minimum = config["min_peers"]
    centre = peer_stats(data, "log", VALUE_LEVELS, {"median": "median"}, minimum)
    z = pd.Series(np.nan, index=tenders.index)
    # The spread must come from the same peer group as the median.
    for level in VALUE_LEVELS:
        rows = centre["peer_group"].eq(", ".join(level))
        middle = data.groupby(level)["log"].transform("median")
        away = (data["log"] - middle).abs()
        spread = away.groupby([data[c] for c in level]).transform("median")
        z[rows] = 0.6745 * (data["log"] - middle)[rows] / spread[rows].replace(0, np.nan)
    use_peers(out, centre, usable)
    rows = usable & (z.abs() > config["R7"]["max_robust_z"])
    flag(
        out,
        rows,
        centre.assign(value=value, typical=np.power(10, centre["median"])),
        lambda f: (
            f"The estimated value is ₹{f['value']:,.0f}; the typical value for"
            f" {f['peer_size']:,.0f} similar tenders is ₹{f['typical']:,.0f}."
            " Large projects or data entry errors can explain this."
        ),
    )
    return out


def run_rules(tenders: pd.DataFrame, awards: pd.DataFrame, config: Config) -> pd.DataFrame:
    """Apply every rule that covers this source. `tenders` must come from one source."""
    sources = tenders["source"].unique()
    if len(sources) != 1:
        raise ValueError("analyse one source at a time")
    tenders = tenders.assign(
        value_band=value_band(tenders["estimated_value"], config["value_bands"])
    )
    rules: dict[str, Callable[[], pd.DataFrame]] = {
        "R1": lambda: one_bid(tenders, config),
        "R2": lambda: short_window(tenders, config),
        "R3": lambda: restricted_type(tenders, config),
        "R4": lambda: split_purchase(tenders, config),
        "R6": lambda: supplier_share(tenders, awards, config),
        "R7": lambda: unusual_value(tenders, config),
    }
    if config["R5"]["enabled"]:
        raise NotImplementedError("R5 needs a verified threshold before it can be written")
    results = []
    for rule_id, rule in rules.items():
        if sources[0] not in config[rule_id]["sources"]:
            continue
        out = rule()
        out.insert(0, "tender_id", tenders["tender_id"])
        out.insert(1, "source", tenders["source"])
        out.insert(2, "rule_id", rule_id)
        out["severity"] = config[rule_id]["severity"]
        results.append(out)
    return pd.concat(results, ignore_index=True)
