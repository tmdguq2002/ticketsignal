import importlib.util
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('backup', Path(__file__).resolve().parents[1] / 'scripts/backup.py')
backup = importlib.util.module_from_spec(spec)
spec.loader.exec_module(backup)


class BackupTests(unittest.TestCase):
    def test_wal_restore_retention_and_corruption(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            data = root / 'data'
            (data / 'objects/ticket-openings/v1').mkdir(parents=True)
            (data / backup.FILES[1]).write_text(json.dumps({'events': [{'id': 'persisted'}]}))
            with sqlite3.connect(data / backup.FILES[0]) as db:
                db.execute('PRAGMA journal_mode=WAL')
                db.execute('CREATE TABLE sample (value TEXT)')
                db.execute("INSERT INTO sample VALUES ('committed WAL data')")
                db.commit()
                first = Path(backup.backup(data, root / 'backups', 1))
                saved = Path(backup.backup(data, root / 'backups', 1))
                self.assertFalse(first.exists())
                backup.restore(saved, root / 'restored')
                with sqlite3.connect(root / 'restored' / backup.FILES[0]) as restored:
                    self.assertEqual(restored.execute('SELECT value FROM sample').fetchone()[0], 'committed WAL data')
                with self.assertRaises(ValueError):
                    backup.restore(saved, data)
                (saved / backup.FILES[1]).write_text('{}')
                with self.assertRaises(ValueError):
                    backup.restore(saved, root / 'corrupt')
                self.assertFalse((root / 'corrupt').exists())


if __name__ == '__main__':
    unittest.main()
