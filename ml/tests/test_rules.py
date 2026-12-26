"""Each rule is tested on a flagged, a clear and a missing-data case."""

from typing import Any

import pandas as pd
import pytest

from tenderlens_ml.rules.buyer_rates import buyer_rates
from tenderlens_ml.rules.engine import load_config, run_rules
from tenderlens_ml.rules.peers import peer_stats

CONFIG = load_config()
NO_AWARDS = pd.DataFrame({"tender_id": [], "buyer_chain": [], "supplier_key": []})


def tender(number: int, **changes: Any) -> dict[str, Any]:
    row = {
        "tender_id": f"2019_PWD_{number}_1",
        "source": "assam",
        "title": f"Work {number}",
        "buyer": "PWD",
        "buyer_chain": "PWD",
        "tender_type": "Open Tender",
        "category": "Works",
        "product_category": "Civil Works",
        "published_at": pd.Timestamp("2019-05-01", tz="Asia/Kolkata"),
        "bidding_window_days": 20.0,
        "fiscal_year": 2019,
        "bid_count": 4.0,
        # Slightly different values, so that the peer group has a normal spread.
        "estimated_value": 4_000_000.0 + 10_000 * (number % 50),
        "value_currency": "INR",
        "status": "Completed",
    }
    return row | changes


def check(rule: str, *special: dict[str, Any], awards: pd.DataFrame = NO_AWARDS) -> pd.DataFrame:
    """Results of one rule for the special tenders, judged next to 40 ordinary ones."""
    source = special[0].get("source", "assam")
    ordinary = [tender(1000 + i, source=source) for i in range(40)]
    rows = [tender(i + 1, **changes) for i, changes in enumerate(special)]
    flags = run_rules(pd.DataFrame(ordinary + rows), awards, CONFIG)
    flags = flags[flags["rule_id"] == rule].set_index("tender_id")
    return flags.loc[[row["tender_id"] for row in rows]]


@pytest.mark.parametrize(
    ("rule", "flagged", "clear", "missing"),
    [
        ("R1", {"bid_count": 1.0}, {"bid_count": 2.0}, {"bid_count": None}),
        (
            "R2",
            {"bidding_window_days": 5.0},
            {"bidding_window_days": 19.0},
            {"bidding_window_days": None},
        ),
        ("R3", {"tender_type": "Limited"}, {"tender_type": "Open Tender"}, {"tender_type": None}),
        (
            "R7",
            {"estimated_value": 9e9},
            {"estimated_value": 4_100_000.0},
            {"estimated_value": None},
        ),
    ],
)
def test_single_tender_rules(
    rule: str, flagged: dict[str, Any], clear: dict[str, Any], missing: dict[str, Any]
) -> None:
    results = check(rule, flagged, clear, missing)
    assert results["result"].tolist() == ["flagged", "clear", "not_assessed"]
    assert results["explanation"].notna().tolist() == [True, False, False]
    assert "not recorded" in results["reason"].iloc[2]
    assert results["peer_size"].iloc[0] >= CONFIG["min_peers"]


def test_r1_ignores_zero_bids_and_types_without_competition() -> None:
    results = check("R1", {"bid_count": 0.0}, {"bid_count": 1.0, "tender_type": "Single"})
    assert results["result"].tolist() == ["clear", "not_applicable"]


ROAD = "Repair of Example Road"


def test_r4_flags_similar_titles_in_separate_notices() -> None:
    results = check("R4", {"title": f"{ROAD} Package 1"}, {"title": f"{ROAD.upper()} (Package 2)"})
    assert results["result"].tolist() == ["flagged", "flagged"]
    assert "2 separate notices" in results["explanation"].iloc[0]


@pytest.mark.parametrize(
    "second",
    [
        {"title": "Supply of Example School Desks"},
        {"title": ROAD, "tender_id": "2019_PWD_1_2"},  # another lot of the same notice
        {"title": ROAD, "buyer_chain": "Another buyer"},
        {"title": ROAD, "published_at": pd.Timestamp("2019-07-01", tz="Asia/Kolkata")},
    ],
)
def test_r4_clear_cases(second: dict[str, Any]) -> None:
    assert check("R4", {"title": ROAD}, second)["result"].tolist() == ["clear", "clear"]


