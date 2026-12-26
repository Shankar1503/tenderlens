# Progress

**Current phase:** 3 (Analysis and rules). The rules and analysis are done. Phase 2 still needs the full load into the owner's database.

## Done
- 2026-12-26: Phase 0. Skeletons, docs, commit hooks and CI. CI passed.
- 2026-12-26: Phase 1. Both datasets downloaded with a manifest, tested readers, `docs/data-report.md`. Approved by the owner.
- 2026-12-26: Phase 2 code. Cleaning, validation, migration 001, repeatable loader. The dry run accounts for every raw row. MongoDB tests pass in CI.
- 2026-12-26: Phase 3. 9 SQL queries, rules R1 to R4, R6 and R7, adjusted buyer rates, `docs/analysis.md`.

## Next 3 tasks
1. Owner creates a MongoDB database and puts `MONGODB_URI` in `.env`.
2. Run `npm run migrate`, load the full data twice, and confirm the counts do not change.
3. Phase 4: single-bid model, anomaly model, title similarity and priority score.

## Blockers
- **Phase 2 needs MongoDB:** none is available on this machine, so the full data has never been loaded.
- **Phase 4 needs Linux (WSL or Docker):** Smart App Control on this Windows machine blocks PyArrow, PyTorch, SHAP and part of scikit-learn. pandas, DuckDB, LightGBM, Pandera and MLflow load.

## Decisions
- 2026-12-26: MERN replaces FastAPI and PostgreSQL. Python stays for ML. DuckDB runs the SQL analysis.
- 2026-12-26: Assam comes from the raw zip. Bid counts for 2016-21 come from the publisher's v2 file (85 of 87 shared tenders agree). Its 2022-23 counts are not used.
- 2026-12-26: train FY2016-18, validate FY2019, test FY2020, report FY2022 separately.
- 2026-12-26: Python 3.14, because Windows blocks uv's unsigned 3.12. TypeScript 6.0, because `typescript-eslint` does not support 7.
- 2026-12-26: R5 is disabled, because no official threshold could be verified.
- Later: Playwright in Phase 6, Docker Compose when MongoDB is first needed.

## Last test results (2026-12-26, local, Windows)
- ML: Ruff and mypy pass. 36 tests passed, 2 skipped (need MongoDB).
- Backend: lint and types pass. 5 tests passed, 3 skipped (need MongoDB).
- Frontend: unchanged since Phase 0, when 1 test passed.
