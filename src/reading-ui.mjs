import { toString } from 'mdast-util-to-string';
import { esc } from './render.mjs';
import { isPublicDocument as editable } from './public-paths.mjs';
import { connectionGraph } from './connection-graph.mjs';

export const reactions = doc => `<div data-discussion-term="${esc(doc.id)}" data-no-click-ink>
<div class="article-reactions"><button type="button" data-discussion-toggle aria-controls="article-discussion-panel" aria-expanded="false" aria-label="ハートのリアクションを開閉"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20S4 15 4 9a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11Z"/></svg><span data-heart-count>—</span></button>
<button type="button" data-share aria-label="記事を共有"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m-4 4 4-4 4 4M6 11H4v10h16V11h-2"/></svg></button><span data-share-status aria-live="polite"></span></div>
<div class="article-discussion" id="article-discussion-panel" hidden><p role="status" data-discussion-status>リアクションは公開サイトで利用できます。</p><div class="giscus"></div></div></div>`;

const socials = {
  GitHub: ['github.com', 'M12 .75a11.25 11.25 0 0 0-3.56 21.92c.56.1.77-.24.77-.54v-2.1c-3.13.68-3.79-1.33-3.79-1.33-.51-1.3-1.25-1.65-1.25-1.65-1.02-.7.08-.69.08-.69 1.13.08 1.72 1.16 1.72 1.16 1 .72 2.56.51 3.2.39.1-.73.39-1.23.71-1.51-2.5-.29-5.13-1.25-5.13-5.57 0-1.23.44-2.23 1.16-3.02-.12-.28-.5-1.43.11-2.98 0 0 .94-.3 3.09 1.15a10.76 10.76 0 0 1 5.63 0c2.15-1.45 3.09-1.15 3.09-1.15.61 1.55.23 2.7.11 2.98.72.79 1.16 1.79 1.16 3.02 0 4.33-2.64 5.28-5.15 5.56.4.35.76 1.04.76 2.1v3.64c0 .3.2.65.77.54A11.25 11.25 0 0 0 12 .75Z'],
  X: ['x.com', 'M18.9 2H22l-6.8 7.8L23.2 22h-6.3L12 14.6 5.5 22H2.3l8.2-9.4L.8 2h6.5l5.2 6.9L18.9 2Zm-1.1 18h1.7L6.3 3.9H4.4L17.8 20Z'],
  Zenn: ['zenn.dev', 'M.264 23.771h4.984c.264 0 .498-.147.645-.352L19.614.874c.176-.293-.029-.645-.381-.645h-4.72c-.235 0-.44.117-.557.323L.03 23.361c-.088.176.029.41.234.41zM17.445 23.419l6.479-10.408c.205-.323-.029-.733-.41-.733h-4.691c-.176 0-.352.088-.44.235l-6.655 10.643c-.176.264.029.616.352.616h4.779c.234-.001.468-.118.586-.353z'],
};
export function socialLinks(settings) {
  return Object.entries(socials).map(([name, [host, path]]) => {
    const mark = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
    const value = settings?.[name.toLowerCase()];
    let url;
    if (typeof value === 'string') {
      try { url = new URL(value); } catch { /* Keep the mark without a link. */ }
    }
    if (url?.protocol === 'https:' && url.hostname === host && !url.username && !url.password) {
      return `<a class="footer-social" href="${esc(url.href)}" aria-label="${name}">${mark}</a>`;
    }
    return `<span class="footer-social" aria-hidden="true">${mark}</span>`;
  }).join('');
}

export function guide(doc, library) {
  const related = [...new Set([...(library.links.get(doc.id) ?? []), ...(library.backlinks.get(doc.id) ?? []).map(d => d.id)])]
    .filter(id => id !== doc.id && editable(id) && library.docs.has(id)).slice(0, 5);
  const visible = [...related.map(id => library.docs.get(id)), ...doc.unpublishedLinks.filter(link => !related.includes(link.target))];
  const graph = connectionGraph([doc, ...visible], visible.map((_, i) => [0, i + 1]), { current: doc.id, documentURL: library.documentURL });
  const headings = doc.renderTree.children.filter(n => n.type === 'heading' && n.depth <= 4 && n.data.hProperties.id !== doc.headingId);
  const toc = headings.length ? `<nav aria-label="目次"><ol>${headings.map(n => `<li class="toc-level-${n.depth}"><a href="#${esc(n.data.hProperties.id)}">${esc(toString(n))}</a></li>`).join('')}</ol></nav>` : '';
  return `<details class="article-guide" open><summary aria-label="右欄を開閉"></summary><div class="guide-content">${graph}${toc}</div></details>`;
}
