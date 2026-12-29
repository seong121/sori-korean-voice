#!/bin/zsh
set -eu
cd "$(dirname "$0")"
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
if curl -fsS http://127.0.0.1:8765/status >/dev/null 2>&1; then
  open 'https://web-blush-two-52.vercel.app'
  exit 0
fi
if ! command -v python3 >/dev/null || ! command -v ollama >/dev/null; then
  print "Python 3와 Ollama가 필요합니다. https://ollama.com/download/mac"
  read -r "?Enter를 누르면 닫습니다. "
  exit 1
fi
if ! curl -fsS http://127.0.0.1:11434/api/tags >/dev/null 2>&1; then
  open -a Ollama
  for attempt in {1..30}; do
    curl -fsS http://127.0.0.1:11434/api/tags >/dev/null 2>&1 && break
    sleep 1
  done
fi
if ! ollama show "${SORI_MODEL:-ministral-3:3b}" >/dev/null 2>&1; then
  ollama pull "${SORI_MODEL:-ministral-3:3b}"
fi
if [[ ! -x work/speech-env/bin/python ]]; then
  print '먼저 Setup-Speech.command를 실행해 주세요.'
  exit 1
fi
exec work/speech-env/bin/python mac/server.py --open --web
