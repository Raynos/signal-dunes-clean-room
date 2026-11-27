#!/bin/bash
# One chunk of an autoplay run on a real save, carried between browser sessions in shots/run/save.json
# (the look browser keeps no local storage between sessions, and it idles out if left alone for
# minutes, hence a probe every minute).
#   tools/autoplay-run.sh first|next [minutes=8]     EXTRA="js" runs once before the bot starts
# Run it as a background task of at most 9 minutes and chain "next" chunks; never edit src/ meanwhile.
cd "$(dirname "$0")/.." || exit 1
SP="shots/run"; mkdir -p "$SP"
AUTO="$(grep -v '^//' tools/autoplay.js)"
PR="typeof __auto==='object' ? (Math.round(G.time.real)+'s L'+G.rpg.level+' heap '+Math.round(performance.memory.usedJSHeapSize/1e6)+'MB :: '+__auto.log[__auto.log.length-1]) : 'NO PAGE STATE'"
if [ "$1" = first ]; then PRE="localStorage.clear(); location.reload(); 1"
else PRE="localStorage.clear(); Object.entries($(cat "$SP/save.json")).forEach(([k,v])=>localStorage.setItem(k,v)); location.reload(); 1"; fi
ARGS=()
for i in $(seq 1 "${2:-8}"); do ARGS+=("=p$i" "$PR" 58); done
QUERY=notitle ./shot.sh - "$PRE" 9 =start "'L'+G.rpg.level+' xp '+G.rpg.xp+' '+JSON.stringify(G.quests.getTracker().map(t=>t.stepTitle))" 0 - "${EXTRA:-1}" 1 - "$AUTO" 2 "${ARGS[@]}" =log "JSON.stringify(__auto.log)+' L'+G.rpg.level+' xp '+G.rpg.xp+' tp '+__auto.tp" 0 - "import('/src/rpg/save.ts').then(m=>m.saveGame())" 1.5 =SAVE "JSON.stringify(Object.fromEntries(Object.entries(localStorage)))" 0 c1 "1" 0 > "$SP/chunk.out" 2>&1
python3 - "$SP" <<'PY'
import sys, json
sp = sys.argv[1]
for line in open(sp + '/chunk.out'):
    if line.startswith('SAVE: '):
        raw = line[6:].strip()
        try:
            s = json.loads(raw)           # the eval result is a JSON-quoted string
            json.loads(s)
            open(sp + '/save.json', 'w').write(s)
            print('save exported', len(s), 'bytes')
        except Exception as e:
            print('SAVE PARSE FAILED', e, raw[:80])
    else:
        print(line.rstrip().replace('\\",\\"', '\n')[:6000])
PY
