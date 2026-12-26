# Progress

**Current phase:** 0 (Setup) is complete. Next is Phase 1 (Data check).

## Done
- 2026-12-26: backend, frontend and ML skeletons, docs, commit hooks, CI workflow.

## Next tasks
1. Phase 1: download both datasets into `data/raw/` and write `data/manifest.json`.
2. Phase 1: profile them and write `docs/data-report.md`. This is a go/no-go gate.

## Blockers
- **Phase 2 needs MongoDB:** it is not installed. Docker is not installed either.
- **Phase 4 needs Linux (WSL or Docker):** Smart App Control on this Windows machine blocked scikit-learn, SHAP, PyArrow and PyTorch when tested on 2026-12-26. pandas, DuckDB, LightGBM, Pandera and MLflow loaded. WSL is not installed; it needs admin rights and probably a restart.

## Decisions
- 2026-12-26: MERN replaces FastAPI and PostgreSQL. Python stays for ML. DuckDB runs the SQL analysis.
- 2026-12-26: use the Assam raw file, because the mapped file changes tender type meanings.
- 2026-12-26: Python 3.14, not 3.12, because Windows blocks uv's unsigned build.
- 2026-12-26: TypeScript 6.0, because `typescript-eslint` does not support 7.
- Later: Graphify at the end of Phase 3, Playwright in Phase 6, Docker Compose when MongoDB is first needed.

## Last test results (2026-12-26, local, Windows)
- Backend: lint, types and build pass. 4 tests passed, 1 skipped locally (it needs MongoDB, which CI provides).
- Frontend: lint, types and build pass. 1 test passed.
- ML: Ruff and mypy pass. 1 test passed.
- Commit hooks: 6 of 6 pass.
