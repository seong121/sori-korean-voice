#!/bin/zsh
set -eu
cd "$(dirname "$0")"
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
command -v cloudflared >/dev/null
command -v npx >/dev/null
work/speech-env/bin/python - <<'PY'
from pathlib import Path
import plistlib
root = Path.cwd()
logs = Path.home() / 'Library/Logs/Sori'
logs.mkdir(parents=True, exist_ok=True)
target = Path.home() / 'Library/LaunchAgents/kr.sori.share.plist'
config = {
    'Label': 'kr.sori.share',
    'ProgramArguments': [str(root / 'work/speech-env/bin/python'), str(root / 'mac/share.py')],
    'WorkingDirectory': str(root),
    'EnvironmentVariables': {'PATH': '/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin'},
    'RunAtLoad': True, 'KeepAlive': True, 'ThrottleInterval': 30,
    'StandardOutPath': str(logs / 'share.log'),
    'StandardErrorPath': str(logs / 'share-error.log'),
}
with target.open('wb') as out:
    plistlib.dump(config, out)
target.chmod(0o600)
PY
launchctl bootout "gui/$(id -u)/kr.sori.share" >/dev/null 2>&1 || true
launchctl bootstrap "gui/$(id -u)" "$HOME/Library/LaunchAgents/kr.sori.share.plist"
print '공유 서버 자동 연결을 설정했습니다. 운영자의 Vercel 로그인이 유지되어야 합니다.'
