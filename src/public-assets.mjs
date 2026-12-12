import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { waveTexture } from './home-scroll.mjs';

const project = fileURLToPath(new URL('../', import.meta.url));
const source = (...parts) => path.join(project, 'src', ...parts);
const katex = path.join(project, 'node_modules/katex/dist');
const fonts = source('assets', 'home-scroll-fonts');
const workImages = source('assets', 'works');
const entries = new Map([
  ...['site.css', 'home-scroll.css'].map(name => [name, source(name)]),
  ...['ru.svg', 'about-portrait.webp', 'about-micrographic.svg', 'article-interference.svg', 'home-mobile-cover.svg', 'home-mobile-code.svg', 'home-mobile-ru.svg'].map(name => [name, source('assets', name)]),
  ...['reading.js', 'home-motion.js', 'home-handoff.js', 'home-mobile-motion.js', 'home-works.js', 'work-frames.js', 'home-wave-vector.js', 'home-wave-palette.js', 'about-contours.js', 'ru-hover.js', 'click-ink.js', 'blog.js', 'works.js', 'tab-selection.js'].map(name => [name, source('browser', name)]),
  ['katex.css', path.join(katex, 'katex.min.css')],
  ...(await readdir(fonts)).map(name => [name, path.join(fonts, name)]),
  ...(await readdir(path.join(katex, 'fonts'))).map(name => [`fonts/${name}`, path.join(katex, 'fonts', name)]),
  ...(await readdir(workImages, { recursive: true, withFileTypes: true })).filter(entry => entry.isFile()).map(entry => {
    const file = path.join(entry.parentPath, entry.name);
    return ['works/' + path.relative(workImages, file).split(path.sep).join('/'), file];
  }),
]);
export const publicAssetNames = [...entries.keys(), 'force-graph.js', 'home-wave-field.svg'];

let graph;
export async function publicAsset(name) {
  if (name === 'home-wave-field.svg') return waveTexture('field');
  if (name === 'force-graph.js') {
    graph ??= build({ absWorkingDir: project, entryPoints: [source('browser', name)], bundle: true, format: 'esm', platform: 'browser', legalComments: 'inline', write: false })
      // esbuild includes dependency paths in comments. Keep the bundle identical
      // with an installed store or a linked store in a temporary checkout.
      .then(result => result.outputFiles[0].text.replace(/^\/\/ (?:[^\n]*\/)?node_modules\/\.pnpm\//gm, '// node_modules/.pnpm/'))
      .catch(error => { graph = undefined; throw error; });
    return graph;
  }
  if (entries.has(name)) return readFile(entries.get(name));
}
