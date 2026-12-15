import path from 'node:path';
import GithubSlugger, { slug } from 'github-slugger';
import { toString } from 'mdast-util-to-string';
import rehypeKatex from 'rehype-katex';
import rehypeStringify from 'rehype-stringify';
import remarkFrontmatter from 'remark-frontmatter';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';
import { assetURL, docURL, imageType, isNote, isPublicDocument } from './public-paths.mjs';
import { parseWikiLink, wikiPattern } from './wikilink.mjs';
import { expandWikiEmbeds, wikiEmbedInParagraph } from './wiki-embed.mjs';

const basename = name => path.posix.basename(name).replace(/\.md$/i, '');
const parser = unified().use(remarkParse).use(remarkGfm).use(remarkMath).use(remarkFrontmatter);
export const esc = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const text = value => ({ type: 'text', value });
const noteReferencePattern = new RegExp(`${wikiPattern.source}|（(?:未公開(?::|：)[^）\\r\\n]+|未公開|非公開メモ|参照先なし)）`, 'g');
function unavailableName(marker) {
  const encoded = marker.match(/^（未公開[:：]([^）]+)）$/)?.[1];
  if (!encoded) return '';
  try { return decodeURIComponent(encoded); } catch { return encoded; }
}
const unavailable = label => ({ type: 'emphasis', children: [text(label)], data: { hName: 'span', hProperties: { className: ['wiki-link', 'unavailable'] } } });

