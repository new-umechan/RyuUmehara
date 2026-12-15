import { videoRange } from './video-range.mjs';
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { imageType } from './public-paths.mjs';

const defaultOutput = fileURLToPath(new URL('../dist/', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf' };
// Only the Illustrator handoff asset is live; all other public files use the build.
const liveLogo = fileURLToPath(new URL('./assets/ru.svg', import.meta.url));
const localLabs = new Map(['click-motion', 'nav-hover', 'works-hover', 'works-motion', 'about-micrographic', 'micrographic-hover', 'tab-motion'].flatMap(lab => {
  const mount = '/_preview/' + lab;
  return [
    [mount, 'index.html'],
    [mount + '/', 'index.html'],
    [mount + '/style.css', 'style.css'],
    [mount + '/play.js', 'play.js'],
    ...(lab === 'works-motion' ? ['mamorun', 'lenia', 'kosen-festival', 'synapse'].flatMap(name =>
      ['dots', 'smooth'].map(kind => [`${mount}/print/${kind}-${name}.png`, `print/${kind}-${name}.png`])) : []),
  ].map(([route, file]) => [route, fileURLToPath(new URL(`../preview/${lab}/${file}`, import.meta.url))]);
}));

async function serve(request, response, root, labs) {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  if (!labs) {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  let pathname;
  try { pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
  catch { response.writeHead(400).end(); return; }
  const relative = pathname.replace(/^\/+/, '');
  const labFile = labs ? localLabs.get(pathname) : undefined;
  const logoFile = labs && pathname === '/static/ru.svg' ? liveLogo : undefined;
  const target = labFile ?? logoFile ?? path.resolve(root, relative);
  if (labFile) response.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (logoFile) {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  }
  if (!labFile && !logoFile && ((target !== root && !target.startsWith(root + path.sep)) || /(?:^|\/)\.(?:\.?)(?:\/|$)|[\u0000\\]/.test(relative))) {
    response.writeHead(404).end(); return;
  }
  try {
    const direct = await stat(target);
    const file = direct.isDirectory() ? path.join(target, 'index.html') : target;
    const info = direct.isDirectory() ? await stat(file) : direct;
    if (!info.isFile()) { response.writeHead(404).end(); return; }
    const type = types[path.extname(file)] ?? imageType(file) ?? 'application/octet-stream';
    const range = type.startsWith('video/') ? videoRange(request, response, info.size) : {};
    if (!range) return;
    response.writeHead(response.statusCode, { 'Content-Type': type, 'Content-Length': range.start === undefined ? info.size : range.end - range.start + 1 });
    if (request.method === 'HEAD') response.end();
    else {
      const stream = createReadStream(file, range);
      response.on('close', () => stream.destroy());
      stream.on('error', () => response.destroy()).pipe(response);
    }
  } catch { response.writeHead(404).end(); }
}

export function previewServer({ output = defaultOutput, labs = false } = {}) {
  const root = path.resolve(output);
  const server = createServer((request, response) => {
    if (!labs && (request.headers.host !== `127.0.0.1:${server.address()?.port}` || request.headers['sec-fetch-site'] === 'cross-site')) {
      response.writeHead(403).end(); return;
    }
    return serve(request, response, root, labs);
  });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values: { output } } = parseArgs({ options: { output: { type: 'string' } } });
  const port = Number(process.env.PORT || 4173);
  const server = previewServer({ output, labs: !output });
  server.listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${server.address().port}`));
}
