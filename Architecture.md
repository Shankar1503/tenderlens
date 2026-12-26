# Architecture

Status: Phase 1. Boxes marked "planned" do not exist yet.

## System
```mermaid
flowchart LR
  user[Visitor or analyst] --> web[React app]
  web -->|/api/v1| api[Express API]
  api --> db[(MongoDB, planned)]
  ml[Python pipeline, planned] -->|loads tenders, flags, scores| db
```

## Data flow (planned)
```mermaid
flowchart LR
  raw[data/raw, unchanged] --> val[Validate and clean]
  val --> rej[Rejected rows with reasons]
  val --> proc[data/processed]
  proc --> sql[DuckDB analysis]
  proc --> rules[Rules R1 to R7]
  proc --> model[Models]
  rules --> score[Priority score]
  model --> score
  score --> db[(MongoDB)]
```

## Database
No collections yet. They are designed in Phase 2, after the Phase 1 data report. Both states use the same schema in separate collections, each record with a `source` field.

## API
| Method | Path | Result |
|---|---|---|
| GET | `/api/v1/health` | 200 when MongoDB is connected, 503 when it is not |

Errors are always `{ "error": { "code", "message" } }`.

## ML pipeline
Built so far: `ingest/download.py` (raw files and manifest), `ingest/assam.py` and `ingest/hp_health.py` (readers), `validate/profile.py` (measurements). Models arrive in Phase 4.

## Key decisions
| Decision | Why | Rejected |
|---|---|---|
| MERN for the web app | Chosen by the project owner | FastAPI and PostgreSQL |
| Python for data and ML | The ML libraries are there; it only shares a database with the API | ML in Node |
| DuckDB for SQL analysis | Real SQL with window functions, on files, with no server | MongoDB aggregations only |
| Separate collections per state | They are different markets with different fields and licences | One mixed collection |
| Assam raw file, plus publisher bid counts for 2016-21 | The raw file is complete but lacks early bid counts; the publisher counts match it for 85 of 87 shared tenders | Publisher file alone: its 2022-23 counts are wrong |
| `ml/src/tenderlens_ml/` | Tests run against the installed package, not loose folders | Top-level `ml/ingest/` |
| Python 3.14 | Signed build already installed, and Smart App Control allows it | uv's Python 3.12, which is unsigned and blocked |
| TypeScript 6.0 | `typescript-eslint` does not support 7 yet | TypeScript 7 |

## Dependencies
**Backend:** `express` (HTTP), `mongoose` (MongoDB models), `zod` (validates settings and input), `helmet` (security headers), `cors` (lets the frontend's address call the API). Dev: `tsx` (runs TypeScript), `vitest` and `supertest` (tests), `vite` (needed by Vitest), `eslint`, `typescript-eslint`, `prettier`.

**Frontend:** `react`, `react-dom`, `tailwindcss`, `vite`. Added by shadcn/ui: `shadcn` (base styles), `@base-ui/react` (accessible primitives), `class-variance-authority` and `cn` (class names), `lucide-react` (icons), `tw-animate-css` (animations), `@fontsource-variable/geist` (font). Dev: `vitest`, `jsdom` and Testing Library (tests), ESLint with the React hooks rules, `prettier`.

**ML:** `pandas` (tables). Dev: `pandas-stubs` (types for pandas), `ruff` (lint, format), `mypy` (types), `pytest` (tests), `pre-commit` and `pre-commit-hooks` (checks before each commit).
