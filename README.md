# TenderLens

TenderLens will help journalists, auditors and procurement analysts decide which Indian government tenders to look at first. It points out unusual patterns and explains each one in plain English.

A flag means "worth a human look". It is not evidence of wrongdoing.

**Status:** Phase 0, project skeleton. There is no data, model, result or live site yet.

## Setup
You need Node.js 24 and [uv](https://docs.astral.sh/uv/). MongoDB is needed to run the API, but not for the default tests.

```sh
cd backend
npm ci
npm test
```
```sh
cd frontend
npm ci
npm test
npm run dev
```
```sh
cd ml
uv sync
uv run python -m pytest
```

To run the API, copy `.env.example` to `.env`, set `MONGODB_URI`, then run `npm run dev` in `backend/`.

To turn on the commit checks, run this from the root:
```sh
uv run --project ml python -m pre_commit install
```

## Data sources and licences
| Source | Publisher | Data licence |
|---|---|---|
| [Assam tenders, FY 2016-17 to 2022-23](https://github.com/CivicDataLab/assam-tenders-data) | CivicDataLab | [ODbL](https://opendatacommons.org/licenses/odbl/) |
| [Himachal Pradesh health tenders](https://data.open-contracting.org/en/publication/77) | CivicDataLab, through the OCP Data Registry | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

ODbL is a share-alike licence: a public database derived from the Assam data may have to be offered under ODbL too. No data is included in this repository.

## Known limits
- Assam has no documented bidder names, winners or award values.
- Himachal Pradesh has no tenderer list, and most of its values have no currency.
- The two states are analysed separately and never compared as one market.

More: [Architecture](Architecture.md), [guided tour](walkaround.md), [progress](Progress.md).
