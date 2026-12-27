#!/bin/bash
# Renders every picture of the game and packs it into art/ and js/heads.js. See README.md here. Usage: build.sh <work folder> [parallel jobs]
set -u; HERE=$(cd "$(dirname "$0")" && pwd); W=${1:?work folder}; N=${2:-3}; mkdir -p "$W"; cd "$W" || exit 1; W=$PWD
export ANNY_DATA=${ANNY_DATA:-$W/anny/data} THREADS=${THREADS:-1} SPP=${SPP:-14}; PY=${PY:-$W/venv/bin/python}; mkdir -p prod prod_s spr/bg logs; : > failed.txt
run() { local n; n=$(echo "$*" | tr -c 'A-Za-z0-9_\n' '-'); "$PY" -I "$HERE/$1" "${@:2}" > "logs/$n.log" 2>&1 < /dev/null && ! grep -q "^FAIL" "logs/$n.log" || echo "$*" >> failed.txt; }
export -f run; export PY HERE
jobs_list() {
  for h in mia zoe ava nora lily b6 b7 b8 b9 b10; do echo "export.py $h prod base"; done
  for h in emma sofia mila yuna ivy s6 s7 s8 s9 s10; do for p in base up hair dos; do echo "export.py $h prod $p"; done; done
  while read -r k c; do echo "shared.py $k prod_s $c"; done <<'T'
tee #ffb3c7
hoodie #b8d8ff
cami #c9a7ff
sweater #ffe08a
kimono #9fe3c8
blouse #f6c3d4
cardigan #d9c3a5
sport #6b7cff
denim #6f93c4
sailor #ffffff
offshoulder #fbe7ef
dress #e0577a
satin #c9b8e8
T
  for a in pearls choker pendant layers scarf hoops stars studs drops flower; do echo "shared.py acc_$a prod_s -"; done
  for i in patch cucumber jar tube pump brush spray combk lipstick palette mascara; do echo "spr.py items/$i"; done
  for i in pad bottle scrub sponge brush guasha tweezers tweezers_on comb dryer spray mbrush lipstick blender shower curler; do echo "spr.py tools/$i"; done
  echo "room.py 960 24"
}
# colours start with '#': the line is split by read, never parsed again by a shell
jobs_list | xargs -d '\n' -P "$N" -I{} bash -c 'read -r -a a <<< "$1"; run "${a[@]}"' _ {}
"$PY" -I "$HERE/roomblur.py" && "$PY" -I "$HERE/pack.py" "${VER:-$(date +%s)}"
[ -s failed.txt ] && { echo "Failed:"; cat failed.txt; exit 1; } || echo "All done"
