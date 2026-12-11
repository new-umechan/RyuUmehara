import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { access, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../src/deploy.mjs', import.meta.url));
const worker = 'portfolio-test';
const account = '0123456789abcdef0123456789abcdef';

async function fixture(t) {
  const temp = await mkdtemp(path.join(tmpdir(), 'ryu-deploy-test-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const cwd = path.join(temp, 'workspace');
  const output = path.join(cwd, 'static output');
  const bin = path.join(temp, 'bin');
  await mkdir(path.join(output, 'about'), { recursive: true });
  await mkdir(bin);
  await writeFile(path.join(output, 'index.html'), '<!doctype html><title>Public</title>');
  await writeFile(path.join(output, 'about/index.html'), '<!doctype html><title>About</title>');
  await writeFile(path.join(output, '_headers'), '/*\n  X-Content-Type-Options: nosniff\n');
  const args = ['--name', worker, '--input', output];
  const invoke = (options = args, env = {}) => spawnSync(process.execPath, [cli, ...options], {
    encoding: 'utf8', cwd, env: { PATH: bin, TMPDIR: temp, ...env },
  });
  return { temp, cwd, output, bin, args, invoke };
}

test('default and explicit dry-run work offline without Wrangler, a token or an account', async t => {
  const { invoke, args, output } = await fixture(t);
  for (const options of [args, [...args, '--dry-run']]) {
    const result = invoke(options);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Dry-run: portfolio-test.*3 files/);
    assert.ok(result.stdout.includes(await realpath(output)));
    assert.match(result.stdout, /Wrangler was not run/);
  }
});

test('explicit deployment options, account and credentials are checked locally', async t => {
  const { invoke, args } = await fixture(t);
  const cases = [
    [[], /--name/],
    [args.slice(0, 2), /--input/],
    [['--name', '--no-bundle', ...args.slice(2)], /--name/],
    [[...args, '--name', 'other'], /repeat/],
    [[...args, '--dry-run', '--apply'], /cannot be combined/],
    [[...args, '--apply'], /--account-id/],
    [[...args, '--apply', '--account-id', 'invalid'], /--account-id/],
    [[...args, '--apply', '--account-id', account], /CLOUDFLARE_API_TOKEN/],
  ];
  for (const [options, error] of cases) {
    const result = invoke(options);
    assert.equal(result.status, 1, result.stdout);
    assert.match(result.stderr, error);
  }
});

test('rejects symlinks, raw files, hidden files and input inside an Obsidian Vault', async t => {
  const { temp, cwd, output, args, invoke } = await fixture(t);
  const privateFile = path.join(temp, 'private.html');
  await writeFile(privateFile, 'not public');
  const alias = path.join(cwd, 'alias');
  await symlink(output, alias);
  assert.match(invoke([...args.slice(0, 3), alias]).stderr, /not a file or symlink/);
  for (const [name, setup, pattern] of [
    ['linked.html', file => symlink(privateFile, file), /symlinks are not allowed/],
    ['draft.md', file => writeFile(file, '# Private'), /Unsupported file/],
    ['.env', file => writeFile(file, 'TOKEN=private'), /Hidden, source or unsafe/],
    ['linked-tree', file => symlink(temp, file), /symlinks are not allowed/],
    ['_preview', file => mkdir(file), /Hidden, source or unsafe/],
    ['_worker.js', file => writeFile(file, 'private worker source'), /Hidden, source or unsafe/],
  ]) {
    const file = path.join(output, name);
    await setup(file);
    const result = invoke();
    assert.equal(result.status, 1, result.stdout);
    assert.match(result.stderr, pattern);
    await rm(file, { recursive: true });
  }
  await mkdir(path.join(cwd, '.obsidian'));
  assert.match(invoke().stderr, /outside the Obsidian Vault/);
});

test('rejects project inputs, snapshots and incomplete artifacts', async t => {
  const { cwd, args, output, invoke } = await fixture(t);
  const project = fileURLToPath(new URL('../', import.meta.url));
  const snapshot = path.join(cwd, 'snapshot');
  await mkdir(snapshot);
  for (const input of [project, path.join(project, 'preview'), snapshot]) {
    assert.match(invoke([...args.slice(0, 3), input]).stderr, /generated static output/);
  }
  await rm(path.join(output, 'index.html'));
  assert.match(invoke().stderr, /root index\.html/);
});

test('apply hands only the staged static site to Wrangler and cleans up on success or failure', async t => {
  const { temp, cwd, output, bin, args, invoke } = await fixture(t);
  await writeFile(path.join(cwd, 'wrangler.json'), '{"main":"worker.js","name":"unintended"}');
  await writeFile(path.join(cwd, '.env'), 'SHOULD_NOT_BE_READ=true');
  await symlink(process.execPath, path.join(bin, 'node'));
  const record = path.join(temp, 'invocation.json');
  await writeFile(path.join(bin, 'wrangler'), `#!/usr/bin/env node
const { readFileSync, readdirSync, writeFileSync } = require('node:fs');
const args = process.argv.slice(2);
const config = JSON.parse(readFileSync(args[2], 'utf8'));
writeFileSync(process.env.WRANGLER_RECORD, JSON.stringify({
  args, config, cwd: process.cwd(), assets: readdirSync('assets').sort(),
  headers: readFileSync('assets/_headers', 'utf8'),
  ci: process.env.CI, metrics: process.env.WRANGLER_SEND_METRICS,
}));
process.exit(Number(process.env.WRANGLER_TEST_EXIT || 0));
`, { mode: 0o700 });

  const options = [...args, '--apply', '--account-id', account];
  const env = { CLOUDFLARE_API_TOKEN: 'local-fake-token', WRANGLER_RECORD: record };
  for (const failed of [false, true]) {
    const result = invoke(options, { ...env, WRANGLER_TEST_EXIT: failed ? '12' : '0' });
    assert.equal(result.status, failed ? 1 : 0, result.stderr);
    if (failed) assert.match(result.stderr, /Wrangler deploy failed \(exit 12\)/);
    const call = JSON.parse(await readFile(record, 'utf8'));
    assert.notEqual(call.cwd, cwd);
    const [command, flag, configPath, ...flags] = call.args;
    assert.equal(command, 'deploy');
    assert.equal(flag, '--config');
    assert.equal(path.basename(configPath), 'wrangler.json');
    assert.equal(path.basename(path.dirname(configPath)), path.basename(call.cwd));
    assert.equal(await realpath(path.dirname(call.cwd)), await realpath(temp));
    assert.deepEqual(flags, ['--no-bundle', '--no-autoconfig', '--strict']);
    assert.equal(call.config.name, worker);
    assert.equal(call.config.account_id, account);
    assert.equal(call.config.main, undefined);
    assert.equal(call.config.workers_dev, true);
    assert.equal(call.config.preview_urls, false);
    assert.deepEqual(call.config.assets, { directory: './assets', html_handling: 'auto-trailing-slash', not_found_handling: 'none' });
    assert.deepEqual(call.assets, ['_headers', 'about', 'index.html']);
    assert.equal(call.headers, await readFile(path.join(output, '_headers'), 'utf8'));
    assert.equal(call.ci, 'true');
    assert.equal(call.metrics, 'false');
    await assert.rejects(access(call.cwd), { code: 'ENOENT' });
  }
});
