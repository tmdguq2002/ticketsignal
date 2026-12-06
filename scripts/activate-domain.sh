#!/usr/bin/env bash
# Run as the app user in an interactive mini-PC terminal; sudo prompts there, not in chat.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ "$(id -u)" = 0 ]; then
  echo 'Run as the app user, without sudo before this script.' >&2
  exit 1
fi
python3 - <<'PY'
from pathlib import Path
import hashlib
expected=Path('deploy/caddy/Caddyfile.before.sha256').read_text().strip()
if hashlib.sha256(Path('/etc/caddy/Caddyfile').read_bytes()).hexdigest()!=expected:
    raise SystemExit('Caddyfile changed since preparation. Stop and regenerate the candidate before applying.')
if not (Path.home() / '.config/ticketsignal/server.env').is_file():
    raise SystemExit('Missing app environment file')
PY
sudo -v
sudo caddy validate --config deploy/caddy/Caddyfile.ticket-signal.co.kr --adapter caddyfile
backup_path="/etc/caddy/Caddyfile.before-ticketsignal-$(date -u +%Y%m%dT%H%M%SZ)"
sudo cp -a /etc/caddy/Caddyfile "$backup_path"
sudo install -m 644 deploy/caddy/Caddyfile.ticket-signal.co.kr /etc/caddy/Caddyfile
if ! sudo systemctl reload caddy; then
  sudo cp -a "$backup_path" /etc/caddy/Caddyfile
  sudo systemctl reload caddy
  echo 'Caddy reload failed; previous configuration restored.' >&2
  exit 1
fi
python3 - <<'PY'
from pathlib import Path
import datetime,os,shutil
os.umask(0o077)
p=(Path.home() / '.config/ticketsignal/server.env')
stamp=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
shutil.copy2(p,p.with_name('server.env.before-domain-'+stamp))
settings={'SITE_ORIGIN':'https://ticket-signal.co.kr','TRUST_PROXY_LOOPBACK':'true'}
lines=[]
for line in p.read_text().splitlines():
    key=line.split('=',1)[0]
    if key in settings:
        lines.append(key+'='+settings.pop(key))
    else:
        lines.append(line)
lines.extend(key+'='+value for key,value in settings.items())
temp=p.with_name('.server.env.tmp')
temp.write_text('\n'.join(lines)+'\n')
temp.replace(p)
PY
systemctl --user restart ticketsignal.service
systemctl --user start ticketsignal-health.service
printf 'Domain configuration applied. Previous Caddyfile: %s\n' "$backup_path"
printf 'DNS and HTTPS issuance still need to be verified at https://ticket-signal.co.kr\n'
