import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, copyFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const migrations = ['0000_lucky_scrambler.sql', '0001_perpetual_pretty_boy.sql', '0002_rapid_felicia_hardy.sql'];

// Supports only CREATE TABLE/INDEX without string literals or embedded semicolons (statement terminators only); other statements throw.
export function repeatableSQL(sql) {
  return sql.replaceAll('--> statement-breakpoint', '').split(';').filter(s => s.trim()).map(statement => {
    if (!/^\s*CREATE (?:TABLE|(?:UNIQUE )?INDEX)\s+`/i.test(statement)) {
      throw new Error('Unsupported migration statement: expected CREATE TABLE/INDEX');
    }
    return statement.replace(/CREATE (TABLE|(?:UNIQUE )?INDEX)\s+/i, 'CREATE $1 IF NOT EXISTS ') + ';';
  }).join('\n');
}

export function runSetup({ root = fileURLToPath(new URL('../', import.meta.url)), run = spawnSync, log = console.log } = {}) {
  const execute = (label, command, args) => {
    log(`[setup] ${label}`);
    const result = run(command, args, { cwd: root, stdio: 'inherit', shell: false });
    if (result.error || result.status !== 0) {
      const error = new Error(`${label}: ${result.error?.message || (result.signal ? `signal ${result.signal}` : 'command failed')} (exit ${result.status ?? 1})`);
      error.exitCode = result.status > 0 ? result.status : 1;
      throw error;
    }
  };
  const vars = join(root, 'dist/server/.dev.vars');
  const existing = existsSync(vars) ? readFileSync(vars) : null;
  try {
    // npm supplies its JS entry point on all platforms, avoiding Windows .cmd shells.
    if (!process.env.npm_execpath) throw new Error('Run with npm run setup (npm_execpath missing)');
    execute('1/3 npm run build', process.execPath, [process.env.npm_execpath, 'run', 'build']);
  } finally {
    if (existing !== null) {
      mkdirSync(join(root, 'dist/server'), { recursive: true });
      writeFileSync(vars, existing, { mode: 0o600 });
    }
  }
  log('[setup] 2/3 local environment (preserve existing configuration)');
  if (!existsSync(vars)) copyFileSync(join(root, '.env.example'), vars);
  const state = join(root, '.wrangler/state');
  mkdirSync(state, { recursive: true });
  const temporary = mkdtempSync(join(state, 'setup-'));
  try {
    for (const name of migrations) {
      const file = join(temporary, name);
      writeFileSync(file, repeatableSQL(readFileSync(join(root, 'drizzle', name), 'utf8')));
      execute(`3/3 local D1 ${name}`, process.execPath, [
        '--import', './scripts/sites-env.mjs', './node_modules/wrangler/bin/wrangler.js',
        'd1', 'execute', 'DB', '--local', '--config', 'dist/server/wrangler.json',
        '--persist-to', '.wrangler/state', '--file', file,
      ]);
    }
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
  log('[setup] Complete. Run: npm start -- --port 4173');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { runSetup(); } catch (error) {
    console.error(`[setup] Failed: ${error.message} (exit ${error.exitCode || 1})`);
    process.exitCode = error.exitCode || 1;
  }
}
