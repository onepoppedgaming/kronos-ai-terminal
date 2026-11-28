#!/usr/bin/env bash
# Mac/Linux: kor  bash start.sh   (eller  bash start.sh --mock)
set -e
cd "$(dirname "$0")"
PY=$(command -v python3 || command -v python) || { echo "Installera Python 3.10+ forst."; exit 1; }
if [ ! -d Kronos/model ]; then
  echo "[1/3] Laddar ned Kronos..."
  for b in master main; do curl -fsSL -o kronos.zip "https://github.com/shiyu-coder/Kronos/archive/refs/heads/$b.zip" && break; done
  unzip -q kronos.zip && rm kronos.zip && mv Kronos-* Kronos
fi
if [ ! -f .venv/klar.txt ]; then
  echo "[2/3] Installerar paket..."
  "$PY" -m venv .venv
  .venv/bin/python -m pip install --upgrade pip
  .venv/bin/python -m pip install -r Kronos/requirements.txt
  echo ok > .venv/klar.txt
fi
echo "[3/3] Startar..."
.venv/bin/python server.py "$@"
