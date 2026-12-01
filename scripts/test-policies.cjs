const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'greatview-policies-'));
const database = path.join(directory, 'pg');
function run(command, args, input) {
  const result = spawnSync(command, args, { input, encoding: 'utf8', env: { ...process.env, PGHOST: directory, PGPORT: '55439', PGDATABASE: 'postgres', PGUSER: 'runner' } });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0) throw new Error(`${command} failed: ${result.error?.message || result.status}`);
  return result;
}
let started = false;
try {
  run('initdb', ['-D', database, '-A', 'trust', '-U', 'runner', '--no-locale', '--encoding=UTF8']);
  run('pg_ctl', ['-D', database, '-l', path.join(directory, 'postgres.log'), '-o', `-k ${directory} -p 55439 -c listen_addresses=''`, '-w', 'start']);
  started = true;
  for (const file of ['tests/policy-fixture.sql', 'supabase/setup.sql', 'supabase/website-editor.sql', 'supabase/legal-pages.sql', 'supabase/commercial.sql']) run('psql', ['-v', 'ON_ERROR_STOP=1', '-f', file]);
  const seed = spawnSync(process.execPath, ['scripts/print-seed.mjs'], { encoding: 'utf8' });
  if (seed.status) throw new Error('Seed generation failed');
  run('psql', ['-v', 'ON_ERROR_STOP=1'], seed.stdout);
  run('psql', ['-v', 'ON_ERROR_STOP=1', '-f', 'tests/policies.sql']);
  const editorSeed = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import {readFileSync} from 'node:fs';
    import {initialContent} from './shared/content.mjs';
    import {defaultWebsite} from './shared/website-editor.mjs';
    const doc={...initialContent(JSON.parse(readFileSync('data.json','utf8'))),website:defaultWebsite()};
    console.log("create table public.test_editor_seed(doc jsonb); grant select on public.test_editor_seed to authenticated; insert into public.test_editor_seed values ($seed$"+JSON.stringify(doc)+"$seed$::jsonb);");
  `], { encoding: 'utf8' });
  if (editorSeed.status) throw new Error('Website editor seed generation failed');
  run('psql', ['-v', 'ON_ERROR_STOP=1'], editorSeed.stdout);
  run('psql', ['-v', 'ON_ERROR_STOP=1', '-f', 'tests/website-editor-policies.sql']);
  run('psql', ['-v', 'ON_ERROR_STOP=1', '-f', 'tests/legal-pages-policies.sql']);
  const commercialSeed = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { defaultCommercial } from './shared/commercial.mjs';
    console.log("create table public.test_commercial_seed(doc jsonb); grant select on public.test_commercial_seed to authenticated; insert into public.test_commercial_seed values ($seed$"+JSON.stringify(defaultCommercial())+"$seed$::jsonb);");
  `], { encoding: 'utf8' });
  if (commercialSeed.status) throw new Error('Commercial test seed generation failed');
  run('psql', ['-v', 'ON_ERROR_STOP=1'], commercialSeed.stdout);
  run('psql', ['-v', 'ON_ERROR_STOP=1', '-f', 'tests/commercial-policies.sql']);
  // Upgrades are safe to rerun without changing the already published website.
  run('psql', ['-v', 'ON_ERROR_STOP=1', '-f', 'supabase/legal-pages.sql']);
  run('psql', ['-v', 'ON_ERROR_STOP=1', '-f', 'supabase/commercial.sql']);
  console.log('Real PostgreSQL authorization and publishing checks passed. No external database was used.');
} finally {
  if (started) spawnSync('pg_ctl', ['-D', database, '-m', 'immediate', '-w', 'stop'], { stdio: 'inherit' });
  fs.rmSync(directory, { recursive: true, force: true });
}
