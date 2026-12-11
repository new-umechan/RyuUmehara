import { toString } from 'mdast-util-to-string';
import { docURL } from './public-paths.mjs';
import { esc } from './render.mjs';
import { connectionGraph } from './connection-graph.mjs';

function preview(doc, index) {
  const paragraphs = doc.renderTree.children
    .filter(node => node.type === 'paragraph')
    .map(node => toString(node, { includeImageAlt: false, includeHtml: false }).replace(/\s+/g, ' ').trim())
    .filter(Boolean).slice(0, 2);
  const body = paragraphs.map(value => {
    const chars = [...value];
    return `<p>${esc(chars.length > 320 ? chars.slice(0, 320).join('') + '…' : value)}</p>`;
  }).join('');
  return `<template data-blog-preview="${index}"><h2>${esc(doc.title)}</h2>${body}</template>`;
}

export function thoughtsContent(documents, links, rowActions, documentURL = docURL) {
  const docs = [...documents].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  if (!docs.length) return '<p class="muted">まだありません。</p>';
  const index = new Map(docs.map((doc, i) => [doc.id, i]));
  const graphDocs = [...docs];
  const pairs = new Map();
  function addEdge(a, b) {
    if (b === undefined || a === b) return;
    const pair = a < b ? [a, b] : [b, a];
    pairs.set(pair.join(' '), pair);
  }
  for (const [a, doc] of docs.entries()) {
    for (const target of links.get(doc.id) ?? []) addEdge(a, index.get(target));
    for (const link of doc.unpublishedLinks) {
      if (index.has(link.target)) continue;
      if (!index.has(link.id)) {
        index.set(link.id, graphDocs.length);
        graphDocs.push(link);
      }
      addEdge(a, index.get(link.id));
    }
  }
  const graph = connectionGraph(graphDocs, [...pairs.values()], { list: true, documentURL });
  const rows = docs.map((doc, i) => {
    const date = doc.date ? `<time datetime="${doc.date}">${doc.date.replaceAll('-', '.')}</time>` : '';
    return `<li><a data-blog-entry="${i}" href="${documentURL(doc.id)}"><span class="blog-entry-date">${date}</span><span class="blog-entry-title">${esc(doc.title)}</span></a>${rowActions?.(doc, i) ?? ''}</li>`;
  }).join('');
  return `<div class="blog-layout" data-blog><aside class="blog-network" aria-label="記事のつながり">${graph}<section class="blog-preview" aria-label="記事のプレビュー" data-no-click-ink hidden></section></aside><section class="blog-list" aria-label="記事一覧"><h2 class="blog-mobile-heading blog-list-heading">記事一覧</h2><ul class="blog-entries" role="list">${rows}</ul></section>${docs.map(preview).join('')}</div>`;
}
