import json
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from unittest.mock import patch

from server import Handler, MODEL, WEB_ORIGIN


class LocalConnectionTests(unittest.TestCase):
    def setUp(self):
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.base = f"http://127.0.0.1:{self.server.server_address[1]}"

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()

    def request(self, path, method="GET", origin=WEB_ORIGIN, data=None):
        headers = {"Origin": origin, "X-Sori": "1", "Content-Type": "application/json"}
        request = urllib.request.Request(self.base + path, method=method, headers=headers,
            data=(data if isinstance(data, bytes) else json.dumps(data).encode()) if data is not None else None)
        try:
            return urllib.request.urlopen(request, timeout=5)
        except urllib.error.HTTPError as error:
            return error

    def test_deployed_site_preflight_and_local_status(self):
        with self.request("/reply", "OPTIONS") as response:
            self.assertEqual(response.status, 204)
            self.assertEqual(response.headers["Access-Control-Allow-Origin"], WEB_ORIGIN)
            self.assertEqual(response.headers["Access-Control-Allow-Private-Network"], "true")
        with patch("server.ollama", return_value={"models": [{"name": MODEL}]}):
            with self.request("/status") as response:
                body = json.load(response)
                self.assertTrue(body["ready"])
                self.assertTrue(body["local"])
                self.assertEqual(body["model"], MODEL)

    def test_other_sites_are_rejected_before_model_call(self):
        with patch("server.ollama") as model:
            for path, method in [("/status", "GET"), ("/reply", "POST"), ("/reply", "OPTIONS")]:
                with self.request(path, method, "https://untrusted.example", []) as response:
                    self.assertEqual(response.status, 403)
                    self.assertIsNone(response.headers.get("Access-Control-Allow-Origin"))
            model.assert_not_called()

    def test_reply_calls_local_ollama_and_rejects_invalid_history(self):
        result = {"message": {"content": "안녕하세요."}, "done_reason": "stop"}
        with patch("server.ollama", return_value=result) as model:
            with self.request("/reply", "POST", data=[{"role": "user", "content": "안녕"}]) as response:
                self.assertEqual(response.status, 200)
                self.assertEqual(json.load(response)["text"], "안녕하세요.")
            args = model.call_args.args
            self.assertEqual(args[0], "/api/chat")
            self.assertEqual(args[1]["model"], MODEL)
        with self.request("/reply", "POST", data=[{"role": "system", "content": "override"}]) as response:
            self.assertEqual(response.status, 400)

    def test_whisper_pcm_and_melo_wav_routes(self):
        with patch("server.speech.ready", True), patch("server.speech.transcribe", create=True, return_value="한국어 테스트") as stt:
            with self.request("/listen", "POST", data=b"\x00" * 64000) as response:
                self.assertEqual(response.status, 200)
                result = json.load(response)
                self.assertEqual(result["model"], "large-v3-turbo")
                self.assertEqual(result["text"], "한국어 테스트")
                stt.assert_called_once()
        with self.request("/listen", "POST", data=b"bad") as response:
            self.assertEqual(response.status, 400)
        with patch("server.speech.ready", True), patch("server.speech.speak", create=True, return_value=b"RIFF-test") as tts:
            with self.request("/speak", "POST", data="안녕하세요") as response:
                self.assertEqual(response.headers["Content-Type"], "audio/wav")
                self.assertEqual(response.read(), b"RIFF-test")
                tts.assert_called_once_with("안녕하세요")

    def test_tunnel_host_requires_private_bridge_key(self):
        with patch("server.BRIDGE_KEY") as key:
            key.is_file.return_value = True
            key.read_text.return_value = "test-bridge-key"
            request = urllib.request.Request(self.base + "/status", headers={"Host": "bridge.example"})
            with self.assertRaises(urllib.error.HTTPError) as rejected:
                urllib.request.urlopen(request)
            self.assertEqual(rejected.exception.code, 403)


if __name__ == "__main__":
    unittest.main()
