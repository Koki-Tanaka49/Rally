#!/bin/sh
# 会場を本番の画質でレンダリングし、public/ へ置く。4コアのCPUで30分ほどかかる。
set -e
cd "$(dirname "$0")"
PYTHON=${PYTHON:-../.venv/bin/python}
for job in "table 1 128" "court 1 128" "env 1 192" "idle 1 40" "cheer1 1 32" "cheer2 1 32"; do
  set -- $job
  "$PYTHON" stadium.py "$1" render "$2" "$3"
done
cp render/light-table.webp render/light-court.webp ../public/
cp render/env.webp ../public/surroundings.webp
cp render/idle.webp ../public/stands.webp
cp render/cheer1.webp ../public/stands-up.webp
cp render/cheer2.webp ../public/stands-down.webp
