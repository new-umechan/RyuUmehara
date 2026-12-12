import assert from 'node:assert/strict';
import { test } from 'node:test';
import { guide } from '../src/reading-ui.mjs';
import { makeLibrary } from '../src/render.mjs';

test('local graph follows links and backlinks two hops and keeps the original edges', () => {
  const article = 'publish/articles/Article.md';
  const wiki = 'publish/notes/LLM-Wiki.md';
  const incoming = 'publish/notes/Backlink.md';
  const third = 'publish/notes/Third hop.md';
  const documents = new Map([
    [article, '# Article\n\n[[LLM-Wiki]]\n\n![[LLM-Wiki]]'],
    [wiki, '# LLM-Wiki\n\n[[Article]] [[PKM]] [[Private]]'],
    [incoming, '# Backlink\n\n[[LLM-Wiki]] [[Third hop]]'],
    [third, '# Third hop\n\n[[Fourth hop]]'],
    ['Private.md', '# Not a graph label\n\n[[Hidden neighbor]]'],
  ]);
  const library = makeLibrary([...documents.keys(), 'LLM-Wiki.md'], documents);
  const doc = library.docs.get(article);
  assert.deepEqual([...library.links.get(article)], [wiki]);
  assert.equal(doc.hasWikiEmbed, true);
  const graph = guide(doc, library);
  const labels = [...graph.matchAll(/data-node[^>]*aria-label="([^"]+)"/g)].map(([, label]) => label);
  const edges = [...graph.matchAll(/data-edge="(\d+) (\d+)"/g)].map(([, a, b]) => [labels[a], labels[b]]);
  assert.deepEqual(edges, [
    ['この記事', 'LLM-Wiki'],
    ['LLM-Wiki', 'PKM（未公開）'],
    ['LLM-Wiki', 'Private（未公開）'],
    ['LLM-Wiki', 'Backlink'],
  ]);
  assert.doesNotMatch(graph, /Third hop|Fourth hop|Not a graph label|Hidden neighbor/);
  assert.match(graph, /<g data-node class="connection-node-unpublished" role="img" aria-label="PKM（未公開）">/);
});