def test_r4_does_not_count_a_repeat_after_a_cancelled_tender() -> None:
    results = check("R4", {"title": ROAD, "status": "Cancelled"}, {"title": ROAD})
    assert results["result"].tolist() == ["not_applicable", "clear"]


def test_r4_missing_data() -> None:
    results = check("R4", {"title": ROAD, "status": None, "bid_count": None}, {"title": "Road"})
    assert results["result"].tolist() == ["not_assessed", "not_assessed"]


def test_r5_stays_off_until_a_threshold_is_verified() -> None:
    assert CONFIG["R5"]["enabled"] is False
    flags = run_rules(pd.DataFrame([tender(1)]), NO_AWARDS, CONFIG)
    assert "R5" not in set(flags["rule_id"])


def make_awards(buyer: str, suppliers: list[str], first: int) -> pd.DataFrame:
    return pd.DataFrame(
        {
            "tender_id": [f"2019_PWD_{first + i}_1" for i in range(len(suppliers))],
            "buyer_chain": buyer,
            "supplier_key": suppliers,
        }
    )


def test_r6_flagged_clear_and_missing() -> None:
    concentrated = make_awards("A", ["top"] * 6 + [f"s{i}" for i in range(6)], 1)
    spread = make_awards("B", [f"s{i}" for i in range(12)], 101)
    small = make_awards("C", ["top"] * 6, 201)
    awards = pd.concat([concentrated, spread, small])
    rows = [
        tender(0, source="hp_health", tender_id=tender_id, buyer_chain=buyer)
        for tender_id, buyer in zip(awards["tender_id"], awards["buyer_chain"], strict=True)
    ]
    rows.append(tender(999, source="hp_health", buyer_chain="A"))
    flags = run_rules(pd.DataFrame(rows), awards, CONFIG)
    result = flags[flags["rule_id"] == "R6"].set_index("tender_id")["result"]
    assert result["2019_PWD_1_1"] == "flagged"  # won by the top supplier
    assert result["2019_PWD_12_1"] == "clear"  # same buyer, another supplier
    assert result["2019_PWD_101_1"] == "clear"
    assert result["2019_PWD_201_1"] == "not_assessed"  # only 6 awards in total
    assert result["2019_PWD_999_1"] == "not_assessed"  # no award


def test_r7_needs_a_currency() -> None:
    results = check("R7", {"estimated_value": 9e9, "value_currency": None})
    assert results["reason"].tolist() == ["currency is not recorded"]


def test_two_states_are_never_mixed() -> None:
    mixed = pd.DataFrame([tender(1), tender(2, source="hp_health")])
    with pytest.raises(ValueError, match="one source"):
        run_rules(mixed, NO_AWARDS, CONFIG)


def test_peers_widen_only_when_the_group_is_too_small() -> None:
    frame = pd.DataFrame({"a": ["x"] * 5, "b": [1, 1, 1, 2, None], "v": [1.0, 2, 3, 10, 20]})
    result = peer_stats(frame, "v", [["a", "b"], ["a"]], {"mid": "median"}, min_peers=3)
    assert result["peer_group"].tolist() == ["a, b"] * 3 + ["a"] * 2
    assert result["mid"].tolist() == [2, 2, 2, 3, 3]
    too_few = peer_stats(frame, "v", [["a"]], {"mid": "median"}, min_peers=6)
    assert too_few["peer_size"].isna().all()


def test_a_tiny_buyer_does_not_top_the_ranking() -> None:
    def bids(buyer: str, single: int, total: int) -> list[dict[str, Any]]:
        counts = [1.0] * single + [3.0] * (total - single)
        return [{"buyer": buyer, "bid_count": count} for count in counts]

    rows = bids("tiny", 1, 1) + bids("large", 90, 200)
    for i in range(20):
        rows += bids(f"usual {i}", 8 + i % 5, 100)
    table = buyer_rates(pd.DataFrame(rows))
    assert table["buyer"].iloc[0] == "large"
    tiny = table.set_index("buyer").loc["tiny"]
    assert tiny["raw_rate"] == 1
    assert tiny["adjusted_rate"] < 0.5
    assert (table["low"] < table["adjusted_rate"]).all()
    assert (table["adjusted_rate"] < table["high"]).all()
