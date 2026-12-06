import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { migrations, repeatableSQL, runSetup } from '../scripts/setup.mjs';

test('setup migrations repeat safely and preserve existing rows', () => {
  const db = new DatabaseSync(':memory:');
  try {
    const sql = migrations.map(name => repeatableSQL(readFileSync(new URL(`../drizzle/${name}`, import.meta.url), 'utf8'))).join('\n');
    db.exec(sql);
    db.exec("INSERT INTO ticket_interests VALUES ('visitor', 'event')");
    db.exec(sql);
    assert.equal(db.prepare('SELECT count(*) AS n FROM ticket_interests').get().n, 1);
    assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table'").get().n, 7);
    assert.throws(() => repeatableSQL('DROP TABLE ticket_interests;'), /Unsupported/);
  } finally { db.close(); }
});

for (const failure of [false, 'build', 'migration']) test(`setup orchestration and cleanup: ${failure || 'success twice'}`, () => {
  const root = mkdtempSync(join(tmpdir(), 'ticketsignal-setup-test-'));
  const previous = process.env.npm_execpath;
  process.env.npm_execpath = 'npm-cli.js';
  try {
    mkdirSync(join(root, 'drizzle'));
    for (const name of migrations) writeFileSync(join(root, 'drizzle', name), 'CREATE TABLE `sample` (`id` text);');
    writeFileSync(join(root, '.env.example'), 'MAIL_MODE=disabled');
    const vars = join(root, 'dist/server/.dev.vars');
    let calls = [];
    const run = (command, args, options) => {
      calls.push(args);
      assert.equal(options.shell, false);
      assert.equal(options.cwd, root);
      if (args.includes('build')) {
        rmSync(join(root, 'dist'), { recursive: true, force: true });
        mkdirSync(join(root, 'dist/server'), { recursive: true });
      } else {
        assert.ok(args.includes('--local'));
        assert.ok(args.includes('.wrangler/state'));
        assert.match(readFileSync(args.at(-1), 'utf8'), /IF NOT EXISTS/);
      }
      return { status: (failure === 'build' && args.includes('build')) || (failure === 'migration' && args.includes('d1')) ? 7 : 0 };
    };
    if (failure) {
      mkdirSync(join(root, 'dist/server'), { recursive: true });
      writeFileSync(vars, 'preserved configuration');
      assert.throws(() => runSetup({ root, run, log() {} }), error => error.exitCode === 7);
      assert.equal(readFileSync(vars, 'utf8'), 'preserved configuration');
      assert.equal(calls.length, failure === 'build' ? 1 : 2);
    } else {
      runSetup({ root, run, log() {} });
      assert.equal(readFileSync(vars, 'utf8'), 'MAIL_MODE=disabled');
      writeFileSync(vars, 'preserved configuration');
      runSetup({ root, run, log() {} });
      assert.equal(readFileSync(vars, 'utf8'), 'preserved configuration');
      assert.equal(calls.length, 8);
      assert.equal(migrations.length, 3);
    }
    if (existsSync(join(root, '.wrangler/state'))) assert.deepEqual(readdirSync(join(root, '.wrangler/state')), []);
  } finally {
    if (previous === undefined) delete process.env.npm_execpath; else process.env.npm_execpath = previous;
    rmSync(root, { recursive: true, force: true });
  }
});
