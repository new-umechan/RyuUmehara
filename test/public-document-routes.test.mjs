import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildSite } from '../src/build.mjs';
import { documentPage, writingPage } from '../src/pages.mjs';
import { makeLibrary } from '../src/render.mjs';

const article = 'publish/articles/deep/article.md';
const note = 'publish/notes/note.md';
const source = yaml => `---\n${yaml}\n---\n# Article\n`;

async function fixture(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'ryu-slug-'));
  t.after(() => rm(dir, { force: true, recursive: true }));
  const snapshot = path.join(dir, 'snapshot');
  const output = path.join(dir, 'dist');
  const put = async (id, markdown) => {
    const file = path.join(snapshot, id);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, markdown);
  };
  return { put, build: () => buildSite({ snapshot, output }), output };
}

test('explicit slugs must be strings that form exactly one safe segment', async t => {
  const { put, build } = await fixture(t);
  for (const value of ['', 'null', '12', 'true', '[]', '{}', '""', '"/site"', '"a/b"', '"a\\\\b"', '"."', '".."', '"a?b"', '"a#b"', '"%2F"', '" trailing "', '"a\\n"']) {
    await put(article, source(`slug: ${value}`));
    await assert.rejects(build(), /Invalid public slug in publish\/articles\/deep\/article\.md/, value);
  }
  await put(article, source('slug: one\nslug: two'));
  await assert.rejects(build(), /Invalid YAML frontmatter in publish\/articles\/deep\/article\.md/);
});

test('colliding article/note slugs or reserved routes fail before replacing a build', async t => {
  const { put, build, output } = await fixture(t);
  await mkdir(output);
  const lastBuild = path.join(output, 'index.html');
  await writeFile(lastBuild, 'last valid build');
  const collision = /Public URL collision for publish\/notes\/note\.md.*publish\/articles\/deep\/article\.md/;
  await put(note, '# Fallback to note\n');
  for (const value of ['note', 'NOTE']) {
    await put(article, source(`slug: ${value}`));
    await assert.rejects(build(), collision);
  }
  await put(note, source('slug: が'));
  await put(article, source('slug: "か\\u3099"'));
  await assert.rejects(build(), collision);
  await put(article, '# Article');
  await put('publish/notes/nested/article.md', '# Same basename');
  await assert.rejects(build(), /Public URL collision.*article\.md.*article\.md/);
  for (const route of ['articles', 'notes', 'graph', 'works', 'about', 'Static', 'media', 'doc', '_preview', 'index.html', '_headers']) {
    await put(article, source(`slug: ${route}`));
    await assert.rejects(build(), /Public URL collision.*article\.md/, route);
  }
  assert.equal(await readFile(lastBuild, 'utf8'), 'last valid build');
});

test('integrated authoring helpers still use vault IDs and ignore public slug metadata', async () => {
  const draft = 'me/drafts/draft.md';
  const documents = new Map([
    [article, '---\nslug: about\n---\n# Article\n\n[[note]]'],
    [note, '---\nslug: about\n---\n# Note'],
    [draft, '---\nslug: [invalid]\n---\n# Draft\n\n[[article]]'],
  ]);
  const library = makeLibrary(documents.keys(), documents);
  const local = { title: 'Local' };
  const writing = writingPage(library, local, { authoring: { isDraft: id => id === draft } });
  for (const id of documents.keys()) assert.ok(writing.includes(`href="/doc/${id}/"`));
  assert.match(writing, /data-node href="\/doc\/publish\/notes\/note\.md\/"/);
  const reading = await documentPage(library.docs.get(article), library, local, { authoring: { editor: 'Editor' } });
  assert.match(reading, /class="wiki-link">note<\/a>/);
  assert.match(reading, /href="\/doc\/publish\/notes\/note\.md\/" class="wiki-link"/);
  assert.match(reading, /data-node href="\/doc\/publish\/notes\/note\.md\/"/);
});
