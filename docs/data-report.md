# Data report (Phase 1)

Measured on 2026-12-26. Unless a line says "one-off check", the number is in [data-profile.json](data-profile.json), which `python -m tenderlens_ml.validate.profile` rebuilds. File sources and SHA-256 values are in `data/manifest.json`.

These counts are from before cleaning. Cleaning later removed 2 test tenders from FY2019, both with bids, so the site shows 39,409 Assam tenders and 26,601 with a known bid count.

## Recommendation: go, with a changed test year
Assam has enough reliable single-bid labels for FY2016 to FY2020: 26,603 tenders with a known positive bid count, of which 3,638 (13.7%) had one bid. FY2021 to FY2023 is not comparable (see below), so the main test year should be **FY2020**, not the newest year.

| Use | Fiscal years | Tenders with bids | Single-bid |
|---|---|---|---|
| Train | 2016 to 2018 | 15,287 | 2,357 (15.4%) |
| Validate | 2019 | 5,137 | 637 (12.4%) |
| Test once | 2020 | 6,179 | 644 (10.4%) |
| Extra check, reported separately | 2022 | 5,967 | 435 (7.3%) |

## Assam
**Size:** 39,500 files after skipping a second, identical copy of 9,209 files inside the zip (one-off check). 89 repeated tender IDs leave **39,411 tenders**, published from 5 April 2016 to 16 May 2023.

### Bid counts
| FY | Tenders | Count missing | Zero bids | Positive | Single-bid | Rate |
|---|---|---|---|---|---|---|
| 2016 | 1,625 | 0 | 155 | 1,470 | 155 | 10.5% |
| 2017 | 6,330 | 0 | 692 | 5,638 | 671 | 11.9% |
| 2018 | 9,531 | 0 | 1,352 | 8,179 | 1,531 | 18.7% |
| 2019 | 6,017 | 0 | 880 | 5,137 | 637 | 12.4% |
| 2020 | 6,783 | 0 | 604 | 6,179 | 644 | 10.4% |
| 2021 | 746 | 91 | 0 | 655 | 18 | 2.7% |
| 2022 | 8,096 | 2,129 | 0 | 5,967 | 435 | 7.3% |
| 2023 | 283 | 198 | 0 | 85 | 3 | 3.5% |

**Where the counts come from.** The raw zip lists bids only for its 2022-23 files. Counts for the earlier files come from the publisher's processed v2 file.

**Can the earlier counts be trusted?** 87 tenders have both a publisher count and a raw bidder list. The two agree for **85**. That is good evidence, but the sample is small and covers only tenders published in FY2018 to FY2020.

**Counts that are not used** (one-off checks):
- The publisher's v2 counts for 2022-23 match the raw bidder lists for only 171 of 1,393 tenders.
- The publisher's newer `current` file has no count below 2, so single-bid tenders cannot be seen in it.

**Why FY2021 to FY2023 is not comparable**
- FY2021 has only 746 tenders, so most of that year appears to be absent.
- 2,418 tenders have no bid count. Of the 2,419 files without a bidder list, 1,344 are marked cancelled or retendered (one-off check).
- In earlier years, cancelled tenders had a single-bid rate of 33.8%, against 7.5% for completed ones. Losing cancelled tenders therefore pushes the later rate down.

**Limits of the label**
- Cancellation may partly be a result of receiving one bid. Status must never be a model feature.
- The largest bid count is 1,410. Counts above 50 need a look in Phase 2.

### Dates
- Every publish, deadline and opening date parses.
- There **is** a true bid submission deadline, so the bidding window is exact, not approximate. Median 14.2 days; the middle 90% run from 5.2 to 36.1 days.
- 19 windows are negative and 35 exceed 180 days. Phase 2 will reject or explain them.
- "Tender Validity in Days" is bid validity, not days open: 28,210 tenders say 180, and its correlation with the real window is 0.02.

### Values, types and buyers
- Estimated value: 3,497 missing and 1,884 zero. Zero is treated as missing. Median above zero: about ₹98 lakh. Presence falls to 72.2% in FY2020.
- Tender types: 38,857 Open, 369 Limited, 120 Open Limited, 40 Global, 21 Single, 4 Auction.
- 84% are Works. There are 106 top-level buyers; the largest has 30% of tenders.
- 8,909 tenders share a buyer and title with another. Many may be repeat tenders after a cancellation.
- 3,610 tenders, all in the 2022-23 files, have an award.

## Himachal Pradesh
- **3,791 tenders and 4,211 awards**, May 2012 to July 2020. 55% were published in FY2017. No repeated tender IDs.
- It is described as health data, but 97% are Works and the largest buyer is the PWD with 2,133 awards.
- It has a bid count for 99.5% of tenders: 128 had one bid. The specification did not expect this.
- Tender currency is missing for 87.9%. Award currency is present for all awards (4,210 INR, 1 USD); 126 award values are zero.
- 3,788 of 3,791 tender types are "limited". The publisher's README for Assam says its processed files rename Open to limited, so this almost certainly means Open.
- Supplier names are free text: 1,858 spellings, 1,730 after basic cleaning. Common personal names may merge different people, and there is no supplier ID.
- 47 of 114 buyers have 10 or more awards.

## Which flags are possible
| Rule | Assam | Himachal Pradesh |
|---|---|---|
| R1 one bid | Yes | Possible: 128 cases |
| R2 short window | Yes, with exact dates | Possible |
| R3 restricted type | Yes: about 510 Limited, Open Limited or Single tenders | No: types are not usable |
| R4 possible split purchase | Yes, but repeat tenders must be excluded | Limited: 198 repeated titles (one-off check) |
| R5 just below a threshold | Only if an official threshold is verified | Same, and the currency must be assumed |
| R6 supplier share | Possible for 2022-23 awards | Yes, for the 47 larger buyers |
| R7 unusual value | Yes, where value is above zero | Weak: 88% have no currency |

Version 1 follows the specification: R1 and R2 on Assam, R6 on Himachal Pradesh.

## Privacy
The raw files contain names of officials and individual contractors. Officials' names are not loaded. No personal names appear in this report or in the repository.

## Differences from the specification
1. A true closing date exists, so "approximate bidding window" is not needed.
2. Assam does have bidder names and awards, for 2022-23 only.
3. A second Assam file is needed for the earlier bid counts.
4. The test year is FY2020 instead of the newest year.
