import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { link, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import test from 'node:test';
import { buildSite } from '../src/build.mjs';
import { publishContent } from '../src/publish-content.mjs';

const exec = promisify(execFile);
const article = 'articles/日本語/sample.md';
const image = 'assets/sample.png';
const markdown = '# Synthetic article\n\n<!-- Source-only comment -->\n\nDummy body.\n';
const asset = Buffer.from([23, 42, 0, 255]);

async function put(root, file, bytes) {
  const target = path.join(root, file);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, bytes);
}

async function fixture(t, { empty = false } = {}) {
  const tmp = await realpath(await mkdtemp(path.join(tmpdir(), 'ryu-publish-test-')));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  const state = path.join(tmp, 'xdg-state/chisen');
  const exports = path.join(state, 'f'.repeat(24), 'exports');
  const release = path.join(exports, randomUUID());
  const projectRoot = path.join(tmp, 'public-repo');
  const snapshot = path.join(release, 'snapshot');
  const publish = path.join(snapshot, 'publish');
  const input = path.join(release, 'dist');
  const destination = path.join(projectRoot, 'content/snapshot/publish');
  await mkdir(projectRoot);
  await mkdir(publish, { recursive: true });
  if (!empty) {
    await put(publish, article, markdown);
    await put(publish, image, asset);
  }
  const files = empty ? {} : Object.fromEntries([[article, markdown], [image, asset]].map(([id, bytes]) => [`publish/${id}`, createHash('sha256').update(bytes).digest('hex')]));
  await put(release, 'release.json', JSON.stringify({ version: 1, files }));
  await buildSite({ snapshot, output: input });
  const logs = [];
  const run = overrides => publishContent({ snapshot, input, projectRoot, report: line => logs.push(line), ...overrides });
  return { tmp, state, exports, release, snapshot, publish, input, projectRoot, destination, run, logs };
}

test('dry-run is read-only; apply exactly mirrors public source bytes and removals', async t => {
  const { destination, projectRoot, run, logs } = await fixture(t);
  await put(destination, article, '# Old dummy text');
  await put(destination, 'notes/retired.md', '# Retired');
  await put(projectRoot, 'content/snapshot/unrelated.txt', 'outside mirror');
  const expected = [
    { type: 'CHANGE', id: article }, { type: 'ADD', id: 'assets' }, { type: 'ADD', id: image },
    { type: 'DELETE', id: 'notes' }, { type: 'DELETE', id: 'notes/retired.md' },
  ];
  assert.deepEqual(await run(), expected);
  assert.match(logs.join('\n'), /Dry-run:.*\nCHANGE.*\nADD.*\n.*\nDELETE/);
  const get = name => readFile(path.join(destination, name));
  assert.equal((await get(article)).toString(), '# Old dummy text');
  await assert.rejects(get(image), { code: 'ENOENT' });
  await get('notes/retired.md');

  assert.deepEqual(await run({ apply: true }), expected);
  assert.equal((await get(article)).toString(), markdown);
  assert.deepEqual(await get(image), asset);
  assert.deepEqual((await readdir(destination)).sort(), ['articles', 'assets']);
  assert.deepEqual((await readdir(path.dirname(destination))).sort(), ['publish', 'unrelated.txt']);
  assert.equal(await readFile(path.join(projectRoot, 'content/snapshot/unrelated.txt'), 'utf8'), 'outside mirror');
  assert.deepEqual(await run({ apply: true }), []);
});

test('first dry-run writes no project directories; an approved empty release removes old contents', async t => {
  const { destination, projectRoot, run } = await fixture(t, { empty: true });
  assert.deepEqual(await run(), []);
  assert.deepEqual(await readdir(projectRoot), []);
  await put(destination, 'notes/old.md', '# Old dummy note');
  assert.deepEqual(await run({ apply: true }), [
    { type: 'DELETE', id: 'notes' }, { type: 'DELETE', id: 'notes/old.md' },
  ]);
  assert.deepEqual(await readdir(destination), []);
});

test('rejects mismatched export directories and a Vault even with the right artifact layout', async t => {
  const { destination, exports, input, projectRoot, run, state, tmp } = await fixture(t);
  const other = path.join(exports, randomUUID(), 'dist');
  await mkdir(other, { recursive: true });
  await assert.rejects(run({ input: other, apply: true }), /same chisen export/);
  await assert.rejects(run({ snapshot: tmp, input, apply: true }), /same chisen export/);
  await mkdir(path.join(path.dirname(state), '.obsidian'));
  await assert.rejects(run({ apply: true }), /outside the Obsidian Vault/);
  await assert.rejects(lstat(destination), { code: 'ENOENT' });
  assert.deepEqual(await readdir(projectRoot), []);
});

