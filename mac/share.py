"""Keep a private-token Cloudflare bridge connected to the Vercel frontend."""
import os
from pathlib import Path
import re
import secrets
import shutil
import subprocess
import threading
import time
import requests
import ipaddress
import json
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / "work"


def reachable(url, token):
    try:
        response = requests.get(url + "/status", headers={"X-Sori-Bridge": token}, timeout=10)
        return response.status_code == 200 and response.json().get("local") is True
    except (requests.RequestException, ValueError):
        # A local negative DNS cache may outlive Quick Tunnel publication.
        # Resolve only this health probe using HTTPS DNS; curl still validates
        # the original hostname's TLS certificate and keeps the token off argv.
        try:
            host = urlsplit(url).hostname
            if not host or not host.endswith(".trycloudflare.com"):
                return False
            answer = requests.get("https://dns.google/resolve", params={"name": host, "type": "A"}, timeout=5).json()
            addresses = [item["data"] for item in answer.get("Answer", []) if item.get("type") == 1]
            if not addresses:
                return False
            address = str(ipaddress.ip_address(addresses[0]))
            config = f'url = "{url}/status"\nresolve = "{host}:443:{address}"\nheader = "X-Sori-Bridge: {token}"\nmax-time = 10\nsilent\nfail\n'
            result = subprocess.run(["/usr/bin/curl", "--config", "-"], input=config, text=True, capture_output=True, timeout=12)
            return result.returncode == 0 and json.loads(result.stdout).get("local") is True
        except (requests.RequestException, ValueError, OSError, subprocess.TimeoutExpired):
            return False


def wait_for_tunnel(url, token, tunnel):
    print("공유 주소의 실제 연결을 확인합니다.", flush=True)
    # Quick Tunnel DNS can appear minutes after the connector registers.
    # Recreating it too soon assigns a new hostname and restarts that delay.
    deadline = time.monotonic() + 1200
    while tunnel.poll() is None and time.monotonic() < deadline:
        if reachable(url, token):
            return
        time.sleep(5)
    raise RuntimeError("공유 주소 연결 실패 · 새 터널로 다시 연결합니다.")


def watch_tunnel(url, token, tunnel, stopped):
    failures = 0
    while not stopped.wait(30):
        failures = 0 if reachable(url, token) else failures + 1
        if failures >= 2:
            print("공유 연결 중단 감지 · 터널을 다시 시작합니다.", flush=True)
            tunnel.terminate()
            return


def publish(url, token):
    print("공유 터널 준비 완료 · Vercel 연결을 갱신합니다.", flush=True)
    cli = [shutil.which("npx") or "/usr/local/bin/npx", "--yes", "vercel@latest"]
    values = [("SORI_BACKEND_URL", url)]
    key_registered = WORK / "bridge-key-registered"
    if not key_registered.exists():
        values.append(("SORI_BRIDGE_TOKEN", token))
    for name, value in values:
        command = cli + ["env", "add", name, "--environment", "production", "--force", "--sensitive", "--yes"]
        result = subprocess.run(command, input=value, text=True, cwd=ROOT, capture_output=True, timeout=90)
        if result.returncode:
            raise RuntimeError(f"Vercel 환경 변수 등록 실패: {name}")
        if name == "SORI_BRIDGE_TOKEN":
            key_registered.touch()
    result = subprocess.run(cli + ["deploy", "--prod", "--yes"], cwd=ROOT, capture_output=True, text=True, timeout=300)
    if result.returncode:
        raise RuntimeError("Vercel 재배포 실패 · CLI 로그인 및 프로젝트 연결 확인")
    (WORK / "share-url").write_text(url)
    print("Mac 공유 서버를 공개 사이트에 연결했습니다.", flush=True)


def connect_and_watch(url, token, tunnel, stopped):
    try:
        wait_for_tunnel(url, token, tunnel)
    except (RuntimeError, subprocess.TimeoutExpired) as error:
        print(str(error), flush=True)
        tunnel.terminate()
        return
    while not stopped.is_set() and tunnel.poll() is None:
        try:
            publish(url, token)
        except (RuntimeError, subprocess.TimeoutExpired) as error:
            print(f"사이트 설정 갱신 재시도 · {error}", flush=True)
            if not reachable(url, token):
                tunnel.terminate()
                return
            stopped.wait(15)
            continue
        watch_tunnel(url, token, tunnel, stopped)
        return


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
        stopped = threading.Event()
        try:
            announced = False
            for line in tunnel.stdout:
                with (WORK / "cloudflared.log").open("a") as log:
                    log.write(line)
                match = re.search(r"https://[a-z0-9-]+\.trycloudflare\.com", line)
                if match and not announced:
                    announced = True
                    url = match.group(0)
                    threading.Thread(target=connect_and_watch, args=(url, token, tunnel, stopped), daemon=True).start()
            tunnel.wait()
        except (RuntimeError, subprocess.TimeoutExpired) as error:
            print(str(error), flush=True)
        finally:
            stopped.set()
            tunnel.terminate()
            try:
                tunnel.wait(timeout=10)
            except subprocess.TimeoutExpired:
                tunnel.kill()
        time.sleep(10)
