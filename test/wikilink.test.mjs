import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeLibrary, renderDocument } from '../src/render.mjs';

const source = 'publish/articles/Source.md';
const target = 'publish/notes/Target.md';

test('public WikiLinks keep aliases and heading fragments without linking unavailable targets', async () => {
  const documents = new Map([
    [source, '# Source\n\n[[ Target # Section A | Public alias ]] [[Target#Absent|Broken anchor]] [[Private|Only an alias]]\n\n`[[Target]]`\n'],
    [target, '# Target\n\n## Section A\n'],
  ]);
  const library = makeLibrary(documents.keys(), documents);
  const rendered = await renderDocument(library.docs.get(source), { reading: true });
  assert.match(rendered, /<a href="\/doc\/publish\/notes\/Target\.md\/#h-section-a" class="wiki-link">Public alias<\/a>/);
  for (const label of ['Broken anchor', 'Only an alias']) assert.match(rendered, new RegExp(`<span class="wiki-link unavailable"[^>]*>${label}</span>`));
  assert.match(rendered, /<code>\[\[Target\]\]<\/code>/);
  assert.doesNotMatch(rendered, /#h-absent|Private/);
  assert.deepEqual([...library.links.get(source)], [target]);
});
