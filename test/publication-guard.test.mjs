import assert from 'node:assert/strict';
import test from 'node:test';
import { missingPublishedPaths } from '../src/publication-guard.mjs';

test('a one-project release cannot silently remove articles, notes or attachments', () => {
  const old = ['index.html', 'LLM-Wiki/index.html', '日本語/index.html', 'media/publish/assets/x.mp4', 'static/old.js'];
  const next = new Set(['index.html', 'hackish/index.html']);
  assert.deepEqual(missingPublishedPaths(old, next), old.slice(1,4));
  for (const name of old.slice(1,4)) next.add(name);
  assert.deepEqual(missingPublishedPaths(old, next), []);
});
