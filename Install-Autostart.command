#!/bin/zsh
set -eu
cd "$(dirname "$0")"
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
command -v python3 >/dev/null
command -v ollama >/dev/null
python3 - <<'PY'
from pathlib import Path
import plistlib
import sys

root = Path.cwd()
logs = Path.home() / 'Library/Logs/Sori'
logs.mkdir(parents=True, exist_ok=True)
target = Path.home() / 'Library/LaunchAgents/kr.sori.local-ai.plist'
target.parent.mkdir(parents=True, exist_ok=True)
configuration = {
    'Label': 'kr.sori.local-ai',
    'ProgramArguments': [sys.executable, str(root / 'mac/service.py')],
    'WorkingDirectory': str(root),
    'EnvironmentVariables': {'PATH': '/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin'},
    'RunAtLoad': True,
    'KeepAlive': True,
    'ThrottleInterval': 10,
    'StandardOutPath': str(logs / 'server.log'),
    'StandardErrorPath': str(logs / 'error.log'),
}
with target.open('wb') as output:
    plistlib.dump(configuration, output)
target.chmod(0o600)
print(target)
PY
launchctl bootout "gui/$(id -u)/kr.sori.local-ai" >/dev/null 2>&1 || true
launchctl bootstrap "gui/$(id -u)" "$HOME/Library/LaunchAgents/kr.sori.local-ai.plist"
print '자동 시작을 설정했습니다. 다음 로그인부터도 로컬 AI를 자동 실행합니다.'
