"""Mac launcher: Python standard library, local Ollama and macOS speech."""
import argparse
import hmac
import json
import os
from pathlib import Path
import threading
import urllib.error
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = Path(__file__).resolve().parent
MODEL = os.environ.get("SORI_MODEL", "ministral-3:3b")
OLLAMA = "http://127.0.0.1:11434"
WEB_ORIGIN = "https://web-blush-two-52.vercel.app"
LOCK = threading.Lock()
BRIDGE_KEY = Path(__file__).resolve().parents[1] / "work/bridge-token"
from speech import speech, STT_MODEL, TTS_MODEL


def ollama(path, data=None, timeout=5):
    request = urllib.request.Request(
        OLLAMA + path,
        data=json.dumps(data).encode() if data is not None else None,
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.load(response)


class Handler(BaseHTTPRequestHandler):
    def authorized(self):
        port = self.server.server_address[1]
        if self.headers.get("Host") in (f"127.0.0.1:{port}", f"localhost:{port}"):
            return self.allowed_origin()
        if not BRIDGE_KEY.is_file():
            return False
        supplied = self.headers.get("X-Sori-Bridge", "")
        return bool(supplied) and hmac.compare_digest(supplied, BRIDGE_KEY.read_text().strip())

    def allowed_origin(self):
        origin = self.headers.get("Origin")
        port = self.server.server_address[1]
        return origin is None or origin in (
            WEB_ORIGIN, f"http://127.0.0.1:{port}", f"http://localhost:{port}"
        )

    def send(self, status, payload, content_type="application/json; charset=utf-8"):
        if isinstance(payload, (dict, list)):
            payload = json.dumps(payload, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Vary", "Origin")
        if self.allowed_origin() and self.headers.get("Origin"):
            self.send_header("Access-Control-Allow-Origin", self.headers["Origin"])
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Sori")
            self.send_header("Access-Control-Allow-Private-Network", "true")
        self.end_headers()
        self.wfile.write(payload)

    def do_OPTIONS(self):
        if not self.authorized():
            return self.send(403, {"error": "이 사이트의 연결은 허용되지 않습니다."})
        self.send(204, b"")

    def do_GET(self):
        if self.path.startswith("/api/"):
            self.path = self.path[4:]
        if not self.authorized():
            return self.send(403, {"error": "이 사이트의 연결은 허용되지 않습니다."})
        if self.path == "/":
            self.send(200, (ROOT.parent / "web/index.html").read_bytes(), "text/html; charset=utf-8")
        elif self.path == "/app.js":
            self.send(200, (ROOT.parent / "web/app.js").read_bytes(), "text/javascript; charset=utf-8")
        elif self.path == "/status":
            try:
                models = ollama("/api/tags")["models"]
                ready = any(m["name"] == MODEL for m in models)
                message = "대화 준비 완료" if ready else f"모델 설치 필요 · ollama pull {MODEL}"
            except (OSError, ValueError, KeyError):
                ready, message = False, "Ollama를 실행해 주세요"
            self.send(200, {"ready": ready, "status": message, "model": MODEL, "local": True,
                "speechReady": speech.ready, "speechStatus": speech.message, "stt": STT_MODEL, "tts": TTS_MODEL})
        else:
            self.send(404, {"error": "페이지를 찾을 수 없습니다."})

    def do_POST(self):
        if self.path.startswith("/api/"):
            self.path = self.path[4:]
        if not self.authorized() or self.headers.get("X-Sori") != "1":
            return self.send(403, {"error": "요청을 허용하지 않습니다."})
        if self.path not in ("/reply", "/speak", "/listen"):
            return self.send(404, {"error": "지원하지 않는 기능입니다."})
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= (1920000 if self.path == "/listen" else 32000):
                return self.send(413, {"error": "요청이 너무 큽니다."})
            raw = self.rfile.read(size)
            if self.path == "/listen":
                if size % 4:
                    return self.send(400, {"error": "PCM 음성 형식을 확인해 주세요."})
                if not speech.ready:
                    return self.send(503, {"error": speech.message})
                if not speech.lock.acquire(blocking=False):
                    return self.send(429, {"error": "다른 음성을 처리 중입니다. 잠시 후 다시 시도해 주세요."})
                try:
                    text = speech.transcribe(raw)
                finally:
                    speech.lock.release()
                return self.send(200, {"text": text, "model": STT_MODEL})
            data = json.loads(raw)
            if self.path == "/reply":
                if not isinstance(data, list) or not data or any(
                    not isinstance(m, dict) or m.get("role") not in ("user", "assistant")
                    or not isinstance(m.get("content"), str) for m in data
                ):
                    return self.send(400, {"error": "대화 형식이 올바르지 않습니다."})
                messages = [{"role": "system", "content":
                    "당신은 한국어 음성 도우미입니다. 반드시 한국어 존댓말로 핵심만 한두 문장으로 답하세요. 기호나 마크다운을 쓰지 마세요."}]
                messages.extend({"role": m["role"], "content": m["content"][:500]} for m in data[-8:])
                with LOCK:
                    result = ollama("/api/chat", {"model": MODEL, "messages": messages,
                        "stream": False, "think": False,
                        "options": {"num_predict": 256, "num_ctx": 4096}}, timeout=180)
                    text = result["message"]["content"].strip()
                if result.get("done_reason") == "length":
                    raise ValueError("답변을 끝내지 못했습니다. 질문을 짧게 바꿔 다시 시도해 주세요.")
                if "</think>" in text:
                    text = text.split("</think>", 1)[1].strip()
                elif "<think>" in text:
                    text = ""
                if not text:
                    raise ValueError("답변이 비어 있습니다. 다시 질문해 주세요.")
                self.send(200, {"text": text})
            else:
                if not isinstance(data, str) or not data.strip() or len(data) > 2000:
                    return self.send(400, {"error": "음성으로 읽을 문장을 확인해 주세요."})
                if not speech.ready:
                    return self.send(503, {"error": speech.message})
                if not speech.lock.acquire(blocking=False):
                    return self.send(429, {"error": "다른 음성을 처리 중입니다. 잠시 후 다시 시도해 주세요."})
                try:
                    wav = speech.speak(data)
                finally:
                    speech.lock.release()
                self.send(200, wav, "audio/wav")
        except (ValueError, TypeError) as error:
            self.send(400, {"error": str(error)})
        except (OSError, KeyError, RuntimeError):
            self.send(503, {"error": "모델 서버 상태를 확인하고 다시 시도해 주세요."})


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--open", action="store_true")
    parser.add_argument("--web", action="store_true", help="배포된 웹 화면 열기")
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    threading.Thread(target=speech.load, daemon=True).start()
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    url = f"http://127.0.0.1:{args.port}"
    print(f"소리 Mac · {url} · 종료: Ctrl+C", flush=True)
    if args.open:
        webbrowser.open(WEB_ORIGIN if args.web else url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
