"""Keep a private-token Cloudflare bridge connected to the Vercel frontend."""
import os
from pathlib import Path
import re
import secrets
import shutil
import subprocess
import time

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / "work"


def publish(url, token):
    print("공유 터널 준비 완료 · Vercel 연결을 갱신합니다.", flush=True)
    cli = [shutil.which("npx") or "/usr/local/bin/npx", "--yes", "vercel@latest"]
    for name, value in (("SORI_BACKEND_URL", url), ("SORI_BRIDGE_TOKEN", token)):
        command = cli + ["env", "add", name, "--environment", "production", "--force", "--sensitive", "--yes"]
        result = subprocess.run(command, input=value, text=True, cwd=ROOT, capture_output=True, timeout=90)
        if result.returncode:
            raise RuntimeError(f"Vercel 환경 변수 등록 실패: {name}")
    result = subprocess.run(cli + ["deploy", "--prod", "--yes"], cwd=ROOT, capture_output=True, text=True, timeout=300)
    if result.returncode:
        raise RuntimeError("Vercel 재배포 실패 · CLI 로그인 및 프로젝트 연결 확인")
    (WORK / "share-url").write_text(url)
    print("Mac 공유 서버를 공개 사이트에 연결했습니다.", flush=True)


if __name__ == "__main__":
    WORK.mkdir(exist_ok=True)
    key = WORK / "bridge-token"
    if not key.exists():
        key.write_text(secrets.token_urlsafe(48))
        key.chmod(0o600)
    token = key.read_text().strip()
    binary = shutil.which("cloudflared") or "/opt/homebrew/bin/cloudflared"
    while True:
        tunnel = subprocess.Popen([binary, "tunnel", "--url", "http://127.0.0.1:8765", "--no-autoupdate"],
            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        try:
            announced = False
            for line in tunnel.stdout:
                match = re.search(r"https://[a-z0-9-]+\.trycloudflare\.com", line)
                if match and not announced:
                    announced = True
                    publish(match.group(0), token)
            tunnel.wait()
        finally:
            tunnel.terminate()
            try:
                tunnel.wait(timeout=10)
            except subprocess.TimeoutExpired:
                tunnel.kill()
        time.sleep(10)
