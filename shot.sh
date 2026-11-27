#!/bin/bash
# usage: ./shot.sh <name> [js to eval first] [wait seconds]
# Reuses one phone-sized browser session; reopens the game if the session went away.
export AGENT_BROWSER_SESSION=signal-dunes
URL=http://127.0.0.1:5183/
cur=$(agent-browser get url 2>/dev/null | tail -1)
if [[ "$cur" != "$URL"* ]]; then
  agent-browser set viewport "${VW:-402}" "${VH:-874}" 2 >/dev/null 2>&1
  agent-browser open "$URL" >/dev/null 2>&1
  for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
    r=$(agent-browser eval "window.__ready === true" 2>/dev/null | tail -1)
    [[ "$r" == "true" ]] && break
    sleep 1
  done
fi
if [ -n "$2" ]; then agent-browser eval "$2" >/dev/null 2>&1; fi
sleep "${3:-0.6}"
agent-browser screenshot "shots/$1.png" >/dev/null 2>&1
agent-browser errors 2>/dev/null | grep -v "^$" | head -8
