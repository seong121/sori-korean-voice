"""Keep the loopback AI bridge available when launched by the user's LaunchAgent."""
import json
import os
from pathlib import Path
import runpy
import shutil
import subprocess
import sys
import time
import urllib.request


def available():
    try:
        with urllib.request.urlopen("http://127.0.0.1:11434/api/tags", timeout=3) as response:
            json.load(response)
        return True
    except (OSError, ValueError):
        return False


if __name__ == "__main__":
    if not available():
        executable = shutil.which("ollama")
        if not executable:
            raise SystemExit("Ollama가 설치되어 있지 않습니다.")
        subprocess.Popen([executable, "serve"], env={**os.environ, "OLLAMA_HOST": "127.0.0.1:11434"})
        for attempt in range(60):
            if available():
                break
            time.sleep(1)
        else:
            raise SystemExit("Ollama 시작 대기 시간을 초과했습니다.")
    server = Path(__file__).with_name("server.py")
    sys.argv = [str(server)]
    runpy.run_path(str(server), run_name="__main__")
