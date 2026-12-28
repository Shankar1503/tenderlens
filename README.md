# TenderLens

TenderLens helps journalists, auditors and procurement analysts decide which Indian government tenders to look at first. It compares 43,200 past tenders from Assam and Himachal Pradesh, points out unusual patterns and explains each one in plain English.

A flag means "worth a human look". It is not evidence of wrongdoing.

![The overview: 9,148 of 39,409 Assam tenders are worth a human look, with the reasons for the first ones](docs/images/overview.png)

| One tender, with its reasons and score | One buyer next to the average |
|---|---|
| ![Tender page](docs/images/tender.png) | ![Buyer page](docs/images/buyer.png) |

**Status:** Phase 7, release. The website runs on the full data. It is not online yet. Read the [analysis](docs/analysis.md), the [model card](docs/model-card.md) or the [data report](docs/data-report.md).

## Start everything with Docker
You need [Docker](https://docs.docker.com/get-started/get-docker/) with Compose. Run these in the project folder:

```sh
docker compose up --build --detach app
docker compose run --rm pipeline
```
The first command starts the database and the website. The second downloads the public data (89 MB on disk), calculates the flags, models and scores, and loads them. Then open http://localhost:4000.

To add an analyst who can review flags:
```sh
docker compose exec app node dist/scripts/create-analyst.js YOUR_USERNAME
```
To stop, run `docker compose down`. Add `--volumes` to delete the database too.

## Set up for development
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
```
```sh
cd ml
uv sync
uv run python -m pytest
```

To download the data and measure it, run these in `ml/`:
```sh
uv run python -m tenderlens_ml.ingest.download
uv run python -m tenderlens_ml.validate.profile
```

To run the SQL analysis and the rules, which need no database, run these in `ml/`:
```sh
uv run python -m tenderlens_ml.analysis.run
uv run python -m tenderlens_ml.rules.run
```

To train the models and calculate the scores, run the rules first, then run these in `ml/`:
```sh
uv run python -m tenderlens_ml.models.train --final
uv run python -m tenderlens_ml.models.predict
uv run python -m tenderlens_ml.models.run_unsupervised
```

To load everything, copy `.env.example` to `.env`, set `MONGODB_URI`, and run `npm run migrate` in `backend/`. Then run this in `ml/`, after the rules and models:
```sh
uv run --env-file ../.env python -m tenderlens_ml.ingest.load
```
Add `--dry-run` to clean and check the data without a database.

To run the API, use these in `backend/`:
```sh
npm run create-analyst -- YOUR_USERNAME
npm run dev
```
The first command asks for a password and creates an account that can review flags. The API documentation is then at http://localhost:4000/api/v1/docs.

To open the website, keep the API running and run `npm run dev` in `frontend/`. It is then at http://localhost:5173.

To run the browser tests, use `npm run e2e` in `frontend/`. They need `MONGODB_URI` or `MONGODB_TEST_URI`, and Google Chrome. They use a separate database, `tenderlens_e2e_test`, and never touch the real one.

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
- The single-bid model is weak: ROC-AUC 0.61 on the test year. It is not used in the priority score.
- Assam bid counts are thin or missing for much of FY2021 to FY2023, and bidder names exist only for the 2022-23 files.
- Himachal Pradesh has no list of losing bidders, and 88% of its tender values have no currency.
- The two states are analysed separately and never compared as one market.

More: [Architecture](Architecture.md), [deployment](docs/deployment.md), [guided tour](walkaround.md), [progress](Progress.md).
