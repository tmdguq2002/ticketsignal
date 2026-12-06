#!/usr/bin/env python3
"""Store Resend credentials without displaying them or enabling public sending."""
import getpass
import os
from pathlib import Path
import re
import secrets

os.umask(0o077)
p = Path.home() / '.config/ticketsignal/server.env'
if not p.is_file():
    raise SystemExit('Missing server.env')
key = getpass.getpass('Resend API key (hidden): ').strip()
if not re.fullmatch(r're_[A-Za-z0-9_-]+', key):
    raise SystemExit('Invalid API key format; nothing saved')
recipient = input('Test recipient email: ').strip()
if not re.fullmatch(r'[A-Za-z0-9.!#$%&\x27*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', recipient):
    raise SystemExit('Invalid recipient; nothing saved')
lines = p.read_text().splitlines()
values = {'MAIL_PROVIDER': 'resend', 'RESEND_API_KEY': key,
          'MAIL_FROM': 'notify@ticket-signal.co.kr', 'MAIL_TEST_TO': recipient,
          'MAIL_MODE': 'test', 'SUBSCRIPTIONS_ENABLED': 'false'}
if not any(line.startswith('SUBSCRIPTION_SECRET=') and len(line.split('=', 1)[1]) >= 32 for line in lines):
    values['SUBSCRIPTION_SECRET'] = secrets.token_hex(32)
result = [line for line in lines if line.split('=', 1)[0] not in values]
result.extend(k + '=' + v for k, v in values.items())
tmp = p.with_name('.resend.env.tmp')
tmp.write_text('\n'.join(result) + '\n')
tmp.replace(p)
print('Saved securely. Public subscriptions remain disabled. No email was sent.')
