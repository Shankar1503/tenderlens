# Progress

**Current phase:** 2 (Pipeline and database). The code is written. It still has to run against a real MongoDB.

## Done
- 2026-12-26: Phase 0. Skeletons, docs, commit hooks and CI. CI passed.
- 2026-12-26: Phase 1. Both datasets downloaded with a manifest, tested readers, `docs/data-report.md`. Approved by the owner.
- 2026-12-26: Phase 2 code. Cleaning, validation, migration 001, repeatable loader. The dry run accounts for every raw row.

## Next 3 tasks
1. Push after approval and confirm that the MongoDB tests pass in CI.
2. Owner creates a MongoDB database and puts `MONGODB_URI` in `.env`.
3. Run `npm run migrate`, load the full data twice, and confirm the counts do not change.

## Blockers
- **Phase 2 needs MongoDB:** none is available on this machine, so the migration and the real load have never run.
- **Phase 4 needs Linux (WSL or Docker):** Smart App Control on this Windows machine blocks PyArrow, PyTorch, SHAP and part of scikit-learn. pandas, DuckDB, LightGBM, Pandera and MLflow load.

## Decisions
- 2026-12-26: MERN replaces FastAPI and PostgreSQL. Python stays for ML. DuckDB runs the SQL analysis.
- 2026-12-26: Assam comes from the raw zip. Bid counts for 2016-21 come from the publisher's v2 file (85 of 87 shared tenders agree). Its 2022-23 counts are not used.
- 2026-12-26: train FY2016-18, validate FY2019, test FY2020, report FY2022 separately.
- 2026-12-26: Python 3.14, because Windows blocks uv's unsigned 3.12. TypeScript 6.0, because `typescript-eslint` does not support 7.
- Later: Graphify at the end of Phase 3, Playwright in Phase 6, Docker Compose when MongoDB is first needed.

## Last test results (2026-12-26, local, Windows)
- ML: Ruff and mypy pass. 17 tests passed, 2 skipped (need MongoDB).
- Backend: lint and types pass. 5 tests passed, 3 skipped (need MongoDB).
- Frontend: unchanged since Phase 0, when 1 test passed.
