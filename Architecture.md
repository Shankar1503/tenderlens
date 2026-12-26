# Architecture

Status: Phase 3. Boxes marked "planned" do not exist yet.

## System
```mermaid
flowchart LR
  user[Visitor or analyst] --> web[React app]
  web -->|/api/v1| api[Express API]
  api --> db[(MongoDB)]
  ml[Python pipeline] -->|loads tenders and awards| db
```

## Data flow
Built: loading, SQL analysis and rules. Models and scores are planned. Rule results are saved to `data/processed/` and go to MongoDB together with the scores.
```mermaid
flowchart LR
  raw[data/raw, unchanged] --> val[Validate and clean]
  val --> rej[Rejected rows with reasons]
  val --> sql[DuckDB analysis]
  val --> rules[Rules R1 to R7]
  val --> model[Models]
  val --> db
  rules --> score[Priority score]
  model --> score
  score --> db[(MongoDB)]
```

## Database
| Collection | One document per | `_id` |
|---|---|---|
| `tenders_assam`, `tenders_hp_health` | tender, same fields in both | tender ID |
| `awards_hp_health` | award | tender ID and award number |
| `rejected_rows` | raw row that was not loaded, with a reason | collection and file |
| `pipeline_runs` | load, with row counts | run ID |
| `migrations` | migration that has run | migration ID |

- `backend/src/db/migrations/` creates the collections, their validation rules and indexes. The Python loader only writes documents.
- A missing value is always `null`. A corrected value is named in `quality_issues`.
- Times are stored in UTC. Both sources use Indian time.

**Row counts, checked on 2026-12-26 with `--dry-run`**

| Collection | Raw rows | Loaded | Rejected |
|---|---|---|---|
| `tenders_assam` | 48,709 | 39,409 | 9,209 identical copies, 89 older pages of the same tender, 2 test tenders |
| `tenders_hp_health` | 3,791 | 3,791 | 0 |
| `awards_hp_health` | 4,211 | 4,211 | 0 |

## API
| Method | Path | Result |
|---|---|---|
| GET | `/api/v1/health` | 200 when MongoDB is connected, 503 when it is not |

Errors are always `{ "error": { "code", "message" } }`.

## ML pipeline
Built so far: `ingest/download.py` (raw files and manifest), `ingest/assam.py` and `ingest/hp_health.py` (readers), `validate/profile.py` (measurements), `validate/clean.py` and `validate/schemas.py` (cleaning and checks), `ingest/load.py` (MongoDB), `analysis/` (SQL), `rules/` (flags and buyer rates). Models arrive in Phase 4.

## Key decisions
| Decision | Why | Rejected |
|---|---|---|
| MERN for the web app | Chosen by the project owner | FastAPI and PostgreSQL |
| Python for data and ML | The ML libraries are there; it only shares a database with the API | ML in Node |
| DuckDB for SQL analysis | Real SQL with window functions, on files, with no server | MongoDB aggregations only |
| Separate collections per state | They are different markets with different fields and licences | One mixed collection |
| Assam raw file, plus publisher bid counts for 2016-21 | The raw file is complete but lacks early bid counts; the publisher counts match it for 85 of 87 shared tenders | Publisher file alone: its 2022-23 counts are wrong |
| Replace by `_id`, then delete rows from older runs | Loading twice gives the same result, and the site keeps working during a load | Drop and reload |
| Validation in both Pandera and MongoDB | Pandera explains bad data before loading; MongoDB protects it from any other writer | Only one of them |
| Rules return four answers | "Not assessed" keeps missing data apart from "clear" | True or false |
| R5 disabled | No official threshold could be verified | Guessing ₹1 crore from the data |
| Empirical Bayes for buyer rates | A buyer with three tenders cannot top the ranking | Raw rates with a minimum count |
| `ml/src/tenderlens_ml/` | Tests run against the installed package, not loose folders | Top-level `ml/ingest/` |
| Python 3.14 | Signed build already installed, and Smart App Control allows it | uv's Python 3.12, which is unsigned and blocked |
| TypeScript 6.0 | `typescript-eslint` does not support 7 yet | TypeScript 7 |

## Dependencies
**Backend:** `express` (HTTP), `mongoose` (MongoDB models), `zod` (validates settings and input), `helmet` (security headers), `cors` (lets the frontend's address call the API). Dev: `tsx` (runs TypeScript), `vitest` and `supertest` (tests), `vite` (needed by Vitest), `eslint`, `typescript-eslint`, `prettier`.

**Frontend:** `react`, `react-dom`, `tailwindcss`, `vite`. Added by shadcn/ui: `shadcn` (base styles), `@base-ui/react` (accessible primitives), `class-variance-authority` and `cn` (class names), `lucide-react` (icons), `tw-animate-css` (animations), `@fontsource-variable/geist` (font). Dev: `vitest`, `jsdom` and Testing Library (tests), ESLint with the React hooks rules, `prettier`.

**ML:** `pandas` (tables), `pandera` (checks on cleaned data), `pymongo` (writes to MongoDB), `duckdb` (SQL on tables in memory). Dev: `pandas-stubs` (types for pandas), `ruff` (lint, format), `mypy` (types), `pytest` (tests), `pre-commit` and `pre-commit-hooks` (checks before each commit).
