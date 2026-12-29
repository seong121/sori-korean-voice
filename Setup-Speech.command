#!/bin/zsh
set -eu
cd "$(dirname "$0")"
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
if [[ ! -x work/tools/bin/uv ]]; then
  python3 -m venv work/tools
  work/tools/bin/python -m pip install uv
fi
work/tools/bin/uv python install 3.11
work/tools/bin/uv venv --python 3.11 --allow-existing work/speech-env
work/tools/bin/uv pip install --python work/speech-env/bin/python -r mac/requirements-speech.txt
work/tools/bin/uv pip install --python work/speech-env/bin/python --target work/ko-site python-mecab-ko==1.3.7
print '설치를 마쳤습니다. Start-Mac.command로 실행하면 음성 모델을 준비합니다.'
