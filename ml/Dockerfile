# The data pipeline: download, clean, rules, models, scores, load.
FROM python:3.14-slim
# LightGBM needs the OpenMP library.
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*
COPY --from=ghcr.io/astral-sh/uv:0.14.0 /uv /bin/uv
ENV UV_PYTHON_DOWNLOADS=never PATH="/app/ml/.venv/bin:$PATH"
WORKDIR /app/ml
COPY ml/pyproject.toml ml/uv.lock ml/README.md ./
RUN uv sync --locked --no-dev --no-install-project
COPY ml/src ./src
COPY ml/run_all.sh ./
RUN uv sync --locked --no-dev
COPY data/manifest.json /app/data/
RUN mkdir -p /app/docs /app/data/raw /app/data/processed /app/data/labels && useradd --create-home app && chown -R app /app/data /app/docs /app/ml
USER app
CMD ["sh", "run_all.sh"]
