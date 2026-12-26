# Model card

Measured on 2026-12-26. Every number comes from [model-results.json](model-results.json) or [score-results.json](score-results.json), unless a line says otherwise. Square brackets hold 95% intervals.

**In short:** the single-bid model is weak. It is better than guessing, but not good enough to judge one tender. The priority score does not use it.

## 1. Single-bid model
**Question:** on the day an Assam tender is published, how likely is it to receive exactly one bid?

**Not for:** deciding that anything is wrong. One bid can have an ordinary reason, such as specialised work or a remote place.

### Data
Assam tenders with a known bid count of at least 1. The split is by financial year, never random.

| Part | Years | Tenders | Single bid |
|---|---|---|---|
| Train | 2016-17 to 2018-19 | 15,287 | 15.4% |
| Validate | 2019-20 | 5,135 | 12.4% |
| Test, used once | 2020-21 | 6,179 | 10.4% |
| Extra check | 2022-23 | 5,967 | 7.3% |

After the settings were fixed, the model was trained again on 2016-17 to 2019-20 and then tested.

### Features
Category, product category, tender type, buyer, estimated value, whether the value is missing, bid validity, month, words in the title, the buyer's earlier tenders and single-bid rate, and the product category's earlier single-bid rate.

- History counts a tender only if its bids were opened before the new tender was published.
- **The bidding window is left out.** The data holds only the final deadline, and 22% of these tenders had a date change after publication.
- Tests fail if a field recorded after publication can change a feature.

### Choosing the model (validation year)
| Model | PR-AUC | ROC-AUC | Brier (lower is better) |
|---|---|---|---|
| Baseline, same rate for all | 0.124 | 0.500 | 0.110 |
| Logistic regression | 0.137 [0.116, 0.165] | 0.537 | 0.118 |
| LightGBM | 0.165 [0.134, 0.203] | 0.576 | 0.117 |

LightGBM beat logistic regression by 0.028 PR-AUC [0.007, 0.051]. The interval excludes zero, so LightGBM was chosen. The gain is a little optimistic, because the same year also picked its settings. Both models had a worse Brier score than the baseline, so their probabilities were off.

I also tried contract terms, location, number of lots, recent history and title text, on 2018-19 and 2019-20. Nothing helped clearly in both years, so the simpler feature list stayed. That trial was a one-off script and is not in the repository.

### Test result
| Measure | 2020-21 (test) | 2022-23 (extra) |
|---|---|---|
| Single-bid rate, which is also the PR-AUC of guessing | 0.104 | 0.073 |
| PR-AUC | 0.148 [0.121, 0.186] | 0.121 [0.082, 0.169] |
| ROC-AUC | 0.615 [0.577, 0.651] | 0.570 [0.504, 0.640] |
| Brier score | 0.093 [0.082, 0.106] | 0.071 [0.058, 0.085] |
| Single bids in the top 5% | 18.8% [14.2%, 23.7%] | 13.2% [8.4%, 19.2%] |

| Test category | Tenders | Single-bid rate | PR-AUC |
|---|---|---|---|
| Works | 5,388 | 10.6% | 0.151 [0.121, 0.190] |
| Goods | 590 | 10.5% | 0.205 [0.122, 0.343] |

Services had 201 tenders but only 13 single bids, too few to report.

**Calibration:** the tenders are split into ten equal groups by predicted chance.

| Group | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Predicted | 1.4% | 4.4% | 5.8% | 6.9% | 8.2% | 9.6% | 11.1% | 13.3% | 16.8% | 26.1% |
| Actual | 2.3% | 8.6% | 7.6% | 9.4% | 8.9% | 10.7% | 13.3% | 12.9% | 11.8% | 18.8% |

High predictions are too high. The app should show a rank with a warning, not a precise percentage.

### What drives it
SHAP values explain the model, not the cause of a single bid. The largest average effects are the buyer's earlier single-bid rate (0.50), its number of earlier tenders (0.41) and the buyer's name (0.16). The model mostly remembers buyers, so it will be weaker for new ones. LightGBM calculates these values itself. Each prediction is saved with its three largest effects.

### Limits
- One state, and only tenders with a known bid count.
- The single-bid rate falls over time, so old data misleads the model.
- Value and other fields are the latest published version. A later correction cannot be seen.
- The intervals resample whole notices, but not whole buyers, so they may be too narrow.

## 2. Anomaly model
An Isolation Forest looks for unusual combinations of value, value against the product's typical value, bidding window, validity, bid count, and publishing time. It runs after bids are opened, so it may use bid counts. Each state has its own model.

**Sanity check, not accuracy.** There are no true labels. I gave 300 tenders extreme values and windows and looked for them again.

| | Assam | Himachal Pradesh |
|---|---|---|
| Found in the top 5% (5% by chance) | 52% | 18.7% |
| ROC-AUC | 0.947 | 0.909 |

**Weak spot:** many of the 50 most unusual Assam tenders have a value of ₹500 to ₹8,000 for clearly larger purchases. Those look like data-entry problems. The planned review of these 50 by a person has not been done.

## 3. Similar titles
TF-IDF finds up to five similar titles for each tender in the same state. It matches words, not meaning. The planned comparison with a sentence-transformer needs 100 labelled pairs, which do not exist yet. So there is no quality number.

## 4. Priority score, 0 to 100
`score = 70% rule severity + 30% anomaly`. The weights are in `ml/src/tenderlens_ml/rules/score.toml` and are my judgement. The single-bid probability is kept separate. An "evidence" value shows how much of the rule check was possible: it is below half for 437 Assam and 194 Himachal Pradesh tenders.

**How stable is the top 100?** Each weight and each rule's severity moved by 20%, one at a time.

| | Assam | Himachal Pradesh |
|---|---|---|
| Kept in the worst case | 63 of 100 | 59 of 100 |
| Changes that kept at least 85 | 11 of 14 | 7 of 10 |

The order depends on the weights, so read it as "look here first" and not as an exact ranking.

## Run it again
In `ml/`:
```sh
uv run python -m tenderlens_ml.models.train --final
uv run python -m tenderlens_ml.models.predict
uv run python -m tenderlens_ml.models.run_unsupervised
```
The random seed is 0. Without `--final`, training stops before the test year. Do not tune anything after seeing the test result.
