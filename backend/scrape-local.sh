#!/usr/bin/env bash
#
# scrape-local.sh — run the Transfermarkt scrape from THIS machine, unattended,
# for as long as you like (days/a week). Your home/residential IP is what makes
# this work: TM blocks datacenter IPs (GitHub/cloud) but tolerates a polite
# residential one. This wrapper:
#   - keeps the Mac awake while it runs (caffeinate; keep it on charge),
#   - loops the resumable scraper (skips games already in the DB),
#   - cools down between passes, and rides out any temporary TM throttling
#     (the scraper backs off on 403/429 and bails a pass if hard-blocked).
#
#   ./backend/scrape-local.sh                              # full default scope
#   TM_SCRAPE_COMPS=PO1,L2 TM_SCRAPE_SEASONS=2010-2015 \   # scoped overnight test
#     ./backend/scrape-local.sh
#
# Leave it running:  nohup ./backend/scrape-local.sh >/dev/null 2>&1 &
# Watch it:          tail -f /tmp/footy-scrape-local.log
# Stop it:           Ctrl-C, or  pkill -f scrape-local.sh   (keep-awake releases with it)
#
# Track it from your PHONE (free, no account):
#   1. Install the "ntfy" app (iOS/Android) and subscribe to a topic you invent,
#      e.g. "footy-scrape-a7x9" (pick something unguessable — topics are public).
#   2. Run with that topic:  NTFY_TOPIC=footy-scrape-a7x9 ./backend/scrape-local.sh
#   Your phone then gets a push after every pass with the running game total.
#
# Config (env, all optional):
#   TM_SCRAPE_COMPS     leagues (default: the broad list below)
#   TM_SCRAPE_SEASONS   e.g. 1980-2026 (default)
#   TM_SCRAPE_DELAY_MS  per-request delay, ms (default 3000 — polite)
#   TM_SCRAPE_PROXY     optional proxy URL (paid rotating-residential gateway);
#                       run `npm i` first so undici is installed
#   INTER_PASS_SECONDS  cooldown between passes (default 900 = 15 min)
#   NTFY_TOPIC          ntfy.sh topic for phone push notifications (see above)
#   LOGFILE             default /tmp/footy-scrape-local.log
set -uo pipefail

cd "$(dirname "$0")/.."   # repo root (so npm workspace + backend/.env resolve)

export TM_SCRAPE_COMPS="${TM_SCRAPE_COMPS:-GB1,GB2,GB3,GB4,ES1,ES2,IT1,IT2,L1,L2,L3,FR1,FR2,NL1,NL2,PO1,BE1,SC1,TR1,RU1,GR1,A1,C1,DK1,NO1,SE1,PL1,UKR1,BRA1,AR1N,MLS1}"
export TM_SCRAPE_SEASONS="${TM_SCRAPE_SEASONS:-1980-2026}"
export TM_SCRAPE_DELAY_MS="${TM_SCRAPE_DELAY_MS:-3000}"
INTER_PASS_SECONDS="${INTER_PASS_SECONDS:-900}"
LOGFILE="${LOGFILE:-/tmp/footy-scrape-local.log}"
NTFY_TOPIC="${NTFY_TOPIC:-}"

DB="$(grep -E '^DATABASE_URL=' backend/.env 2>/dev/null | head -1 | cut -d= -f2-)"
# Total scraped games in the DB (blank if psql/DB unavailable).
scrape_total() { command -v psql >/dev/null 2>&1 && [ -n "$DB" ] \
  && psql "$DB" -tA -c "SELECT count(*) FROM games WHERE source='tm-scrape'" 2>/dev/null; }
# Push a one-line message to your phone via ntfy.sh (no-op if NTFY_TOPIC unset).
notify() { [ -n "$NTFY_TOPIC" ] && curl -fsS -H "Title: footy scrape" -d "$1" "https://ntfy.sh/${NTFY_TOPIC}" >/dev/null 2>&1 || true; }

# Keep the machine awake for as long as THIS script runs (releases on exit).
command -v caffeinate >/dev/null 2>&1 && caffeinate -ism -w $$ &

# Mirror everything to the log file too.
exec > >(tee -a "$LOGFILE") 2>&1

echo "================================================================"
echo "local scrape starting $(date)"
echo "  comps:   $TM_SCRAPE_COMPS"
echo "  seasons: $TM_SCRAPE_SEASONS   delay: ${TM_SCRAPE_DELAY_MS}ms   cooldown: ${INTER_PASS_SECONDS}s"
echo "  log:     $LOGFILE"
echo "  Ctrl-C to stop. The machine stays awake while this runs (keep it charging)."
echo "================================================================"
[ -n "$NTFY_TOPIC" ] && echo "  phone alerts → ntfy.sh/$NTFY_TOPIC"
notify "started — $(scrape_total || echo '?') scraped games so far"

prev="$(scrape_total || echo 0)"; prev="${prev:-0}"
pass=0
while true; do
  pass=$((pass + 1))
  echo "----- pass $pass  $(date) -----"
  npm run scrape:tm --workspace=backend || echo "(scraper exited non-zero — will retry)"
  total="$(scrape_total || echo "$prev")"; total="${total:-$prev}"
  delta=$((total - prev)); prev="$total"
  echo "----- pass $pass finished $(date); +$delta this pass, $total total; cooling down ${INTER_PASS_SECONDS}s -----"
  notify "pass $pass: +$delta, $total scraped games total"
  sleep "$INTER_PASS_SECONDS"
done
