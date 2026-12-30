import threading
import unittest
from unittest.mock import Mock, patch

import share


class ShareRecoveryTests(unittest.TestCase):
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
