import { toString } from 'mdast-util-to-string';
import { docURL } from './public-paths.mjs';
import { esc } from './render.mjs';
import { connectionGraph } from './connection-graph.mjs';

export function thoughtsSearch({ action, collection, query = '', count } = {}) {
  const interactive = !action;
  const icon = '<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4.5 4.5"/></svg>';
  return `<form class="thoughts-search" role="search" aria-label="Thoughts の検索" data-no-click-ink${interactive ? ' data-blog-search hidden' : ` action="${esc(action)}"`}>
${collection ? `<input type="hidden" name="collection" value="${esc(collection)}">` : ''}<button aria-label="検索">${icon}</button><input type="search" name="q"${query ? ` value="${esc(query)}"` : ''} placeholder="タイトル・本文を検索" aria-label="タイトル・本文を検索" autocomplete="off" maxlength="200"><span role="status">${count === undefined ? '' : `${count}件`}</span></form>`;
}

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

export function thoughtsContent(documents, links, rowActions, documentURL = docURL, local) {
  const docs = [...documents].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  if (!docs.length && !local) return '<p class="muted">まだありません。</p>';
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
    for (const link of local?.scoped ? [] : doc.unpublishedLinks ?? []) {
      if (index.has(link.target)) continue;
      if (!index.has(link.id)) {
        index.set(link.id, graphDocs.length);
        graphDocs.push(link);
      }
      addEdge(a, index.get(link.id));
    }
  }
  const graph = graphDocs.length ? connectionGraph(graphDocs, [...pairs.values()], { list: true, documentURL }) : '';
  const rows = docs.map((doc, i) => {
    const date = doc.date ? `<time datetime="${doc.date}">${doc.date.replaceAll('-', '.')}</time>` : '';
    return `<li><a data-blog-entry="${i}" href="${documentURL(doc.id)}"><span class="blog-entry-date">${date}</span><span class="blog-entry-title">${esc(doc.title)}</span>${local?.excerpt && doc.excerpt ? `<span class="chisen-note-excerpt">${esc(doc.excerpt)}</span>` : ''}</a>${rowActions?.(doc, i) ?? ''}</li>`;
  }).join('');
  const entries = rows ? `<ul class="blog-entries" role="list">${rows}</ul>` : `<p class="muted">${esc(local.empty ?? 'まだありません。')}</p>`;
  const search = local ? '' : `${thoughtsSearch()}<p class="muted" data-blog-no-results hidden>一致する記事・メモはありません。</p>`;
  // Static Thoughts receives only snapshot documents. Use their rendered text, not
  // frontmatter, raw paths, or metadata from a second/source library.
  const searchable = local ? '' : `<template data-blog-search-text>${docs.map((doc, i) => `<span data-index="${i}">${esc([doc.title, ...doc.renderTree.children.filter(node => !['yaml', 'html'].includes(node.type)).map(node => toString(node, { includeImageAlt: false, includeHtml: false }))].join('\n'))}</span>`).join('')}</template>`;
  return `<div class="blog-layout"${rows ? ' data-blog' : ''}><aside class="blog-network" aria-label="記事のつながり">${graph}<section class="blog-preview" aria-label="記事のプレビュー" data-no-click-ink hidden></section></aside><section class="blog-list" aria-label="記事一覧">${local?.controls ?? '<h2 class="blog-mobile-heading blog-list-heading">記事一覧</h2>'}${search}${entries}</section>${docs.map(preview).join('')}${searchable}</div>`;
}
