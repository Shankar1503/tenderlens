# Walkaround

A guided tour in simple English. It grows with each phase. It covers the data pipeline, the rules, the models, the API and the website.

## The big picture
There are three parts. The **frontend** is what people see. The **backend** answers its requests. The **ML package** prepares the data and computes flags and scores. The backend and ML package never call each other: they share a database.

## Backend (`backend/`)
**What it does:** an Express API that reads tenders, scores and summaries from MongoDB, runs the single-bid model, and lets signed-in analysts review flags.

**Why it exists:** the browser must not talk to the database directly. The API checks every input and decides what is public.

**How to run it:** see the README. The API documentation is at `/api/v1/docs`.

**Files to know**
- `src/app.ts` builds the app. `src/server.ts` starts it.
- `src/api/` holds the routes, `src/services/` the logic, `src/schemas/inputs.ts` the input rules.
- `src/services/predictor.ts` runs the exported model.
- `src/services/auth.ts` handles passwords and sessions.
- `src/core/config.ts` reads settings and `src/core/errors.ts` gives every error the same shape.
- `src/db/migrations/` creates collections and indexes. `npm run migrate` runs each migration once.

**Real example:** `GET /api/v1/tenders?source=assam&rule=R1&year=2019&sort=score` lists the 2019-20 tenders that got one bid, highest priority first. Zod checks each value, the service builds the filter, and MongoDB returns 25 rows.

**Interview questions**
- *Why split `app.ts` and `server.ts`?* Tests can use the app without opening a port.
- *What is NoSQL injection, and how do you stop it?* Someone sends `{"$ne": ""}` where text is expected, and the query matches everything. Zod accepts only plain values of the right type.
- *How do you store passwords?* As a scrypt hash with a random salt. It is slow on purpose, so guessing is expensive.
- *Why a session cookie and not a JWT in local storage?* Page scripts cannot read an httpOnly cookie. I can also end a session at once by deleting it.
- *How does Node run a Python model?* I export the trees as plain data and walk down them. A test compares both on the same cases.
- *What was your hardest bug?* Node and Python gave different predictions for some tenders. May and July have the same cosine except in the last digit, and the trees split on it. I now export Python's exact values.
- *Why does the CSV export add an apostrophe to some titles?* Excel runs a cell that starts with "=" as a formula. The apostrophe makes it plain text.
- *Why store results inside the tender?* The list needs to filter and sort by score. One document means one query and no join.
- *Why a migration and not automatic indexes?* The change is written down, runs once, and happens when I choose.

## Frontend (`frontend/`)
**What it does:** seven pages that show which tenders to look at first, and why.

**Why it exists:** a score alone is hard to trust. The pages put the reason next to every flag.

**How to run it:** start the API, run `npm run dev` inside `frontend/`, then open http://localhost:5173.

**Files to know**
- `src/App.tsx` lists the pages and their addresses.
- `src/pages/` has one file per page.
- `src/lib/api.ts` sends every request and describes the answers.
- `src/lib/format.ts` writes numbers the Indian way and says "not recorded" for missing values.
- `src/components/Data.tsx` shows loading, an error with a retry button, or the data.
- `src/features/tenders/ReviewForm.tsx` lets an analyst review a flag.
- `e2e/app.spec.ts` tests the site in a real browser.

**Real example:** choose "One bid received" on the search page. The address gets `rule=R1`, React Query sees a new key and asks the API, and the table changes. Send that address to a friend and they see the same list.

**The look:** each reason is on a pale green sheet with a margin line, like the note sheets in Indian government files. Red marks only flags, always next to words.

**Interview questions**
- *Why keep filters in the address?* The view can be shared, and reload and the back button work.
- *What does React Query do for you?* It loads, caches and retries. Without it, each page would need its own loading and error code.
- *How did you make it accessible?* I use real buttons, links and labels. Tests go through the search with only a keyboard, and axe checks every page. Each chart has a table with the same numbers.
- *What did those tests find?* A hidden chart still took the keyboard focus. A page with one missing field went blank, so now an error screen keeps the menu usable.
- *How do you keep the first visit fast?* Each page is downloaded only when it is opened. The chart library comes only with pages that have charts.
- *Why no component library?* I removed one. It added 180 packages, and I used one button.
- *What does the proxy in `vite.config.ts` do?* In development it sends `/api` requests to the backend on port 4000.

