# Architecture

Status: Phase 7. Everything shown here exists. It is not deployed yet.

## System
```mermaid
flowchart LR
  user[Visitor or analyst] --> web[React app]
  web -->|/api/v1| api[Express API]
  api --> db[(MongoDB)]
  ml[Python pipeline] -->|loads tenders and awards| db
```

## Data flow
Everything here is built. Flags, scores, predictions and similar titles are saved to `data/processed/`, then loaded together with the tenders.
```mermaid
flowchart LR
  raw[data/raw, unchanged] --> val[Validate and clean]
  val --> rej[Rejected rows with reasons]
  val --> sql[DuckDB analysis]
  val --> rules[Rules R1 to R7]
  val --> model[Models]
  val --> db
  rules --> score[Priority score]
  model -->|anomaly only| score
  model --> pred[Single-bid probability, kept separate]
  score --> db[(MongoDB)]
```

## Database
| Collection | One document per | `_id` |
|---|---|---|
| `tenders_assam`, `tenders_hp_health` | tender, same fields in both | tender ID |
| `buyer_rates` | Assam buyer, with its adjusted single-bid rate | buyer name |
| `models` | exported model | `single_bid` |
| `users`, `sessions` | analyst account, sign-in | automatic, hash of the token |
| `reviews` | reviewed flag | automatic, unique per tender and rule |
| `awards_hp_health` | award | tender ID and award number |
| `rejected_rows` | raw row that was not loaded, with a reason | collection and file |
| `pipeline_runs` | load, with row counts | run ID |
| `migrations` | migration that has run | migration ID |

- `backend/src/db/migrations/` creates the collections, their validation rules and indexes. The Python loader only writes documents.
- Each tender also holds its score, checks, similar tenders and prediction. The API writes only `users`, `sessions` and `reviews`, so loading data again never deletes a review.
- A missing value is always `null`. A corrected value is named in `quality_issues`.
- Times are stored in UTC. Both sources use Indian time.

**Row counts, loaded into MongoDB Atlas on 2026-12-28.** Loading twice gave the same documents. The data takes about 71 MB of the free 512 MB.

| Collection | Raw rows | Loaded | Rejected |
|---|---|---|---|
| `tenders_assam` | 48,709 | 39,409 | 9,209 identical copies, 89 older pages of the same tender, 2 test tenders |
| `tenders_hp_health` | 3,791 | 3,791 | 0 |
| `awards_hp_health` | 4,211 | 4,211 | 0 |

## API
| Method | Path | Result |
|---|---|---|
| GET | `/health` | 200 when MongoDB is connected, 503 when it is not |
| GET | `/overview`, `/filters` | Totals and trends, and the values to filter by |
| GET | `/tenders`, `/tenders/export.csv` | Search, filter, sort, pages or CSV |
| GET | `/tenders/{source}/{id}` | One tender with checks, similar tenders and reviews |
| GET | `/buyers`, `/buyers/profile` | Buyers, and one buyer next to all others |
| GET | `/suppliers` | Supplier shares per office, Himachal Pradesh only |
| POST | `/predict` | Estimated chance of a single bid |
| POST, GET | `/auth/login`, `/auth/logout`, `/auth/me` | Sign in, sign out, who am I |
| PUT, DELETE | `/tenders/{source}/{id}/reviews/{ruleId}` | Review a flag, signed-in analysts only |

All paths start with `/api/v1`. Full documentation is at `/api/v1/docs`, built from the same Zod schemas that check the input.

**Speed on the full data (2026-12-28):** the API ran on the development laptop with the database on Atlas, 14 ms away. Each address was called 6 times.

| Request | Slowest answer |
|---|---|
| Tender lists: 14 mixes of filter, sort and page | 155 ms |
| One tender | 54 ms |
| Assam overview, first visit after a load | 1,263 ms |
| Assam overview, later visits | 34 ms |
| CSV of all 39,409 Assam tenders | 3.3 s |

**Layers:** `api/` (routes) calls `services/` (logic and queries), which uses `db/`. `schemas/` holds the input rules.

Errors are always `{ "error": { "code", "message" } }`.

## Website
| Address | Page |
|---|---|
| `/` | Overview: what to look at first, totals and trends |
| `/tenders` | Search, filter, sort and download |
| `/tenders/{source}/{id}` | One tender: reasons, score, facts, reviews |
| `/buyers` | Buyers, and one buyer next to the average |
| `/suppliers` | Supplier shares per office, Himachal Pradesh only |
| `/predict` | Estimate for a new tender |
| `/methodology` | How it works, with the measured results |

`/sign-in` is for analysts.

- `src/pages/` has one file per page, `src/features/` the parts of one topic, `src/components/` the shared parts, and `src/lib/` the API client, formats and names.
- The state, filters, order and page number are in the address, so a view can be shared and the back button works.
- The methodology page reads its numbers from `docs/model-results.json` and `docs/score-results.json`, so they cannot differ from the measured ones.

## Release
One image (`Dockerfile`) holds the built website and the API, so visitors use one address. `ml/Dockerfile` holds the pipeline. `docker-compose.yml` runs both with MongoDB. `.github/workflows/docker.yml` follows the README on a clean machine, loads all the data and checks the numbers.

The site needs little memory: 291 MB at most while 8 visitors downloaded the full CSV at once (2026-12-28, development laptop, Node limited to 256 MB of heap).

