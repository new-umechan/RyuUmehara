import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildSite } from '../src/build.mjs';

test('a GitHub Pages build keeps routes and assets under the project URL', async t => {
  const temp = await mkdtemp(path.join(tmpdir(), 'ryu-pages-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const snapshot = path.join(temp, 'snapshot');
  await mkdir(path.join(snapshot, 'publish/articles'), { recursive: true });
  await writeFile(path.join(snapshot, 'publish/articles/demo.md'), '# Example\n\nSee the [example](https://example.com/).');
  const output = await buildSite({ snapshot, basePath: '/RyuUmehara', output: path.join(temp, 'dist') });
  const get = name => readFile(path.join(output, name), 'utf8');
  assert.equal(await get('.nojekyll'), '');
  const about = await get('about/index.html');
  assert.match(about, /href="\/RyuUmehara\/works\/"/);
  assert.match(about, /src="\/RyuUmehara\/static\/about-portrait\.webp"/);
  assert.doesNotMatch(about, /(?:src|href)="\/(?!RyuUmehara\/)/);
  assert.match(await get('articles/index.html'), /href="\/RyuUmehara\/doc\/publish\/articles\/demo\.md\/"/);
  assert.match(await get('doc/publish/articles/demo.md/index.html'), /href="https:\/\/example\.com\/"/);
  assert.match(await get('static/home-scroll.css'), /url\('\/RyuUmehara\/static\/ru\.svg'\)/);
  await assert.rejects(buildSite({ empty: true, basePath: '/../work', output }), /single URL segment/);
});
