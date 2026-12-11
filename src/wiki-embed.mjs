import { SKIP, visit } from 'unist-util-visit';

export const maxEmbedDepth = 5;
export const maxNoteEmbeds = 32;

// Capture the source spelling so an explicitly escaped token stays literal.
export function wikiEmbedInParagraph(node, source, parseWikiLink) {
  if (node.type !== 'paragraph' || node.children.length !== 1 || node.children[0].type !== 'text') return;
  const { position } = node.children[0];
  if (!position) return;
  const raw = source.slice(position.start.offset, position.end.offset).trim();
  const link = parseWikiLink(raw);
  if (link?.embed) return link;
}

const text = value => ({ type: 'text', value });
const paragraph = (...children) => ({ type: 'paragraph', children });
const sourceLink = (url, label) => ({ type: 'link', url, children: [text(label)] });

function selectSection(tree, fragment) {
  const children = tree.children;
  if (!fragment) {
    let start = children[0]?.type === 'yaml' ? 1 : 0;
    if (children[start]?.type === 'heading' && children[start].depth === 1) start++;
    return children.slice(start);
  }
  const start = children.findIndex(node => node.type === 'heading' && node.data.hProperties.id === fragment);
  if (start === -1) return;
  const depth = children[start].depth;
  let end = start + 1;
  while (end < children.length && !(children[end].type === 'heading' && children[end].depth <= depth)) end++;
  return children.slice(start, end);
}

export function expandWikiEmbeds(docs, documentURL) {
  // Take the unexpanded render trees, not the results from earlier documents.
  const sources = new Map([...docs].map(([id, doc]) => [id, doc.renderTree]));
  for (const doc of docs.values()) {
    if (!doc.hasWikiEmbed) continue;
    let remaining = maxNoteEmbeds;
    let quoteIndex = 0;
    const expand = (tree, ancestors) => {
      visit(tree, 'wikiEmbed', (node, index, parent) => {
        const { id, fragment, url, label } = node;
        const key = JSON.stringify([id, fragment]);
        const section = selectSection(sources.get(id), fragment);
        if (!section?.length || ancestors.has(key) || ancestors.size > maxEmbedDepth || remaining <= 0) {
          parent.children[index] = paragraph(sourceLink(url, label));
          return [SKIP, index + 1];
        }
        remaining--;
        const prefix = `wiki-embed-${++quoteIndex}-`;
        const quoted = { type: 'root', children: structuredClone(section) };
        visit(quoted, child => {
          // Heading anchors belong to the source document, never to the host TOC.
          if (child.type === 'heading') delete child.data.hProperties.id;
          if (child.type === 'link' && child.url.startsWith('#')) child.url = documentURL(id) + child.url;
          if (child.type === 'footnoteDefinition' || child.type === 'footnoteReference') child.identifier = prefix + child.identifier;
        });
        expand(quoted, new Set([...ancestors, key]));
        const provenance = paragraph(sourceLink(url, label));
        provenance.data = { hProperties: { className: ['wiki-embed-source'] } };
        parent.children[index] = {
          type: 'blockquote', data: { hProperties: { className: ['wiki-embed'] } },
          children: [provenance, ...quoted.children],
        };
        return [SKIP, index + 1];
      });
    };
    doc.renderTree = structuredClone(doc.renderTree);
    expand(doc.renderTree, new Set([JSON.stringify([doc.id, ''])]));
  }
}