## ML package (`ml/`)
**What it does:** downloads the two datasets, reads them into tables and measures their quality.

**Why it exists:** production logic belongs in tested modules, not notebooks.

**How to run it:** inside `ml/`, run `uv sync`, then `uv run python -m tenderlens_ml.ingest.download`, then `uv run python -m tenderlens_ml.validate.profile`. Tests: `uv run python -m pytest`.

**Files to know**
- `ingest/download.py` saves the raw files and records their SHA-256 in `data/manifest.json`.
- `ingest/assam.py` turns 39,500 small web-page tables into one row per tender.
- `ingest/hp_health.py` reads the Himachal Pradesh tables.
- `validate/clean.py` fixes bad values and gives a reason for every row left out.
- `validate/schemas.py` lists the rules that clean data must meet.
- `ingest/load.py` writes the result to MongoDB. Add `--dry-run` to try it without a database.
- `validate/profile.py` writes `docs/data-profile.json`, the source of the numbers in the data report.

**Real example:** in some Assam files the column "Bidder Name" lists every bidder. In others it lists only the winner, because the tables come in a different order. Counting it made many tenders look as if they had one bid. "Submitted Date" appears only in the bidder table, so the code counts that instead. A test covers both orders.

**Interview questions**
- *Why Python as well as Node?* The strongest data libraries are in Python. The API does not need them.
- *How did you know the bid counts were right?* 87 tenders appear in two independent places. The counts agree for 85 of them. The same check showed that the publisher's 2022-23 counts were wrong, so I did not use those.
- *How do you know no rows were lost?* The code adds up loaded and rejected rows and stops if they do not equal the raw rows. For Assam: 48,709 files = 39,409 loaded + 9,300 rejected, each with a reason.
- *What does idempotent mean here?* Running the load twice gives the same result as running it once. Each document is replaced by its tender ID, so it cannot appear twice.
- *When do you reject a row, and when do you fix it?* A row is rejected only if it is a copy, an older page or a test. If one value is impossible, only that value becomes missing, and the row says why.
- *Why store a SHA-256?* It is a fingerprint of the file. If the file changes, the download step stops instead of quietly giving different results.
- *Why keep missing and zero apart?* Zero means nobody bid. Missing means we do not know. Mixing them would give a wrong single-bid rate.
- *What is a lock file for?* It records exact versions, so everyone gets the same install.

## SQL analysis (`ml/src/tenderlens_ml/analysis/`)
**What it does:** runs 9 SQL queries on the clean data and writes the tables to `docs/analysis-results.md`.

**Why it exists:** it answers simple questions first, and it shows which rules make sense.

**How to run it:** `uv run python -m tenderlens_ml.analysis.run` inside `ml/`.

**Real example:** `06_repeat_titles.sql` uses `LAG` to look at the earlier tender with the same title. In 45% of repeats the earlier one had been cancelled or was unsuccessful. So a repeated title is often just a second try.

**Interview questions**
- *What is a CTE?* A named step at the top of a query (`WITH ...`). It lets me read a long query from top to bottom.
- *GROUP BY or a window function?* GROUP BY gives one row per group. A window function keeps every row and adds a value from its group, such as a rank or the previous row.
- *Why DuckDB?* It runs real SQL on tables in memory, with no server to install.

## Rules (`ml/src/tenderlens_ml/rules/`)
**What it does:** checks each tender against six rules and writes a plain-English reason for each flag. A seventh rule, R5, is switched off.

**Why it exists:** a reader can check a rule by hand. That is harder with a model.

**How to run it:** `uv run python -m tenderlens_ml.rules.run` inside `ml/`.

**Files to know**
- `rules.toml` holds every threshold.
- `peers.py` finds similar tenders and widens the group when there are fewer than 30.
- `engine.py` holds the rules.
- `buyer_rates.py` adjusts each buyer's rate for its sample size.

