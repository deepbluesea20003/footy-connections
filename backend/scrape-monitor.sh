#!/usr/bin/env bash
#
# scrape-monitor.sh — one-shot status snapshot of the historical Transfermarkt
# scrape. Covers the whole fleet of per-league Cloud Run jobs (footy-scrape*).
# Run it any time:
#
#   ./backend/scrape-monitor.sh
#
# Shows: per-job running/idle state, and (if psql + DATABASE_URL are available)
# the cumulative scraped rows in the DB broken down by competition. Read-only.
# Override REGION/GCP_PROJECT via env; override the job set with JOBS="a b c".
set -euo pipefail

REGION="${REGION:-europe-west2}"
PROJECT="${GCP_PROJECT:-$(gcloud config get-value project 2>/dev/null || true)}"
[ -n "$PROJECT" ] || { echo "No GCP project set (gcloud config set project …)"; exit 1; }

# All footy-scrape* jobs (per-league), unless JOBS is set explicitly.
JOBS="${JOBS:-$(gcloud run jobs list --region "$REGION" --project "$PROJECT" \
  --format='value(metadata.name)' --filter='metadata.name ~ ^footy-scrape' 2>/dev/null | sort)}"
[ -n "$JOBS" ] || { echo "No footy-scrape* jobs found in $REGION."; exit 0; }

echo "== jobs =="
any_running=0
for j in $JOBS; do
  active="$(gcloud run jobs executions list --job "$j" --region "$REGION" --project "$PROJECT" \
    --format='value(name)' --filter='status.runningCount>0' 2>/dev/null | head -1 || true)"
  if [ -n "$active" ]; then printf '  %-20s RUNNING (%s)\n' "$j" "$active"; any_running=1
  else printf '  %-20s idle\n' "$j"; fi
done
[ "$any_running" -eq 1 ] && echo "STATUS: scraping" || echo "STATUS: all idle — ./backend/scrape-resume.sh to continue"

# Cumulative DB progress by competition — optional (needs psql + a DATABASE_URL).
DB="${DATABASE_URL:-}"
if [ -z "$DB" ] && [ -f "$(dirname "$0")/.env" ]; then
  DB="$(grep -E '^DATABASE_URL=' "$(dirname "$0")/.env" | head -1 | cut -d= -f2-)"
fi
if command -v psql >/dev/null 2>&1 && [ -n "$DB" ]; then
  echo
  echo "== scraped games by competition =="
  psql "$DB" -tA -F': ' -c \
    "SELECT competition_id, count(*)||' games, '||count(DISTINCT season)||' seasons'
       FROM games WHERE source='tm-scrape' GROUP BY competition_id ORDER BY competition_id;" 2>/dev/null || echo "(db query skipped)"
  psql "$DB" -tA -F': ' -c \
    "SELECT 'TOTAL scraped games', count(*) FROM games WHERE source='tm-scrape'
     UNION ALL SELECT 'total players', count(*) FROM players;" 2>/dev/null || true
fi
