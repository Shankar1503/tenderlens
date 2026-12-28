#!/bin/sh
# Runs the whole data pipeline in order and stops at the first problem.
set -eu
for step in ingest.download rules.run "models.train --final" models.predict \
  models.run_unsupervised ingest.load; do
  echo "== $step"
  # shellcheck disable=SC2086  # "--final" must be a separate word
  python -m tenderlens_ml.$step
done
