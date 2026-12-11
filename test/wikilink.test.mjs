import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeLibrary, renderDocument } from '../src/render.mjs';

const source = 'publish/articles/Source.md';
const target = 'publish/notes/Target.md';

test('local WikiLinks keep aliases and heading fragments without linking unavailable targets', async () => {
  const documents = new Map([
    [source, '# Source\n\n[[ Target # Section A | Public alias ]] [[Target#Absent|Broken anchor]] [[Private|Only an alias]] [[Private.md|Other alias]]\n\n`[[Target]]`\n\n![[missing.png]]\n'],
    [target, '---\nslug: local-authoring-must-ignore-this\n---\n# Target\n\n## Section A\n'],
  ]);
  const library = makeLibrary(documents.keys(), documents);
  const rendered = await renderDocument(library.docs.get(source), { reading: true });
  assert.match(rendered, /<a href="\/doc\/publish\/notes\/Target\.md\/#h-section-a" class="wiki-link">Public alias<\/a>/);
  for (const label of ['Broken anchor', 'Only an alias']) assert.match(rendered, new RegExp(`<span class="wiki-link unavailable"[^>]*>${label}</span>`));
  assert.match(rendered, /<code>\[\[Target\]\]<\/code>/);
  assert.doesNotMatch(rendered, /#h-absent|Private/);
  assert.deepEqual([...library.links.get(source)], [target]);
  assert.deepEqual(library.docs.get(source).unpublishedLinks.map(({ title }) => title), ['Only an alias']);
});

test('local note embeds preserve source context and stop circular quotes', async () => {
  const documents = new Map([
    [source, '# Source\n\n## Section A\n\n![[Target#Section A|引用元]]\n\n![[Target]]\n\n![[Private|非公開引用]]\n\n`![[Target]]`\n\n![[image.png]]\n'],
    [target, '# Target\n\n## Section A\n\n**Quoted body** [local](#section-a) ![img](../assets/image.png)\n\n![[Source]]\n\n## Section B\n\nOther section\n'],
  ]);
  const library = makeLibrary([...documents.keys(), 'Private.md', 'publish/assets/image.png'], documents);
  const rendered = await renderDocument(library.docs.get(source), { reading: true });
  assert.equal([...rendered.matchAll(/<blockquote class="wiki-embed">/g)].length, 2);
  assert.match(rendered, /<p class="wiki-embed-source"><a href="\/doc\/publish\/notes\/Target\.md\/#h-section-a">引用元<\/a><\/p>/);
  assert.match(rendered, /<strong>Quoted body<\/strong> <a href="\/doc\/publish\/notes\/Target\.md\/#h-section-a">local<\/a>/);
  assert.equal([...rendered.matchAll(/id="h-section-a"/g)].length, 1);
  assert.equal([...rendered.matchAll(/Other section/g)].length, 1);
  assert.match(rendered, /<img src="\/media\/publish\/assets\/image\.png"/);
  assert.match(rendered, /<code>!\[\[Target\]\]<\/code>/);
  assert.match(rendered, /class="wiki-link unavailable">非公開引用<\/span>/);
  assert.doesNotMatch(rendered, /Private/);
  assert.deepEqual([...library.links.get(source)], [target]);
});
