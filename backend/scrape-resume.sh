#!/usr/bin/env bash
#
# scrape-resume.sh — resume the historical Transfermarkt scrape after timeouts.
# Covers the whole fleet of per-league Cloud Run jobs (footy-scrape*).
#
#   ./backend/scrape-resume.sh
#
# Cloud Run job tasks cap at 24h; a per-league scrape can exceed that, so it exits
# partway and needs re-running. The scraper is resumable — it skips any game
# already in the DB — so resuming just continues where it left off.
#
# Safe to run repeatedly (and on a schedule): for each job it starts a new
# execution ONLY if that job isn't already running, so it never stacks concurrent
# scrapes of the same league. Override REGION/GCP_PROJECT via env; override the
# job set with JOBS="a b c".
set -euo pipefail

REGION="${REGION:-europe-west2}"
PROJECT="${GCP_PROJECT:-$(gcloud config get-value project 2>/dev/null || true)}"
[ -n "$PROJECT" ] || { echo "No GCP project set (gcloud config set project …)"; exit 1; }

JOBS="${JOBS:-$(gcloud run jobs list --region "$REGION" --project "$PROJECT" \
  --format='value(metadata.name)' --filter='metadata.name ~ ^footy-scrape' 2>/dev/null | sort)}"
[ -n "$JOBS" ] || { echo "No footy-scrape* jobs found in $REGION."; exit 0; }

for j in $JOBS; do
  active="$(gcloud run jobs executions list --job "$j" --region "$REGION" --project "$PROJECT" \
    --format='value(name)' --filter='status.runningCount>0' 2>/dev/null | head -1 || true)"
  if [ -n "$active" ]; then
    echo "  $j: already running ($active) — skipped"
  else
    echo "  $j: resuming…"
    gcloud run jobs execute "$j" --region "$REGION" --project "$PROJECT" >/dev/null 2>&1 \
      && echo "    started" || echo "    FAILED to start"
  fi
done
