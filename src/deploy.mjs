import { spawn } from 'node:child_process';
import { cp, lstat, mkdir, mkdtemp, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const project = fileURLToPath(new URL('../', import.meta.url));
const protectedNames = /^(?:\.obsidian|vault|snapshot|src|preview|_preview|node_modules|_worker\.js)$/i;
const assetTypes = new Set('.html .css .js .svg .png .jpg .jpeg .webp .gif .avif .mp4 .webm .ico .woff .woff2 .ttf .otf'.split(' '));
const usage = `Usage: pnpm run deploy --name <worker> --input <static-output> [--account-id <id>] [--dry-run | --apply]

Default: local dry-run (no Wrangler or authentication). Use --apply with an
explicit account ID and an existing CLOUDFLARE_API_TOKEN to upload the assets.
This command never builds the site. See docs/deploy.md.`;

function contains(parent, child) {
  const relative = path.relative(parent, child);
  return relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}

async function outputPath(input) {
  const requested = path.resolve(input);
  const info = await lstat(requested);
  if (!info.isDirectory()) throw new Error('--input must be a directory, not a file or symlink.');
  const output = await realpath(requested);
  const projectRoot = await realpath(project);
  for (const candidate of new Set([requested, output])) {
    if (contains(candidate, projectRoot) || ['src', 'preview', 'test', 'node_modules'].some(name => contains(path.join(projectRoot, name), candidate))
      || candidate.split(path.sep).some(part => /^(?:\.obsidian|vault|snapshot)$/i.test(part))) {
      throw new Error('--input must be generated static output, not the project, source, preview, snapshot or Vault directories.');
    }
  }
  const xdgState = process.env.XDG_STATE_HOME;
  const stateHome = xdgState && path.isAbsolute(xdgState) ? xdgState : path.join(homedir(), '.local', 'state');
  const chisenStates = [path.join(stateHome, 'chisen'), path.join(path.dirname(projectRoot), 'chisen', '.chisen')];
  const chisenRelease = chisenStates.some(base => /^[a-f0-9]{24}\/exports\/[a-f0-9-]{36}\/dist$/.test(path.relative(base, output).split(path.sep).join('/')));
  const knownOutput = output === path.join(projectRoot, 'dist') || chisenRelease;
  for (let dir = output; ; dir = path.dirname(dir)) {
    // A home-level marker must not block the two known build locations.
    if (dir === homedir() && knownOutput) break;
    const obsidian = await lstat(path.join(dir, '.obsidian')).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (obsidian) throw new Error('--input must be outside the Obsidian Vault.');
    if (dir === path.dirname(dir)) break;
  }
  return output;
}

async function inspect(directory) {
  const files = [];
  let bytes = 0;
  async function walk(prefix) {
    for (const name of (await readdir(path.join(directory, prefix))).sort()) {
      const relative = path.join(prefix, name);
      const info = await lstat(path.join(directory, relative));
      if (name.startsWith('.') || /[\x00-\x1f\x7f\\]/.test(name) || protectedNames.test(name)) {
        throw new Error(`Hidden, source or unsafe path in output: ${JSON.stringify(relative)}`);
      }
      if (info.isDirectory()) await walk(relative);
      else {
        if (!info.isFile()) throw new Error(`Non-regular file in output (symlinks are not allowed): ${JSON.stringify(relative)}`);
        const isTextAsset = relative === '_headers' || relative === 'robots.txt' || /^static\/[^/]+-OFL\.txt$/.test(relative);
        if (!isTextAsset && !assetTypes.has(path.extname(name).toLowerCase())) {
          throw new Error(`Unsupported file in output: ${JSON.stringify(relative)}`);
        }
        files.push(relative);
        bytes += info.size;
        if (relative === 'index.html' && info.size === 0) throw new Error('Output index.html is empty.');
      }
    }
  }
  await walk('');
  if (!files.includes('index.html')) throw new Error('Output must contain a root index.html.');
  return { files, bytes };
}

function runWrangler(directory, config) {
  return new Promise((resolve, reject) => {
    const child = spawn('wrangler', ['deploy', '--config', config, '--no-bundle', '--no-autoconfig', '--strict'], {
      cwd: directory,
      stdio: ['ignore', 'inherit', 'inherit'],
      env: { ...process.env, CI: 'true', WRANGLER_SEND_METRICS: 'false' },
    });
    child.once('error', error => reject(error.code === 'ENOENT'
      ? new Error('Wrangler was not found on PATH. Provide an installed Wrangler v4 CLI.') : error));
    child.once('close', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`Wrangler deploy failed (${signal ?? `exit ${code}`}).`));
    });
  });
}

async function main() {
  const { values, tokens } = parseArgs({ tokens: true, options: {
    name: { type: 'string' },
    input: { type: 'string' },
    'account-id': { type: 'string' },
    'dry-run': { type: 'boolean' },
    apply: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  } });
  if (new Set(tokens.map(token => token.name)).size !== tokens.length) throw new Error('Do not repeat options.');
  if (values.help) return console.log(usage);
  const { name, input, 'account-id': account, 'dry-run': dryRun, apply } = values;
  if (!name || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(name)) {
    throw new Error('--name must be an explicit Worker name (1–63 lowercase letters, digits or hyphens; no leading or trailing hyphen).');
  }
  if (!input?.trim()) throw new Error('--input must explicitly name the reviewed static output directory.');
  if (dryRun && apply) throw new Error('--dry-run and --apply cannot be combined.');
  if ((apply || account !== undefined) && !/^[a-f0-9]{32}$/i.test(account ?? '')) {
    throw new Error('--account-id must be a 32-character hexadecimal Cloudflare account ID (required with --apply).');
  }

  const output = await outputPath(input);
  const { files, bytes } = await inspect(output);
  console.log(`${apply ? 'Deploy' : 'Dry-run'}: ${name}${account ? ` (account ${account})` : ''} ← ${JSON.stringify(output)} (${files.length} files, ${bytes} bytes)`);
  if (!apply) return console.log('Local checks passed. Wrangler was not run; no upload or authentication was attempted.');
  if (!process.env.CLOUDFLARE_API_TOKEN?.trim()) throw new Error('--apply requires an existing CLOUDFLARE_API_TOKEN in the environment.');

  // Keep Wrangler away from project config and deploy only the inspected file set.
  const stage = await mkdtemp(path.join(tmpdir(), 'ryu-deploy-'));
  try {
    const assets = path.join(stage, 'assets');
    for (const relative of files) {
      const target = path.join(assets, relative);
      await mkdir(path.dirname(target), { recursive: true });
      await cp(path.join(output, relative), target, { verbatimSymlinks: true });
    }
    await inspect(assets);
    const config = path.join(stage, 'wrangler.json');
    await writeFile(config, JSON.stringify({
      name,
      account_id: account,
      compatibility_date: '2026-01-01',
      workers_dev: true,
      preview_urls: false,
      assets: { directory: './assets', html_handling: 'auto-trailing-slash', not_found_handling: 'none' },
    }));
    await runWrangler(stage, config);
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error(`deploy: ${error.message}`);
  process.exitCode = 1;
});
