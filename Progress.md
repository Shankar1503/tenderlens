# Progress

**Current phase:** 5 (Backend). The API is written. It still needs a CI run with MongoDB, the full load, and the 500 ms speed check.

## Done
- 2026-12-26: Phase 0. Skeletons, docs, commit hooks and CI. CI passed.
- 2026-12-26: Phase 1. Both datasets downloaded with a manifest, tested readers, `docs/data-report.md`. Approved by the owner.
- 2026-12-26: Phase 2 code. Cleaning, validation, migration 001, repeatable loader. The dry run accounts for every raw row. MongoDB tests pass in CI.
- 2026-12-26: Phase 3. 9 SQL queries, rules R1 to R4, R6 and R7, adjusted buyer rates, `docs/analysis.md`.
- 2026-12-26: Phase 4. Single-bid model (weak: test ROC-AUC 0.61), anomaly model, TF-IDF similar titles, priority score, `docs/model-card.md`. The test year has been used and must not be used for tuning.
- 2026-12-26: Phase 5 code. API for tenders, buyers, suppliers, overview and predictions, sign-in, reviews and OpenAPI documentation. Node and Python predictions agree on 3,000 real tenders.

## Next 3 tasks
1. Owner creates a free MongoDB Atlas database and puts its address in `MONGODB_URI` in `.env`.
2. Run `npm run migrate`, load the full data twice, confirm the counts do not change, and check that lists answer in under 500 ms.
3. Owner fills the `similar` column (1 or 0) in `data/labels/title_pairs.csv`, and reviews `data/processed/anomaly_top50.csv`. Then Phase 6: the frontend.

## Blockers
- **The full load and the speed check need MongoDB.** Smart App Control blocks `mongod.exe` on this machine, because MongoDB does not sign it. Atlas, WSL or Docker would work.
- **The sentence-transformer needs Linux (WSL or Docker) and the labels.** Smart App Control also blocks PyTorch.

## Decisions
- 2026-12-26: MERN replaces FastAPI and PostgreSQL. Python stays for ML. DuckDB runs the SQL analysis.
- 2026-12-26: Assam comes from the raw zip. Bid counts for 2016-21 come from the publisher's v2 file (85 of 87 shared tenders agree). Its 2022-23 counts are not used.
- 2026-12-26: train FY2016-18, validate FY2019, test FY2020, report FY2022 separately.
- 2026-12-26: Python 3.14, because Windows blocks uv's unsigned 3.12. TypeScript 6.0, because `typescript-eslint` does not support 7.
- 2026-12-26: R5 is disabled, because no official threshold could be verified.
- 2026-12-26: the bidding window is not a model feature, because it contains later deadline changes. The single-bid probability stays out of the priority score.
- 2026-12-26: the model runs in Node from exported data, so there is no Python server. Month values are exported, because the trees split on their last digit.
- Later: Playwright in Phase 6, Docker Compose when MongoDB is first needed.

## Last test results (2026-12-26, local, Windows)
- ML: Ruff and mypy pass. 57 tests passed, 3 skipped (need MongoDB).
- Backend: lint, types and build pass. 21 tests passed, 15 skipped (need MongoDB).
- Frontend: unchanged since Phase 0, when 1 test passed.
