import assert from 'node:assert/strict';
import test from 'node:test';
import { makeLibrary } from '../src/render.mjs';
import { page, pagePaths } from '../src/pages.mjs';
import { publicDocumentURL } from '../src/public-document-routes.mjs';

test('work pages update both lists without duplicate cards or Thoughts entries', () => {
  const docs = new Map([
    ['publish/articles/App.md', '---\nwork: true\nslug: my-app\nworkTags: Swift macOS\n---\n# App\n\nFirst paragraph\n\n![](../assets/cover.png)\n\nSecond paragraph'],
    ['publish/articles/Update.md', '---\nwork: true\nslug: synapse\n---\n# Updated Synapse'],
  ]);
  const lib = makeLibrary([...docs.keys(), 'publish/assets/cover.png'], docs, { makeDocumentURL: d => publicDocumentURL(d, pagePaths) });
  const render = path => page(path, lib, { title: 'Test' });
  for (const path of ['/', '/works/']) {
    const html = render(path);
    assert.match(html, /href="\/my-app\/"/);
    assert.match(html, /href="\/synapse\/"/);
    assert.doesNotMatch(html, /メモアプリ Synapse/);
    for (const variant of ['mono', 'color']) {
      assert.ok(html.includes(`works-photo-${variant}" src="/media/publish/assets/cover.png"`));
    }
  }
  assert.doesNotMatch(render('/works/'), /First paragraph|App ↗/);
  assert.match(render('/works/'), /<h2>App<\/h2><p><span>#Swift<\/span><span>#macOS<\/span>/);
  assert.doesNotMatch(render('/works/'), /Second paragraph/);
  assert.doesNotMatch(render('/articles/'), /my-app|Updated Synapse/);
});
