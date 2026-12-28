# Deployment

The website and API run as one free web service on [Render](https://render.com/docs/free), built from the `Dockerfile`. The data is on a free MongoDB Atlas cluster.

## Before the first deployment
1. **Load the data** from your computer, as the README describes. The website never changes the tenders or the collections.
2. **Create a database user for the site** in Atlas, under "Database Access". Give it only the specific privilege `readWrite` on the database `tenderlens`. Keep your own user for loading data.
3. **Create the service.** In Render, choose New, then Blueprint, and pick this repository. Render reads `render.yaml` and asks for `MONGODB_URI`. Enter the address with the site's own user. It must end with `/tenderlens`.
4. **Let Render reach the database.** On the service's page, open Connect, then Outbound, and copy the address ranges. Add them in Atlas under "Network Access". Then choose Manual Deploy, because the first start fails without the database.

## After each deployment
- `/api/v1/health` must answer `"status":"ok"`.
- Open the overview, a search, one tender and the predictor.
- After the first deployment, check `TRUST_PROXY`. Two people on different networks must not share one limit in the `RateLimit-Remaining` header.

## Good to know
- A free service sleeps after 15 minutes without visitors and needs about a minute to wake up. Open the site shortly before a demo.
- The free plan includes 750 hours and 5 GB of traffic a month (checked 2026-12-28).
- To go back to an older version, choose it in Render under Events and roll back.
- Accounts for analysts are created from your computer with `npm run create-analyst -- USERNAME`.
