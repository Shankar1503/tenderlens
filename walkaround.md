# Walkaround

A guided tour in simple English. It grows with each phase. Today there is only a skeleton: no tender data, rules or models yet.

## The big picture
There are three parts. The **frontend** is what people see. The **backend** answers its requests. The **ML package** will prepare the data and compute flags and scores. The backend and ML package never call each other: they will share a database.

## Backend (`backend/`)
**What it does:** starts a web server with one route that says whether the database is reachable.

**Why it exists:** the browser must not talk to the database directly.

**How to run it:** copy `.env.example` to `.env`, start MongoDB, then `npm run dev` inside `backend/`. MongoDB is not installed on this computer yet, so for now run `npm test`.

**Real example:** without a database, `GET /api/v1/health` returns status 503 and
```json
{ "status": "degraded", "database": "disconnected" }
```

**Files to know**
- `src/app.ts` builds the app; `src/server.ts` starts it. Because they are separate, tests need no open port.
- `src/core/config.ts` checks settings at startup and never prints their values.
- `src/core/errors.ts` gives every error the same shape.

**Interview questions**
- *Why return 503 instead of 200 with a message?* Hosting tools read the status code. 503 tells them the service is not ready.
- *Why validate environment variables?* The app stops at once with a clear message, instead of failing later in a confusing way.
- *Why Zod when you have TypeScript?* TypeScript types vanish when the code runs. Zod checks the real values.

## Frontend (`frontend/`)
**What it does:** shows one placeholder page.

**Why it exists:** it proves that React, Tailwind and the tests work together before real pages arrive in Phase 6.

**How to run it:** `npm run dev` inside `frontend/`, then open http://localhost:5173.

**Real example:** the page says that a flag means a tender is "worth a human look".

**Interview questions**
- *Why Vite?* It starts quickly and needs little configuration.
- *What does the proxy in `vite.config.ts` do?* In development it sends `/api` requests to the backend on port 4000.

## ML package (`ml/`)
**What it does:** so far, only defines where the data folders are.

**Why it exists:** production logic belongs in tested modules, not notebooks.

**How to run it:** `uv sync`, then `uv run python -m pytest` inside `ml/`.

**Real example:** `paths.RAW_DIR` points to `data/raw` from anywhere in the project.

**Interview questions**
- *Why Python as well as Node?* The strongest data libraries are in Python. The API does not need them.
- *What is a lock file for?* It records exact versions, so everyone gets the same install.

## Checks
**What they do:** pre-commit runs quick checks before each commit. GitHub Actions runs every check on a clean Linux machine, with a real MongoDB.

**Interview question**
- *Why have both?* Pre-commit gives fast feedback but can be skipped. CI cannot be skipped so easily, and it catches "works on my machine" problems.
