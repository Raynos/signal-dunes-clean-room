#!/bin/bash
# One "look": open the game in the phone-sized browser session, take shots, close the browser.
#
#   ./shot.sh [name "js" wait]...
#
# Each triple evals `js` in the page, waits `wait` seconds, then saves shots/<name>.png.
# A name of "-" evals without a screenshot; a name starting with "=" prints the eval result.
# Env: DEV=<page>   open ?dev=<page> (src/dev/<page>.ts) instead of the game
#      VW, VH       viewport (default 402x874 portrait; landscape: VW=874 VH=402)
#      QUERY        extra query string, e.g. "q=low"
# Looks are serialised with a lock, so several agents can share the one browser session.
export AGENT_BROWSER_SESSION=signal-dunes
cd "$(dirname "$0")" || exit 1
URL="http://127.0.0.1:5190/"
Q=""
[ -n "$DEV" ] && Q="dev=$DEV"
[ -n "$QUERY" ] && Q="${Q:+$Q&}$QUERY"
[ -n "$Q" ] && URL="$URL?$Q"
LOCK="${TMPDIR:-/tmp}/signal-dunes-look.lock"
for i in $(seq 1 240); do
  if mkdir "$LOCK" 2>/dev/null; then break; fi
  # stale lock (holder died): older than 3 minutes
  if [ -n "$(find "$LOCK" -maxdepth 0 -mmin +3 2>/dev/null)" ]; then rmdir "$LOCK" 2>/dev/null; fi
  sleep 1
done
trap 'agent-browser close >/dev/null 2>&1; rmdir "$LOCK" 2>/dev/null' EXIT
mkdir -p shots
if ! curl -s -o /dev/null --max-time 3 "http://127.0.0.1:5190/"; then
  echo "look server is not running: start it with  npx vite --config vite.look.config.ts"
  exit 1
fi
agent-browser set viewport "${VW:-402}" "${VH:-874}" 2 >/dev/null 2>&1
agent-browser open "$URL" >/dev/null 2>&1
ok=""
for i in $(seq 1 40); do
  r=$(agent-browser eval "window.__ready === true ? 'ready' : (window.__bootError || '')" 2>/dev/null | tail -1)
  if [[ "$r" == *ready* ]]; then ok=1; break; fi
  if [[ ${#r} -gt 4 ]]; then echo "BOOT ERROR: $r"; break; fi
  sleep 0.5
done
if [ -z "$ok" ]; then
  echo "page did not become ready"
  agent-browser errors 2>/dev/null | grep -v "^$" | head -12
  agent-browser screenshot "shots/_boot_fail.png" >/dev/null 2>&1
  exit 1
fi
while [ $# -gt 0 ]; do
  name="$1"; js="$2"; wait="${3:-0.6}"
  shift; shift; shift
  if [[ "$name" == =* ]]; then
    echo "${name#=}: $(agent-browser eval "$js" 2>/dev/null | tail -1)"
    sleep "$wait"
    continue
  fi
  if [ -n "$js" ]; then agent-browser eval "$js" >/dev/null 2>&1; fi
  sleep "$wait"
  [ "$name" != "-" ] && agent-browser screenshot "shots/$name.png" >/dev/null 2>&1
done
agent-browser errors 2>/dev/null | grep -v "^$" | head -8
exit 0
