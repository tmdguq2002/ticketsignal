#!/usr/bin/env python3
"""Online SQLite backup; restore only into a new directory. No credentials included."""
import argparse
import datetime
import hashlib
import json
import os
from pathlib import Path
import shutil
import sqlite3
import tempfile

os.umask(0o077)
FILES = ('ticketsignal.sqlite', 'objects/ticket-openings/v1/snapshot.json')


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def verify(directory):
    directory = Path(directory)
    manifest = json.loads((directory / 'manifest.json').read_text())
    if manifest.get('version') != 1 or set(manifest['sha256']) != set(FILES):
        raise ValueError('Invalid backup manifest')
    for name in FILES:
        if digest(directory / name) != manifest['sha256'][name]:
            raise ValueError('Backup checksum mismatch: ' + name)
    with sqlite3.connect((directory / FILES[0]).as_uri() + '?mode=ro', uri=True) as db:
        if db.execute('PRAGMA integrity_check').fetchone()[0] != 'ok':
            raise ValueError('SQLite integrity check failed')
    snapshot = json.loads((directory / FILES[1]).read_text())
    if not isinstance(snapshot.get('events'), list):
        raise ValueError('Invalid snapshot')
    return manifest


def backup(data, root, keep=14):
    data, root = Path(data).resolve(), Path(root).resolve()
    if keep < 1:
        raise ValueError('Retention must be positive')
    root.mkdir(parents=True, exist_ok=True, mode=0o700)
    stage = Path(tempfile.mkdtemp(prefix='.pending-', dir=root))
    try:
        with sqlite3.connect((data / FILES[0]).as_uri() + '?mode=ro', uri=True) as source:
            with sqlite3.connect(stage / FILES[0]) as destination:
                source.backup(destination)
                destination.execute('PRAGMA journal_mode=DELETE')
        (stage / FILES[1]).parent.mkdir(parents=True)
        shutil.copyfile(data / FILES[1], stage / FILES[1])
        manifest = {'version': 1, 'createdAt': datetime.datetime.now(datetime.timezone.utc).isoformat(),
                    'sha256': {name: digest(stage / name) for name in FILES}}
        (stage / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
        verify(stage)
        name = datetime.datetime.now(datetime.timezone.utc).strftime('backup-%Y%m%dT%H%M%S-%fZ')
        target = root / name
        stage.rename(target)
        # Only directories created by this tool, with valid manifests, qualify for retention.
        completed = []
        for candidate in sorted(root.glob('backup-*')):
            if not candidate.is_dir() or candidate.is_symlink():
                continue
            try:
                verify(candidate)
                completed.append(candidate)
            except (OSError, ValueError, KeyError, sqlite3.Error):
                continue
        for expired in completed[:-keep]:
            shutil.rmtree(expired)
        return str(target)
    finally:
        if stage.exists():
            shutil.rmtree(stage)


def restore(source, target):
    source, target = Path(source).resolve(), Path(target).absolute()
    verify(source)
    if target.exists() or target.is_symlink():
        raise ValueError('Restore target must not exist; live data is never overwritten')
    target.parent.mkdir(parents=True, exist_ok=True)
    stage = Path(tempfile.mkdtemp(prefix='.restore-', dir=target.parent))
    try:
        for name in FILES:
            (stage / name).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source / name, stage / name)
        stage.rename(target)
        return str(target)
    finally:
        if stage.exists():
            shutil.rmtree(stage)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='command', required=True)
    b = sub.add_parser('backup')
    b.add_argument('--data', required=True)
    b.add_argument('--destination', required=True)
    b.add_argument('--keep', type=int, default=14)
    v = sub.add_parser('verify')
    v.add_argument('source')
    r = sub.add_parser('restore')
    r.add_argument('source')
    r.add_argument('target')
    args = parser.parse_args()
    if args.command == 'backup':
        print(backup(args.data, args.destination, args.keep))
    elif args.command == 'verify':
        print(json.dumps(verify(Path(args.source).resolve()), indent=2))
    else:
        print(restore(args.source, args.target))