**Real example:** "This tender received one bid. 17% of 3,238 similar tenders also received one. Specialised work or a remote location can explain this."

**Interview questions**
- *Why compare with peers?* A 7-day window may be normal for a small purchase and unusual for a large road. A single cut-off would be unfair.
- *What is empirical Bayes shrinkage?* Each buyer's rate is pulled towards the average. The pull is strong when the buyer has few tenders and weak when it has many. A buyer with 9 single-bid tenders out of 13 moves from 69% to 34%.
- *Why is R5 off?* It needs an official threshold. I could not verify one, so I did not guess, even though values do bunch below ₹1 crore.
- *Why use the median and not the mean in R7?* A few huge values pull the mean and the standard deviation up, which would hide the very values I am looking for.
- *What bug did your tests find?* A rule crashed when nothing was flagged. The real data hid it, because every rule flags something there.
- *How accurate are the rules?* I cannot say, because there are no true labels. A flag is a reason to look, not a finding.

## Models (`ml/src/tenderlens_ml/models/`)
**What it does:** estimates the chance of a single bid, finds unusual tenders, finds similar titles, and combines rules and anomalies into a priority score.

**Why it exists:** rules catch what I thought of. The anomaly model can catch odd combinations that I did not.

**How to run it:** the three commands at the end of `docs/model-card.md`.

**Files to know**
- `features/publication.py` builds features from facts known on publication day.
- `models/single_bid.py` holds the three candidate models, and `models/train.py` compares them.
- `evaluate/metrics.py` holds the metrics and their intervals. `evaluate/explain.py` holds the SHAP values.
- `models/anomaly.py`, `models/similar.py` and `models/run_unsupervised.py` do the parts without labels.
- `rules/score.toml` holds the weights of the priority score.

**Real example:** in the test year, 10.4% of tenders got a single bid. Among the 5% that the model ranked highest, 18.8% did. That is better than chance, but most of them still got more bids.

**Interview questions**
- *How good is the model?* Weak. ROC-AUC is 0.61, where 0.5 is guessing. I report that and keep it out of the priority score.
- *What is data leakage, and how did you prevent it?* It is using facts that were not known yet. I left out the bidding window, because deadlines are often extended later. Tests change later facts and check that the features stay the same.
- *Why split by time?* The model will be used on future tenders. A random split would let it learn from the future.
- *Why PR-AUC and not accuracy?* Only 1 in 10 tenders is a single bid. Always answering "no" is 90% accurate and useless.
- *Why did you choose LightGBM?* Its gain over logistic regression had an interval above zero on the validation year. That was my rule before I looked at the test year.
- *What does a SHAP value tell you?* How far a feature moved this prediction. It does not say what caused the single bid.
- *Why resample whole notices for the intervals?* Lots of one notice are alike. Treating them as independent would make the intervals too narrow.
- *How do you judge an anomaly model without labels?* Only with a sanity check. I add extreme tenders and see whether it finds them: 52% in the top 5%, where chance gives 5%.

## Release (`Dockerfile`, `docker-compose.yml`)
**What it does:** starts the database, the website and the data pipeline with two commands.

**Real example:** the first version of the CSV download used 553 MB when four people used it at once. A free host gives 512 MB. Now the server sends blocks of 500 rows and uses 291 MB for eight people.

**Interview questions**
- *Why one image for the website and the API?* They share one address, so the cookie is simple and other sites get no access.
- *Why several stages in the Dockerfile?* The last stage holds only what runs. Build tools stay out, so the image is smaller and safer.
- *What did your security review find?* Broken JSON gave a 500 error instead of 400. Most routes had no request limit. Behind a proxy, all visitors would have shared one sign-in limit.
- *Why does the image not run as root?* If someone breaks into the process, they can do less.

## Checks
**What they do:** pre-commit runs quick checks before each commit. GitHub Actions runs every check on a clean Linux machine, with a real MongoDB.

**Interview question**
- *Why have both?* Pre-commit gives fast feedback but can be skipped. CI cannot be skipped so easily, and it catches "works on my machine" problems.
