"""Exercise the deployment Caddy template on loopback without touching live Caddy."""
from http.client import HTTPConnection
import json
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import time


def free_port():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        return sock.getsockname()[1]


with tempfile.TemporaryDirectory(prefix='ticketsignal-proxy-') as temp:
    root = Path(temp)
    app_port, proxy_port = free_port(), free_port()
    origin = 'http://127.0.0.1:' + str(proxy_port)
    config = Path('deploy/caddy/ticketsignal.Caddyfile').read_text().replace('ticketsignal.example.com', origin).replace('127.0.0.1:4174', '127.0.0.1:' + str(app_port))
    config = '{\n admin off\n persist_config off\n auto_https off\n}\n' + config
    (root / 'Caddyfile').write_text(config)
    env = {**os.environ, 'HOST': '127.0.0.1', 'PORT': str(app_port), 'SITE_ORIGIN': origin,
           'TICKETSIGNAL_DATA_DIR': str(root / 'data'), 'TRUST_PROXY_LOOPBACK': 'true',
           'GMAIL_MODE': 'disabled', 'SUBSCRIPTIONS_ENABLED': 'false',
           'XDG_DATA_HOME': str(root / 'caddy-data'), 'XDG_CONFIG_HOME': str(root / 'caddy-config')}

    def request(method, path, body=None, headers=None):
        client = HTTPConnection('127.0.0.1', proxy_port, timeout=5)
        try:
            client.request(method, path, body=body, headers=headers or {})
            response = client.getresponse()
            result = response.status, dict(response.getheaders()), response.read()
            return result
        finally:
            client.close()

    with (root / 'log').open('w') as log:
        app = subprocess.Popen(['node', 'dist/node/http.js'], env=env, stdout=log, stderr=log)
        proxy = subprocess.Popen(['caddy', 'run', '--config', str(root / 'Caddyfile'), '--adapter', 'caddyfile'], env=env, stdout=log, stderr=log)
        try:
            for _ in range(100):
                try:
                    if request('GET', '/')[0] == 200:
                        break
                except OSError:
                    pass
                time.sleep(.05)
            else:
                raise RuntimeError((root / 'log').read_text())
            assert request('GET', '/api/events')[0] == 200
            assert request('POST', '/mcp', '{}')[0] == 404
            assert request('GET', '/.env.local')[0] == 404
            assert request('POST', '/api/interests', '{}', {'Origin': 'https://attacker.example', 'Content-Type': 'application/json'})[0] == 403
            response = request('GET', '/')
            assert 'Content-Security-Policy' in response[1]
            # Vary spoofed IP and hosting identity on every request. Caddy must
            # overwrite these: all requests still share one write budget.
            for i in range(31):
                response = request('POST', '/api/subscriptions', json.dumps({'action': 'invalid'}), {
                    'Origin': origin, 'Content-Type': 'application/json',
                    'X-TicketSignal-Client-IP': '203.0.113.' + str(i + 1),
                    'X-Forwarded-For': '203.0.113.' + str(i + 1),
                    'Cf-Connecting-Ip': '203.0.113.' + str(i + 1),
                    'Oai-Authenticated-User-Email': 'spoof@example.com'})
            assert response[0] == 429, response
            assert int(response[1]['Retry-After']) > 0
            print('Caddy integration passed: routing, private paths, origin, security headers, spoofed-IP rate-limit bypass blocked.')
        finally:
            for process in (proxy, app):
                process.terminate()
            for process in (proxy, app):
                process.wait(timeout=15)
