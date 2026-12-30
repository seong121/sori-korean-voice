import threading
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch

import share


class ShareRecoveryTests(unittest.TestCase):
    def test_negative_dns_cache_probe_keeps_tls_validation_and_token_off_argv(self):
        answer = Mock()
        answer.json.return_value = {"Answer": [{"type": 1, "data": "192.0.2.10"}]}
        with patch("share.requests.get", side_effect=[share.requests.ConnectionError("cached DNS"), answer]), \
                patch("share.subprocess.run", return_value=Mock(returncode=0, stdout='{"local": true}')) as run:
            self.assertTrue(share.reachable("https://test.trycloudflare.com", "test-key"))
            command = run.call_args.args[0]
            self.assertEqual(command, ["/usr/bin/curl", "--config", "-"])
            self.assertNotIn("test-key", command)
            self.assertNotIn("insecure", run.call_args.kwargs["input"])
            self.assertIn("resolve", run.call_args.kwargs["input"])

    def test_existing_key_is_not_registered_again(self):
        with tempfile.TemporaryDirectory() as directory:
            work = Path(directory)
            (work / "bridge-key-registered").touch()
            with patch("share.WORK", work), patch("share.subprocess.run", return_value=Mock(returncode=0)) as run:
                share.publish("https://test.example", "test-key")
                commands = [call.args[0] for call in run.call_args_list]
                self.assertFalse(any("SORI_BRIDGE_TOKEN" in command for command in commands))
                self.assertEqual((work / "share-url").read_text(), "https://test.example")

    def test_publish_failure_keeps_a_healthy_tunnel(self):
        tunnel, stopped = Mock(), Mock()
        tunnel.poll.return_value = None
        stopped.is_set.return_value = False
        with patch("share.wait_for_tunnel"), patch("share.publish", side_effect=[RuntimeError("API timeout"), None]) as publish, \
                patch("share.reachable", return_value=True), patch("share.watch_tunnel") as watch:
            share.connect_and_watch("https://test.example", "test-key", tunnel, stopped)
            self.assertEqual(publish.call_count, 2)
            watch.assert_called_once()
            tunnel.terminate.assert_not_called()

    def test_failed_probe_never_publishes_an_unreachable_address(self):
        tunnel = Mock()
        tunnel.poll.return_value = None
        with patch("share.reachable", return_value=False), patch("share.time.monotonic", side_effect=[0, 1, 1300]), \
                patch("share.time.sleep"), patch("share.publish") as publish:
            share.connect_and_watch("https://unreachable.example", "test-key", tunnel, threading.Event())
            publish.assert_not_called()
            tunnel.terminate.assert_called_once()

    def test_two_consecutive_failures_restart_the_tunnel(self):
        tunnel, stopped = Mock(), Mock()
        stopped.wait.side_effect = [False, False]
        with patch("share.reachable", return_value=False):
            share.watch_tunnel("https://unreachable.example", "test-key", tunnel, stopped)
        tunnel.terminate.assert_called_once()

    def test_healthy_check_resets_failure_count(self):
        tunnel, stopped = Mock(), Mock()
        stopped.wait.side_effect = [False, False, False, True]
        with patch("share.reachable", side_effect=[False, True, False]):
            share.watch_tunnel("https://healthy.example", "test-key", tunnel, stopped)
        tunnel.terminate.assert_not_called()


if __name__ == "__main__":
    unittest.main()
