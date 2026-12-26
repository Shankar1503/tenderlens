# Progress

**Current phase:** 1 (Data check). The report is written and waits for the owner's go or no-go.

## Done
- 2026-12-26: Phase 0. Skeletons, docs, commit hooks and CI. CI passed.
- 2026-12-26: Phase 1. Both datasets downloaded with a manifest, tested readers, `docs/data-report.md`.

## Next 3 tasks
1. Owner approves `docs/data-report.md`, including FY2020 as the test year.
2. Phase 2: choose how to run MongoDB (Docker or a free hosted database).
3. Phase 2: cleaning rules, validation, migrations and repeatable loading.

## Blockers
- **Phase 2 needs MongoDB:** neither MongoDB nor Docker is installed.
- **Phase 4 needs Linux (WSL or Docker):** Smart App Control on this Windows machine blocks PyArrow, PyTorch, SHAP and part of scikit-learn. pandas, DuckDB, LightGBM, Pandera and MLflow load.

## Decisions
- 2026-12-26: MERN replaces FastAPI and PostgreSQL. Python stays for ML. DuckDB runs the SQL analysis.
- 2026-12-26: Assam comes from the raw zip. Bid counts for 2016-21 come from the publisher's v2 file (85 of 87 shared tenders agree). Its 2022-23 counts are not used.
- 2026-12-26 (proposed): train FY2016-18, validate FY2019, test FY2020, report FY2022 separately.
- 2026-12-26: Python 3.14, because Windows blocks uv's unsigned 3.12. TypeScript 6.0, because `typescript-eslint` does not support 7.
- Later: Graphify at the end of Phase 3, Playwright in Phase 6, Docker Compose when MongoDB is first needed.

## Last test results (2026-12-26, local, Windows)
- ML: Ruff and mypy pass. 11 tests passed.
- Backend: 4 passed, 1 skipped locally (needs MongoDB, which CI provides). Frontend: 1 passed. Both unchanged since Phase 0.