## Security
| Risk | Protection |
|---|---|
| Stolen passwords | scrypt hashes with a salt, and 10 sign-in attempts per 15 minutes from one address |
| Stolen sessions | Cookie that scripts cannot read, HTTPS only in production, 12 hours. The database holds only a hash |
| Requests from other sites | `SameSite` cookie, JSON bodies only, and no cross-site access to the API |
| Injected queries or scripts | Zod checks every input, search text is escaped, React escapes output, and a content security policy blocks foreign scripts |
| Formulas in the CSV | An apostrophe before risky text |
| Overload | 300 requests a minute from one address, fewer for downloads and predictions, and bodies up to 100 kB |
| Leaked secrets | Settings come from the environment, a hook looks for private keys, and only listed files can enter an image |
| Leaked error details | Visitors see a short message. Details stay in the server log |
| A break-in to the site | The process is not root. Its database user should only read and write `tenderlens` |
| Private persons | Officials' names are not loaded. `robots.txt` asks search engines to skip supplier names |

Limits: the counters live in memory, so a restart resets them. There is no two-step sign-in. `TRUST_PROXY` must match the number of proxies of the host, or visitors share one limit.

## ML pipeline
Built so far: `ingest/download.py` (raw files and manifest), `ingest/assam.py` and `ingest/hp_health.py` (readers), `validate/profile.py` (measurements), `validate/clean.py` and `validate/schemas.py` (cleaning and checks), `ingest/load.py` (MongoDB), `analysis/` (SQL), `rules/` (flags and buyer rates). `features/publication.py` (features known at publication), `models/` (training, predictions, anomalies, similar titles), `evaluate/` (metrics and SHAP values), `rules/score.py` (priority score), `models/export.py` (the model as plain data), `ingest/results.py` (results for MongoDB). Results: `docs/model-card.md`.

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
| Bidding window is not a model feature | Only the final deadline is known, and 22% of deadlines changed after publication | Using it and leaking later facts |
| LightGBM for single bids | Clearly better than logistic regression on the validation year | Logistic regression, which is simpler |
| Single-bid probability stays out of the priority score | The model is weak, and a prediction is not evidence | One combined score |
| SHAP values from LightGBM | Same method, no extra package, and Windows blocks the `shap` package here | `shap` |
| MLflow run logs in plain files | Needs no database or server. MLflow no longer updates this format, which is fine for local logs | A tracking server |
| Results stored inside each tender | One query can filter, sort and show by score | A separate results collection, joined on every request |
| Model exported as plain data and run in Node | No second server. Node and Python agree on 3,000 real tenders | A Python service, or ONNX |
| Predictor effects follow the path through each tree | Short code that always adds up to the prediction. Saved predictions use SHAP values, so the two can differ | SHAP in Node |
| Session cookie, with a hashed token in MongoDB | Scripts cannot read it, and signing out works at once | JWT in browser storage |
| Loading reads only saved files | It works without scikit-learn, which Windows can block | Reading the fitted model while loading |
| Accounts created by a command | Only the owner should add analysts | Public sign-up |
| Title search checks each word | Easy to explain, and finds parts of words | MongoDB text index |
| Summaries kept in memory until the next load | The data changes only when the pipeline runs | Recalculating on every visit |
| Plain HTML controls | They work by keyboard and on phones without extra code | shadcn/ui, which added 180 packages for one button |
| Sorting and paging on the server | The browser never holds 39,409 rows | TanStack Table, which sorts in the browser |
| Supplier network drawn as plain SVG | Two columns and curved lines need no layout engine | D3 or a graph library |
| Browser tests use the built site and a small made-up database | Close to what visitors get, and the real data is safe | Testing against real data |
| Website and API in one image | One address, so no cross-site access is needed, and one free service is enough | Two services with CORS |
| Migrations run as their own step | The website's database user needs no right to change collections | Migrating on every start |
| `ml/src/tenderlens_ml/` | Tests run against the installed package, not loose folders | Top-level `ml/ingest/` |
| Python 3.14 | Signed build already installed, and Smart App Control allows it | uv's Python 3.12, which is unsigned and blocked |
| TypeScript 6.0 | `typescript-eslint` does not support 7 yet | TypeScript 7 |

## Dependencies
**Backend:** `express` (HTTP), `mongoose` (MongoDB models), `zod` (validates settings and input), `helmet` (security headers), `compression` (smaller downloads: the CSV shrinks from 9.0 MB to 1.5 MB), `express-rate-limit` (slows password guessing and heavy use), `swagger-ui-express` (API documentation page). Passwords use `scrypt` from Node itself. Dev: `tsx` (runs TypeScript), `vitest` and `supertest` (tests), `vite` (needed by Vitest), `eslint`, `typescript-eslint`, `prettier`.

**Frontend:** `react`, `react-dom` (pages), `react-router` (addresses), `@tanstack/react-query` (loads and caches API answers), `recharts` (charts), `lucide-react` (icons), `@fontsource-variable/anek-latin` (font, served by the site itself), `tailwindcss` (styles), `vite` (build). Dev: `vitest`, `jsdom` and Testing Library (component tests), `@playwright/test` (browser tests), `@axe-core/playwright` (accessibility checks), ESLint with the React hooks rules, `prettier`.

**ML:** `pandas` (tables), `pandera` (checks on cleaned data), `pymongo` (writes to MongoDB), `duckdb` (SQL on tables in memory), `scikit-learn` (preparation, logistic regression, Isolation Forest, TF-IDF, metrics), `lightgbm` (boosted trees), `mlflow-skinny` (a log of each training run). Dev: `pandas-stubs` (types for pandas), `ruff` (lint, format), `mypy` (types), `pytest` (tests), `pre-commit` and `pre-commit-hooks` (checks before each commit).
