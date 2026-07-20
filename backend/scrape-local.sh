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
#   Your phone then gets a push when a nation finishes ("✅ Netherlands (NL1)
#   complete"), if TM starts blocking ("⚠️ stalled"), and once when everything's
#   caught up — not a ping every pass.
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
# Scraped games for one league.
league_total() { psql "$DB" -tA -c "SELECT count(*) FROM games WHERE source='tm-scrape' AND competition_id='$1'" 2>/dev/null; }
# Friendly "Nation (CODE)" label for notifications.
nation() { case "$1" in
  GB[1-4]) echo "England ($1)";; ES[12]) echo "Spain ($1)";; IT[12]) echo "Italy ($1)";;
  L[123]) echo "Germany ($1)";; FR[12]) echo "France ($1)";; NL[12]) echo "Netherlands ($1)";;
  PO1) echo "Portugal ($1)";; BE1) echo "Belgium ($1)";; SC1) echo "Scotland ($1)";;
  TR1) echo "Turkey ($1)";; RU1) echo "Russia ($1)";; GR1) echo "Greece ($1)";;
  A1) echo "Austria ($1)";; C1) echo "Switzerland ($1)";; DK1) echo "Denmark ($1)";;
  NO1) echo "Norway ($1)";; SE1) echo "Sweden ($1)";; PL1) echo "Poland ($1)";;
  UKR1) echo "Ukraine ($1)";; BRA1) echo "Brazil ($1)";; AR1N) echo "Argentina ($1)";;
  MLS1) echo "USA ($1)";; *) echo "$1";; esac; }
# Track already-announced-complete leagues as a padded string (macOS bash 3.2 has
# no associative arrays).
completed=" "
is_done()     { case "$completed" in *" $1 "*) return 0;; *) return 1;; esac; }
mark_done()   { is_done "$1" || completed="$completed$1 "; }
unmark_done() { completed="${completed// $1 / }"; }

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

IFS=',' read -ra LEAGUES <<< "$TM_SCRAPE_COMPS"
blocked_notified=0          # a sustained block pings "stalled" only once
all_done_notified=0         # "all caught up" pings only once
round=0

while true; do
  round=$((round + 1))
  echo "===== round $round  $(date) ====="
  round_new=0; hit_block=0; round_crashes=0

  for L in "${LEAGUES[@]}"; do
    before="$(league_total "$L")"; before="${before:-0}"
    # One league at a time so completion is a clean boundary. Scraper exits 3 if
    # TM blocked it (vs 0 for a clean finish).
    TM_SCRAPE_COMPS="$L" npm run scrape:tm --workspace=backend
    code=$?
    after="$(league_total "$L")"; after="${after:-$before}"
    delta=$(( after - before )); round_new=$(( round_new + delta ))

    if [ "$code" -eq 3 ]; then
      echo "  $(nation "$L"): BLOCKED (stalled) at $after games"
      unmark_done "$L"; all_done_notified=0; hit_block=1
      if [ "$blocked_notified" -eq 0 ]; then
        notify "⚠️ stalled — TM is blocking (at $(nation "$L")). Cooling down ${INTER_PASS_SECONDS}s and retrying."
        blocked_notified=1
      fi
      echo "  cooling down ${INTER_PASS_SECONDS}s after block…"; sleep "$INTER_PASS_SECONDS"
      break                 # a block is IP-wide — stop hammering, restart the round
    fi

    blocked_notified=0      # a clean league run means we're not blocked
    if [ "$code" -ne 0 ]; then
      # Crash (e.g. dropped DB connection), NOT completion — a crash with zero
      # new games must not fire a spurious ✅. Next round retries this league.
      echo "  $(nation "$L"): scraper exited $code (+$delta banked) — will retry next round"
      unmark_done "$L"; all_done_notified=0; round_crashes=$((round_crashes + 1))
    elif [ "$delta" -gt 0 ]; then
      echo "  $(nation "$L"): +$delta ($after games)"
      unmark_done "$L"; all_done_notified=0
    elif [ "$after" -gt 0 ] && ! is_done "$L"; then
      echo "  $(nation "$L"): COMPLETE ($after games)"
      notify "✅ $(nation "$L") complete — $after games"
      mark_done "$L"
    fi
  done

  [ "$hit_block" -eq 1 ] && continue   # restart the round after a block cooldown

  echo "----- round $round done: +$round_new new, $round_crashes crashed, $(scrape_total) total  $(date) -----"
  if [ "$round_new" -eq 0 ] && [ "$round_crashes" -eq 0 ]; then
    if [ "$all_done_notified" -eq 0 ]; then
      notify "🎉 all leagues caught up — $(scrape_total) scraped games. Still watching for new data."
      all_done_notified=1
    fi
    sleep 21600            # nothing new — idle 6h before re-checking
  else
    sleep "$INTER_PASS_SECONDS"
  fi
done
