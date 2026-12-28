# Progress

**Current phase:** 7 (Hardening and deployment). Phases 0 to 6 are done, except for the title comparison, which waits for labels.

## Done
- 2026-12-26: Phase 0. Skeletons, docs, commit hooks and CI. CI passed.
- 2026-12-26: Phase 1. Both datasets downloaded with a manifest, tested readers, `docs/data-report.md`. Approved by the owner.
- 2026-12-26: Phase 2 code. Cleaning, validation, migration 001, repeatable loader. The dry run accounts for every raw row. MongoDB tests pass in CI.
- 2026-12-26: Phase 3. 9 SQL queries, rules R1 to R4, R6 and R7, adjusted buyer rates, `docs/analysis.md`.
- 2026-12-26: Phase 4. Single-bid model (weak: test ROC-AUC 0.61), anomaly model, TF-IDF similar titles, priority score, `docs/model-card.md`. The test year has been used and must not be used for tuning.
- 2026-12-26: Phase 5 code. API for tenders, buyers, suppliers, overview and predictions, sign-in, reviews and OpenAPI documentation. Node and Python predictions agree on 3,000 real tenders.
- 2026-12-28: Phases 2 and 5 finished on MongoDB Atlas. The full data was loaded twice with identical results. Tender lists answer in under 160 ms.
- 2026-12-28: Phase 6. Seven pages and a sign-in page on the full data, checked at desktop and phone width and by keyboard. Browser tests cover overview, search, tender and review.
- 2026-12-28: Phase 7, first part. Docker files, one server for website and API, security review with fixes, README with screenshots.
- 2026-12-28: a clean GitHub machine followed the README with Docker in 4 min 16 s, loaded all the data and got the same totals: 39,409 Assam tenders, 9,148 flagged.

## Next 3 tasks
1. Go online: the owner creates a Render account and a database user with few rights, then follows `docs/deployment.md`.
2. Owner fills the `similar` column (1 or 0) in `data/labels/title_pairs.csv`, and reviews `data/processed/anomaly_top50.csv`.
3. Owner changes the Atlas password before deployment, and gives the website's user only the rights it needs.

## Blockers
- **scikit-learn no longer runs on this Windows machine.** Smart App Control started to block it on 2026-12-28. Training and 3 ML test files need Linux (CI, WSL or Docker). Loading data and the API are not affected.
- **The sentence-transformer needs Linux and the labels.** Smart App Control also blocks PyTorch.

## Decisions
- 2026-12-26: MERN replaces FastAPI and PostgreSQL. Python stays for ML. DuckDB runs the SQL analysis.
- 2026-12-26: Assam comes from the raw zip. Bid counts for 2016-21 come from the publisher's v2 file (85 of 87 shared tenders agree). Its 2022-23 counts are not used.
- 2026-12-26: train FY2016-18, validate FY2019, test FY2020, report FY2022 separately.
- 2026-12-26: Python 3.14, because Windows blocks uv's unsigned 3.12. TypeScript 6.0, because `typescript-eslint` does not support 7.
- 2026-12-26: R5 is disabled, because no official threshold could be verified.
- 2026-12-26: the bidding window is not a model feature, because it contains later deadline changes. The single-bid probability stays out of the priority score.
- 2026-12-26: the model runs in Node from exported data, so there is no Python server. Month values are exported, because the trees split on their last digit.
- 2026-12-28: the shadcn/ui packages were removed, because plain HTML controls were enough.
- 2026-12-28: the API serves the website, so CORS was removed.

## Last test results (2026-12-28, local, Windows)
- ML: Ruff and mypy pass. 43 tests passed, 3 of them on Atlas. `test_metrics`, `test_models` and `test_results` are blocked here and run in CI.
- Backend: lint, types and build pass. 24 tests passed. The 15 database tests run in CI, where they last passed for `7dd1594`.
- Frontend: lint, types and build pass. 9 component tests passed in Phase 6. 24 browser tests passed against the production setup, 12 each at desktop and phone width.
