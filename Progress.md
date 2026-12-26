# Progress

**Current phase:** 4 (Machine learning). The models and scores are done. The title comparison waits for hand-made labels, and Phase 2 still needs the full load into the owner's database.

## Done
- 2026-12-26: Phase 0. Skeletons, docs, commit hooks and CI. CI passed.
- 2026-12-26: Phase 1. Both datasets downloaded with a manifest, tested readers, `docs/data-report.md`. Approved by the owner.
- 2026-12-26: Phase 2 code. Cleaning, validation, migration 001, repeatable loader. The dry run accounts for every raw row. MongoDB tests pass in CI.
- 2026-12-26: Phase 3. 9 SQL queries, rules R1 to R4, R6 and R7, adjusted buyer rates, `docs/analysis.md`.
- 2026-12-26: Phase 4. Single-bid model (weak: test ROC-AUC 0.61), anomaly model, TF-IDF similar titles, priority score, `docs/model-card.md`. The test year has been used and must not be used for tuning.

## Next 3 tasks
1. Owner creates a MongoDB database and puts `MONGODB_URI` in `.env`. Then run `npm run migrate`, load the full data twice, and confirm the counts do not change.
2. Owner fills the `similar` column (1 or 0) in `data/labels/title_pairs.csv`, and reviews `data/processed/anomaly_top50.csv`.
3. Phase 5: load flags and scores into MongoDB, then build the API.

## Blockers
- **Phases 2 and 5 need MongoDB:** none is available on this machine, so the full data has never been loaded.
- **The sentence-transformer needs Linux (WSL or Docker) and the labels:** Smart App Control on this Windows machine blocks PyTorch, PyArrow and SHAP. scikit-learn and LightGBM work.

## Decisions
- 2026-12-26: MERN replaces FastAPI and PostgreSQL. Python stays for ML. DuckDB runs the SQL analysis.
- 2026-12-26: Assam comes from the raw zip. Bid counts for 2016-21 come from the publisher's v2 file (85 of 87 shared tenders agree). Its 2022-23 counts are not used.
- 2026-12-26: train FY2016-18, validate FY2019, test FY2020, report FY2022 separately.
- 2026-12-26: Python 3.14, because Windows blocks uv's unsigned 3.12. TypeScript 6.0, because `typescript-eslint` does not support 7.
- 2026-12-26: R5 is disabled, because no official threshold could be verified.
- 2026-12-26: the bidding window is not a model feature, because it contains later deadline changes. The single-bid probability stays out of the priority score.
- Later: Playwright in Phase 6, Docker Compose when MongoDB is first needed.

## Last test results (2026-12-26, local, Windows)
- ML: Ruff and mypy pass. 52 tests passed, 2 skipped (need MongoDB).
- Backend: lint and types pass. 5 tests passed, 3 skipped (need MongoDB).
- Frontend: unchanged since Phase 0, when 1 test passed.
