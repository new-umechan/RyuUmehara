import assert from 'node:assert/strict';
import test from 'node:test';
import { makeLibrary } from '../src/render.mjs';
import { page, pagePaths } from '../src/pages.mjs';
import { publicDocumentURL } from '../src/public-document-routes.mjs';

test('work pages update both lists without duplicate cards or Thoughts entries', () => {
  const docs = new Map([
    ['publish/articles/App.md', '---\nwork: true\nslug: my-app\nworkTags: Swift macOS\n---\n# App\n\nFirst paragraph\n\nSecond paragraph'],
    ['publish/articles/Update.md', '---\nwork: true\nslug: synapse\n---\n# Updated Synapse'],
  ]);
  const lib = makeLibrary(docs.keys(), docs, { makeDocumentURL: d => publicDocumentURL(d, pagePaths) });
  const render = path => page(path, lib, { title: 'Test' });
  for (const path of ['/', '/works/']) {
    const html = render(path);
    assert.match(html, /href="\/my-app\/"/);
    assert.match(html, /href="\/synapse\/"/);
    assert.doesNotMatch(html, /メモアプリ Synapse/);
  }
  assert.match(render('/works/'), /First paragraph/);
  assert.doesNotMatch(render('/works/'), /Second paragraph/);
  assert.doesNotMatch(render('/articles/'), /my-app|Updated Synapse/);
});