// A date is optional; never infer one from the snapshot or filesystem timestamp.
function writtenDate(frontmatter) {
  if (!frontmatter) return;
  for (const pattern of [/^date:[ \t]*(['"]?)(\d{4}-\d{2}-\d{2})\1[ \t]*(?:#[^\n]*)?$/m, /^created:[ \t]*(['"]?)(\d{4}-\d{2}-\d{2})\1[ \t]*(?:#[^\n]*)?$/m]) {
    const value = frontmatter.value.match(pattern)?.[2];
    if (!value) continue;
    const date = new Date(value + 'T00:00:00Z');
    if (Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value) return value;
  }
}

// Local authoring keeps vault-ID URLs; the static builder supplies public routes.
export function makeLibrary(names, documents, { makeDocumentURL = () => docURL, resolveLink, fallbackTitle = basename, fallbackDate } = {}) {
  const dirs = new Set(names);
  const short = new Map();
  const publicShort = new Map();
  for (const id of dirs) {
    const key = basename(id).normalize('NFC');
    short.set(key, short.has(key) ? null : id);
    if (isPublicDocument(id)) publicShort.set(key, publicShort.has(key) ? null : id);
  }
  const docs = new Map();
  const headings = new Map();
  for (const [id, source] of documents) {
    const tree = parser.parse(source);
    const first = tree.children.find(node => node.type !== 'yaml');
    const title = first?.type === 'heading' && first.depth === 1 ? toString(first) : fallbackTitle(id);
    const date = (tree.children[0]?.type === 'yaml' ? writtenDate(tree.children[0]) : undefined) ?? fallbackDate?.(id);
    const ids = new Set();
    const slugger = new GithubSlugger();
    visit(tree, 'heading', node => {
      const id = `h-${slugger.slug(toString(node))}`;
      ids.add(id);
      node.data = { hProperties: { id } };
    });
    headings.set(id, ids);
    docs.set(id, { id, source, title, tree, date });
  }
  const documentURL = makeDocumentURL(docs);
  const links = new Map();
  const backlinks = new Map();

  function resolve(id, target, wiki) {
    if (resolveLink) return resolveLink(id, target, wiki);
    let decoded;
    try { decoded = wiki ? target : decodeURIComponent(target); } catch { return; }
    if (decoded.startsWith('/') || /[\\\u0000]/.test(decoded)) return;
    const match = name => dirs.has(name) ? name : wiki && dirs.has(`${name}.md`) ? `${name}.md` : undefined;
    const nearby = match(path.posix.join(path.posix.dirname(id), decoded));
    if (nearby || !wiki) return nearby;
    const bare = !decoded.includes('/');
    const key = decoded.replace(/\.md$/i, '').normalize('NFC');
    // A bare link from an editable note should agree with the public snapshot
    // when there is a public match. Explicit paths still bypass this preference.
    if (bare && /^(publish|drafts)\/(articles|notes)\//.test(id) && publicShort.has(key)) return publicShort.get(key);
    return match(path.posix.normalize(decoded)) ?? match(`publish/${decoded}`) ?? (bare ? short.get(key) : undefined);
  }

  function transform(tree, doc, edges) {
    const { id, source } = doc;
    const unpublished = new Map();
    const definitions = new Map();
    visit(tree, 'definition', node => definitions.set(node.identifier, node));
    visit(tree, (node, i, parent) => {
      if (!parent) return;
      const embed = wikiEmbedInParagraph(node, source, parseWikiLink);
      if (embed) {
        const dest = embed.file ? resolve(id, embed.file, true) : id;
        const target = docs.get(dest);
        const fragment = embed.anchor ? `h-${slug(embed.anchor)}` : '';
        if (target && (!fragment || headings.get(dest).has(fragment))) {
          const url = documentURL(dest) + (fragment ? `#${encodeURIComponent(fragment)}` : '');
          const label = embed.alias || target.title;
          parent.children[i] = { type: 'wikiEmbed', id: dest, fragment, url, label };
          doc.hasWikiEmbed = true;
          if (dest !== id) edges.add(dest);
          return i + 1;
        }
      }
      if (node.type === 'imageReference' || node.type === 'linkReference') {
        const def = definitions.get(node.identifier);
        if (!def) return;
        node.type = node.type === 'imageReference' ? 'image' : 'link';
        Object.assign(node, { url: def.url, title: def.title });
      }
      if (node.type === 'text' && !['link', 'linkReference'].includes(parent.type)) {
        const next = [];
        let cursor = 0;
        for (const match of node.value.matchAll(noteReferencePattern)) {
          const raw = match[0];
          if (raw.startsWith('（')) {
            // A public display name is never an address or a second lookup.
            const name = unavailableName(raw);
            const key = name ? `unpublished:named:${JSON.stringify([id, name])}` : `unpublished:anonymous:${id}`;
            const label = name || '未公開';
            if (!unpublished.has(key)) unpublished.set(key, { id: key, title: label, unpublished: true });
            next.push(text(node.value.slice(cursor, match.index)), unavailable(label));
            cursor = match.index + raw.length;
            continue;
          }
          const link = parseWikiLink(raw);
          if (!link) continue;
          const { embed, file, anchor, alias } = link;
          const dest = file ? resolve(id, file, true) : id;
          const label = alias || (file ? basename(file) : anchor);
          if (file && !imageType(file) && (!dest || (isNote(dest) && !isPublicDocument(dest)))) {
            // Only use the source's literal reference, never metadata from a private note.
            const id = `unpublished:${file.replace(/\.md$/i, '').normalize('NFC')}`;
            if (!unpublished.has(id)) unpublished.set(id, { id, title: label, target: dest, unpublished: true });
          }
          const fragment = anchor && `h-${slug(anchor)}`;
          const tail = fragment ? `#${encodeURIComponent(fragment)}` : '';
          const missingHeading = fragment && headings.has(dest) && !headings.get(dest).has(fragment);
          next.push(text(node.value.slice(cursor, match.index)));
          if (dest && embed && imageType(dest)) {
            next.push({ type: 'image', url: assetURL(dest), alt: label, data: { transformed: true } });
          } else if (dest && isNote(dest) && !embed && !missingHeading) {
            if (dest !== id) edges.add(dest);
            next.push({ type: 'link', url: `${documentURL(dest)}${tail}`, children: [text(label)], data: { transformed: true, hProperties: { className: ['wiki-link'] } } });
          } else {
            next.push(unavailable(label));
          }
          cursor = match.index + raw.length;
        }
        if (!cursor) return;
        next.push(text(node.value.slice(cursor)));
        parent.children.splice(i, 1, ...next);
        return i + next.length;
      }
      if (!['image', 'link'].includes(node.type) || node.data?.transformed) return;
      const [file, anchor] = node.url.split('#');
      const dest = file && resolve(id, file, false);
      if (node.type === 'image') {
        if (dest && imageType(dest)) node.url = assetURL(dest);
        else parent.children[i] = text(node.alt ? `［画像: ${node.alt}］` : '［画像なし］');
      } else if (dest && isNote(dest)) {
        edges.add(dest);
        node.url = documentURL(dest) + (anchor ? `#h-${anchor}` : '');
      } else if (dest && imageType(dest)) node.url = assetURL(dest);
      else if (!file && anchor) node.url = `#h-${anchor}`;
      else if (!/^(https?:\/\/|mailto:)/i.test(node.url)) parent.children[i] = text(toString(node));
    });
    doc.unpublishedLinks = [...unpublished.values()];
    return tree;
  }

  for (const doc of docs.values()) {
    const edges = new Set();
    doc.renderTree = transform(structuredClone(doc.tree), doc, edges);
    visit(doc.renderTree, 'image', node => {
      if (!node.url.startsWith('/media/publish/assets/') || /\.(mp4|webm)$/i.test(node.url)) return;
      doc.cover = node.url;
      return 'exit';
    });
    const first = doc.renderTree.children.find(node => node.type !== 'yaml');
    if (first?.type === 'heading' && first.depth === 1) doc.headingId = first.data.hProperties.id;
    links.set(doc.id, edges);
    for (const dest of edges) {
      if (!backlinks.has(dest)) backlinks.set(dest, []);
      backlinks.get(dest).push(doc);
    }
  }
  expandWikiEmbeds(docs, documentURL);
  return { docs, links, backlinks, documentURL };
}

const supported = new Set(['javascript', 'typescript', 'bash', 'json', 'css', 'html', 'python', 'markdown', 'yaml', 'diff']);
const aliases = { js: 'javascript', ts: 'typescript', sh: 'bash', py: 'python', md: 'markdown', yml: 'yaml' };
let highlighter;
function highlight() {
  return async tree => {
    const pending = [];
    visit(tree, 'element', (node, index, parent) => {
      if (node.tagName !== 'pre') return;
      const code = node.children[0];
      const cls = code?.properties?.className?.find(item => item.startsWith('language-'));
      const lang = cls?.slice(9);
      const language = aliases[lang] ?? lang;
      if (!supported.has(language)) return;
      highlighter ??= import('shiki').then(({ createHighlighter }) => createHighlighter({ themes: ['github-light'], langs: [...supported] }));
      pending.push(highlighter.then(instance => {
        const highlighted = instance.codeToHast(toString(code.children).replace(/\n$/, ''), { lang: language, theme: 'github-light' }).children[0];
        highlighted.data = { language };
        parent.children[index] = highlighted;
      }));
    });
    await Promise.all(pending);
  };
}

const element = (tagName, children, properties = {}) => ({ type: 'element', tagName, properties, children });
function readingMarkup() {
  return (tree, file) => {
    // Markdown attachments use the same relative paths as images. Never
    // turn a remote URL or arbitrary HTML into an active media element.
    visit(tree, 'element', node => {
      if (node.tagName !== 'img') return;
      const { src, alt, title } = node.properties;
      if (!/^\/media\/.+\.(mp4|webm)$/i.test(src)) return;
      node.tagName = 'video';
      node.properties = { src, controls: true, preload: 'metadata', playsInline: true, ariaLabel: alt || title || '動画', title };
    });
    if (!file.data.reading) return;
    tree.children = tree.children.map(node => {
      if (node.tagName === 'pre') {
        const lang = node.data?.language ?? node.children[0]?.properties?.className?.find(name => name.startsWith('language-'))?.slice(9) ?? 'code';
        return element('figure', [element('figcaption', [text(lang === 'typescript' ? 'TypeScript' : lang)]), node], { className: ['code-sample'] });
      }
      if (node.tagName === 'blockquote') {
        const first = node.children.find(child => child.type === 'element')?.children?.[0];
        const note = first?.type === 'text' && /^\[!NOTE\](?:\n|$)/i.test(first.value);
        if (note) {
          first.value = first.value.replace(/^\[!NOTE\]\n?/i, '');
          return element('aside', [element('div', [text('補足')], { className: ['note-label'] }), ...node.children], { className: ['article-note'] });
        }
      }
      if (node.tagName !== 'p' || node.children.length !== 1) return node;
      const child = node.children[0];
      if (['img', 'video'].includes(child.tagName) && child.properties.title) {
        const caption = child.properties.title;
        let captionNode = text(caption);
        if (/^https?:\/\/\S+$/i.test(caption)) {
          try {
            const url = new URL(caption);
            if (!url.username && !url.password) captionNode = element('a', [captionNode], { href: url.href });
          } catch { /* An invalid URL is still displayed as plain caption text. */ }
        }
        return element('figure', [child, element('figcaption', [captionNode])], { className: ['article-figure'] });
      }
      if (child.tagName !== 'a' || !/^https?:\/\//i.test(child.properties.href ?? '')) return node;
      let url;
      try { url = new URL(child.properties.href); } catch { return node; }
      return element('a', [element('span', [text('↗')], { className: ['link-thumbnail'], ariaHidden: 'true' }), element('span', [element('span', child.children, { className: ['link-title'] }), element('small', [text(url.hostname)])])], { ...child.properties, className: ['article-link-card'] });
    });
  };
}

const renderer = unified().use(remarkRehype).use(rehypeKatex, { trust: false }).use(highlight).use(readingMarkup).use(rehypeStringify);
export async function renderDocument(doc, { reading = false } = {}) {
  const tree = structuredClone(doc.renderTree);
  if (tree.children[0]?.type === 'yaml') tree.children.shift();
  if (tree.children[0]?.type === 'heading' && tree.children[0].depth === 1) tree.children.shift();
  return renderer.stringify(await renderer.run(tree, { data: { reading } }));
}
