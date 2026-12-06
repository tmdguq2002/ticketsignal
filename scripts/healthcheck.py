#!/usr/bin/env python3
"""Write local health status and fail the systemd job on an unhealthy result."""
import datetime
import json
import os
from pathlib import Path
import urllib.request

os.umask(0o077)
result = {'checkedAt': datetime.datetime.now(datetime.timezone.utc).isoformat(), 'ok': False}
try:
    with urllib.request.urlopen('http://127.0.0.1:' + os.environ.get('PORT', '4174') + '/api/events', timeout=10) as response:
        snapshot = json.load(response)
    failed = [name for name, value in snapshot['sources'].items() if value.get('status') != 'ok']
    result.update(ok=not snapshot['stale'] and snapshot.get('firstSeenAvailable') is True and not failed,
                  stale=snapshot['stale'], failedSources=failed, events=len(snapshot['events']), updatedAt=snapshot['updatedAt'])
except Exception as error:
    result['error'] = type(error).__name__
root = Path(os.environ['TICKETSIGNAL_DATA_DIR'])
temp = root / '.health.json.tmp'
temp.write_text(json.dumps(result, indent=2) + '\n')
temp.replace(root / 'health.json')
print(json.dumps(result))
raise SystemExit(0 if result['ok'] else 1)
