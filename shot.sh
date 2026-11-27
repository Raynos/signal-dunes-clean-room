#!/bin/bash
# usage: ./shot.sh <name> [js to eval first] [wait seconds]
export AGENT_BROWSER_SESSION=signal-dunes
if [ -n "$2" ]; then agent-browser eval "$2" >/dev/null 2>&1; fi
sleep "${3:-0.6}"
agent-browser screenshot "shots/$1.png" >/dev/null 2>&1
agent-browser errors 2>/dev/null | grep -v "^$" | head -8
