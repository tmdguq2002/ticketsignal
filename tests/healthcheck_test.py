import json
import os
from pathlib import Path
import subprocess
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer


class HealthTests(unittest.TestCase):
    def test_healthy_stale_and_unreachable(self):
        snapshot = {'stale': False, 'sources': {'nol': {'status': 'ok'}}, 'firstSeenAvailable': True, 'events': [], 'updatedAt': '2026-10-28'}

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(200)
                self.end_headers()
                self.wfile.write(json.dumps(snapshot).encode())

            def log_message(self, *_):
                pass

        with tempfile.TemporaryDirectory() as temp:
            server = HTTPServer(('127.0.0.1', 0), Handler)
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            env = {**os.environ, 'PORT': str(server.server_port), 'TICKETSIGNAL_DATA_DIR': temp}

            def run():
                result = subprocess.run(['python3', 'scripts/healthcheck.py'], env=env, capture_output=True, text=True)
                return result.returncode, json.loads((Path(temp) / 'health.json').read_text())

            try:
                code, status = run()
                self.assertEqual(code, 0)
                self.assertTrue(status['ok'])
                snapshot['stale'] = True
                self.assertEqual(run()[0], 1)
                snapshot['stale'] = False
                snapshot['sources']['nol']['status'] = 'error'
                self.assertEqual(run()[1]['failedSources'], ['nol'])
            finally:
                server.shutdown()
                server.server_close()
                thread.join()
            code, status = run()
            self.assertEqual(code, 1)
            self.assertFalse(status['ok'])
            self.assertIn('error', status)


if __name__ == '__main__':
    unittest.main()