test('refuses altered, missing and extra dist entries, leaving the destination intact', async t => {
  const { destination, input, run, snapshot } = await fixture(t);
  await put(destination, 'notes/old.md', '# Do not change');
  const headers = path.join(input, '_headers');
  const original = await readFile(headers);
  await writeFile(headers, Buffer.from(original).fill('z', 0, 1));
  await assert.rejects(run({ apply: true }), /dist does not match.*CHANGE "_headers"/);
  await rm(headers);
  await assert.rejects(run({ apply: true }), /dist does not match.*DELETE "_headers"/);
  await writeFile(headers, original);
  await mkdir(path.join(input, 'unexpected-empty'));
  await assert.rejects(run({ apply: true }), /dist does not match.*ADD "unexpected-empty"/);
  await rm(path.join(input, 'unexpected-empty'), { recursive: true });
  await put(snapshot, `publish/${article}`, markdown.replace('Source-only comment', 'Changed invisible comment'));
  await assert.rejects(run({ apply: true }), /Snapshot bytes differ from the chisen export manifest/);
  assert.equal(await readFile(path.join(destination, 'notes/old.md'), 'utf8'), '# Do not change');
});

test('refuses unapproved snapshot entries, symlinks and hard links', async t => {
  const { publish, run, snapshot, tmp } = await fixture(t);
  await put(snapshot, 'drafts/no.md', '# Never publish');
  await assert.rejects(run({ apply: true }), /Unexpected path.*drafts/);
  await rm(path.join(snapshot, 'drafts'), { recursive: true });
  await put(publish, 'notes/.hidden.md', '# Never publish');
  await assert.rejects(run({ apply: true }), /Hidden or unsafe path/);
  await rm(path.join(publish, 'notes'), { recursive: true });
  const unexpected = path.join(publish, 'assets', 'script.js');
  await writeFile(unexpected, '/* Never publish */');
  await assert.rejects(run({ apply: true }), /Unexpected path.*script\.js/);
  await rm(unexpected);
  const outside = path.join(tmp, 'out.png');
  const linked = path.join(publish, 'assets', 'linked.png');
  await writeFile(outside, asset);
  await symlink(outside, linked);
  await assert.rejects(run({ apply: true }), /Symlink or special file/);
  await rm(linked);
  await link(outside, linked);
  await assert.rejects(run({ apply: true }), /Linked, non-regular or replaced file/);
});

test('refuses symlinked dist, artifact ancestors, and destination trees', async t => {
  const { destination, input, release, run, projectRoot, tmp } = await fixture(t);
  const outside = path.join(tmp, 'outside');
  await put(outside, 'sentinel.md', '# Unchanged');
  await symlink(path.join(outside, 'sentinel.md'), path.join(input, 'unexpected.html'));
  await assert.rejects(run({ apply: true }), /Symlink or special file/);
  await rm(path.join(input, 'unexpected.html'));
  const alias = path.join(path.dirname(release), randomUUID());
  await symlink(release, alias);
  await assert.rejects(run({ snapshot: path.join(alias, 'snapshot'), input: path.join(alias, 'dist'), apply: true }), /no symlinks/);

  await symlink(outside, path.join(projectRoot, 'content'));
  await assert.rejects(run({ apply: true }), /no symlinks/);
  await rm(path.join(projectRoot, 'content'));
  await put(destination, 'notes/keep.md', '# Keep');
  await symlink(outside, path.join(destination, 'assets'));
  await assert.rejects(run({ apply: true }), /Symlink or special file/);
  assert.equal(await readFile(path.join(outside, 'sentinel.md'), 'utf8'), '# Unchanged');
  assert.equal(await readFile(path.join(destination, 'notes/keep.md'), 'utf8'), '# Keep');
});

test('CLI requires both inputs, rejects contradictory modes and documents dry-run', async () => {
  const command = (...args) => exec(process.execPath, [fileURLToPath(new URL('../src/publish-content.mjs', import.meta.url)), ...args]);
  assert.match((await command('--help')).stdout, /default dry-run/);
  await assert.rejects(command('--apply'), /--snapshot and --input are both required/);
  await assert.rejects(command('--apply', '--dry-run'), /cannot be combined/);
});
