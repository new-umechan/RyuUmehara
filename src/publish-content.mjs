import { constants } from 'node:fs';
import { createHash } from 'node:crypto';
import { lstat, mkdir, mkdtemp, open, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { buildSite } from './build.mjs';
import { imageType, isPublicDocument } from './public-paths.mjs';

const project = fileURLToPath(new URL('../', import.meta.url));
const releasePath = /(?:^|\/)[a-f0-9]{24}\/exports\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const groups = new Set(['articles', 'notes', 'assets']);
const usage = `Usage: pnpm run publish:content --snapshot <export/snapshot> --input <export/dist> [--dry-run | --apply]

Both directories must belong to the same chisen export. The default dry-run
rebuilds the snapshot and compares the reviewed dist file-for-file and byte-for-byte.
Review the chisen source diff as well: Markdown can contain material not shown in HTML.
Only --apply replaces content/snapshot/publish. No Git or uploads are performed.`;

const stat = file => lstat(file).catch(error => {
  if (error.code !== 'ENOENT') throw error;
});

function contains(parent, child) {
  const relative = path.relative(parent, child);
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

async function requireDirectory(directory) {
  if (!(await stat(directory))?.isDirectory() || await realpath(directory) !== directory) {
    throw new Error(`Expected a real directory (no symlinks): ${JSON.stringify(directory)}`);
  }
}

async function rejectVault(directory) {
  const home = await realpath(homedir());
  for (let dir = directory; ; dir = path.dirname(dir)) {
    // A home-level marker is not treated as a Vault for the fixed destination
    // and the explicitly validated chisen export layout.
    if (dir !== home && await stat(path.join(dir, '.obsidian'))) {
      throw new Error(`Publishing must stay outside the Obsidian Vault: ${JSON.stringify(dir)}`);
    }
    if (dir === path.dirname(dir)) return;
  }
}

async function exportPair(snapshot, input, root) {
  if (!snapshot?.trim() || !input?.trim()) throw new Error('--snapshot and --input are both required.');
  snapshot = path.resolve(snapshot);
  input = path.resolve(input);
  const release = path.dirname(snapshot);
  if (path.basename(snapshot) !== 'snapshot' || path.basename(input) !== 'dist'
      || path.dirname(input) !== release || !releasePath.test(release.split(path.sep).join('/'))) {
    throw new Error('--snapshot and --input must name snapshot and dist siblings from the same chisen export.');
  }
  if (contains(root, release) || contains(release, root)) throw new Error('The chisen export must be separate from the public project.');
  await requireDirectory(snapshot);
  await requireDirectory(input);
  await rejectVault(snapshot);
  await rejectVault(input);
  return { snapshot, input, release };
}

// Map relative paths to exact bytes (null denotes a directory). Never follow
// symlinks, read special files, or traverse hidden directories, even if ignored by buildSite.
async function readTree(root, validate = () => {}) {
  const tree = new Map();
  async function walk(relative) {
    const directory = path.join(root, relative);
    await requireDirectory(directory);
    for (const name of (await readdir(directory)).sort()) {
      const id = relative ? `${relative}/${name}` : name;
      const file = path.join(root, id);
      if (name.startsWith('.') || /[\\\x00-\x1f\x7f]/.test(name)) {
        throw new Error(`Hidden or unsafe path: ${JSON.stringify(id)}`);
      }
      const info = await lstat(file);
      if (!info.isDirectory() && !info.isFile()) throw new Error(`Symlink or special file: ${JSON.stringify(id)}`);
      validate(id, info.isDirectory());
      if (info.isDirectory()) {
        tree.set(id, null);
        await walk(id);
      } else {
        const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
        try {
          const opened = await handle.stat();
          if (!opened.isFile() || opened.nlink !== 1 || opened.dev !== info.dev || opened.ino !== info.ino) {
            throw new Error(`Linked, non-regular or replaced file: ${JSON.stringify(id)}`);
          }
          tree.set(id, await handle.readFile());
        } finally { await handle.close(); }
      }
    }
  }
  await walk('');
  return tree;
}

function validateSnapshot(id, directory) {
  const [head, group, ...rest] = id.split('/');
  if (head === 'publish') {
    if (directory && (group === undefined || groups.has(group))) return;
    if (rest.length && (isPublicDocument(id) || (group === 'assets' && imageType(id)))) return;
  }
  throw new Error(`Unexpected path in chisen snapshot: ${JSON.stringify(id)}`);
}

async function verifyRelease(release, tree) {
  let declared;
  try {
    const file = await open(path.join(release, 'release.json'), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const info = await file.stat();
      if (!info.isFile() || info.nlink !== 1 || info.size > 8 * 1024 * 1024) throw new Error('invalid manifest file');
      declared = JSON.parse(await file.readFile('utf8'));
    } finally { await file.close(); }
  } catch (error) { throw new Error('A valid chisen release.json is required; export again.', { cause: error }); }
  const actual = [...tree].filter(([, bytes]) => bytes !== null);
  const recorded = declared?.files;
  if (declared?.version !== 1 || !recorded || typeof recorded !== 'object' || Array.isArray(recorded)
      || Object.keys(recorded).length !== actual.length
      || actual.some(([id, bytes]) => !Object.hasOwn(recorded, id) || recorded[id] !== createHash('sha256').update(bytes).digest('hex'))) {
    throw new Error('Snapshot bytes differ from the chisen export manifest; export again.');
  }
}

async function writeTree(root, tree) {
  await mkdir(root);
  for (const [id, bytes] of tree) {
    const target = path.join(root, id);
    if (bytes === null) await mkdir(target);
    else await writeFile(target, bytes, { flag: 'wx' });
  }
}

function changesBetween(before, after) {
  const changes = [];
  for (const id of [...new Set([...before.keys(), ...after.keys()])].sort()) {
    const left = before.get(id), right = after.get(id);
    if (left === right || (left && right && left.equals(right))) continue;
    changes.push({ id, type: left === undefined ? 'ADD' : right === undefined ? 'DELETE' : 'CHANGE' });
  }
  return changes;
}

async function readDestination(root, createParents = false) {
  let directory = root;
  await rejectVault(root);
  for (const part of ['content', 'snapshot', 'publish']) {
    directory = path.join(directory, part);
    if (!await stat(directory)) {
      if (!createParents || part === 'publish') return null;
      await mkdir(directory);
    }
    await requireDirectory(directory);
    if (await stat(path.join(directory, '.obsidian'))) throw new Error(`Obsidian Vault marker in ${JSON.stringify(directory)}`);
  }
  return readTree(directory);
}

async function install(root, next, current) {
  const latest = await readDestination(root, true);
  if (Boolean(latest) !== Boolean(current) || changesBetween(current ?? new Map(), latest ?? new Map()).length) {
    throw new Error('Destination changed since preview; rerun the command.');
  }
  const parent = path.join(root, 'content/snapshot');
  const publish = path.join(parent, 'publish');
  const stage = await mkdtemp(path.join(parent, '.publish-'));
  const prepared = path.join(stage, 'next');
  const backup = path.join(stage, 'previous');
  let keepBackup = false;
  try {
    await writeTree(prepared, next);
    if (current) await rename(publish, backup);
    try {
      await rename(prepared, publish);
    } catch (error) {
      if (current) {
        try { await rename(backup, publish); }
        catch (restoreError) {
          keepBackup = true;
          throw new Error(`Could not restore the old publish tree; recover it from ${JSON.stringify(backup)}: ${restoreError.message}`, { cause: error });
        }
      }
      throw error;
    }
  } finally {
    if (!keepBackup) await rm(stage, { recursive: true, force: true });
  }
}

export async function publishContent({ snapshot, input, apply = false, report = console.log, projectRoot = project }) {
  const root = await realpath(projectRoot);
  const pair = await exportPair(snapshot, input, root);
  const captured = await readTree(pair.snapshot, validateSnapshot);
  if (!captured.has('publish')) throw new Error('chisen snapshot is missing its publish directory.');
  await verifyRelease(pair.release, captured);
  const next = new Map([...captured].filter(([id]) => id !== 'publish').map(([id, bytes]) => [id.slice('publish/'.length), bytes]));

  // Rebuild from the very bytes we would install, not from live export paths.
  const temp = await realpath(await mkdtemp(path.join(tmpdir(), 'ryu-publish-')));
  try {
    const copy = path.join(temp, 'snapshot');
    const output = path.join(temp, 'dist');
    await writeTree(copy, captured);
    await buildSite({ snapshot: copy, output });
    const mismatches = changesBetween(await readTree(output), await readTree(pair.input));
    if (mismatches.length) throw new Error(`Reviewed dist does not match the rebuilt snapshot: ${mismatches[0].type} ${JSON.stringify(mismatches[0].id)} (${mismatches.length} differences). Re-export and review using the current site build.`);
  } finally { await rm(temp, { recursive: true, force: true }); }

  const current = await readDestination(root);
  const changes = changesBetween(current ?? new Map(), next);
  report(`${apply ? 'Apply' : 'Dry-run'}: validated snapshot and reviewed dist → content/snapshot/publish`);
  for (const { type, id } of changes) report(`${type} ${JSON.stringify(id)}`);
  if (apply && (changes.length || !current)) {
    await install(root, next, current);
    report('Published locally. No Git or uploads were performed.');
  } else if (apply) report('Already in sync.');
  else report('No project files were written. Rerun with --apply to publish.');
  return changes;
}

async function main() {
  const { values, tokens } = parseArgs({ tokens: true, options: {
    snapshot: { type: 'string' }, input: { type: 'string' }, apply: { type: 'boolean' },
    'dry-run': { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
  } });
  if (new Set(tokens.map(token => token.name)).size !== tokens.length) throw new Error('Do not repeat options.');
  if (values.help) return console.log(usage);
  if (values.apply && values['dry-run']) throw new Error('--dry-run and --apply cannot be combined.');
  await publishContent(values);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(`publish:content: ${error.message}`);
    process.exitCode = 1;
  });
}
