import { docURL, isPublicDocument } from './public-paths.mjs';
import { esc, renderDocument } from './render.mjs';
import { guide, reactions, socialLinks } from './reading-ui.mjs';
import { homeHero } from './home-scroll.mjs';
import { isWork, worksContent } from './works.mjs';
import { menu, writing } from './navigation.mjs';
import { thoughtsContent } from './thoughts.mjs';
import { homeContent } from './home-content.mjs';
import { aboutContent } from './about.mjs';

const sorted = docs => [...docs].sort((a, b) => a.title.localeCompare(b.title, 'ja'));
const collection = library => sorted(library.docs.values()).filter(doc => isPublicDocument(doc.id));

function layout(title, current, body, local, modules = [], math = false, { assetBase = '/static', scripts = [], styles = [], navigation = menu, favicon = 'ru.svg' } = {}) {
  const home = current === '/' && title === 'Home';
  const hero = home ? homeHero({ title: local.title === 'Ryu Umehara' ? 'Ryu<br>Umehara' : esc(local.title) }) : '';
  const headerTag = home ? 'div' : 'header';
  const header = `<${headerTag} class="shell site-header${home ? ' home-mobile-header' : ''}"><a class="brand" href="/" aria-label="${esc(local.title)} — ホーム"><span class="site-ru-mask" aria-hidden="true"></span>${home ? '<span class="home-mobile-ru-flight" aria-hidden="true"></span>' : ''}</a>
<nav aria-label="メイン" data-no-click-ink>${navigation.map(([url, name]) => `<a href="${url}"${current === url ? ' aria-current="page"' : ''}><span data-nav-label>${name}</span></a>`).join('')}</nav></${headerTag}>`;
  const top = home ? `<header class="home-top">${hero}${header}</header>` : header;
  // Start loading the reading fonts before CSS font matching.
  const preload = current === '/articles/' ? ['zen-kaku-gothic-new-latin-regular.woff2', 'zen-kaku-gothic-new-regular.woff2']
    .map(file => `<link rel="preload" as="font" type="font/woff2" crossorigin href="${esc(assetBase)}/${file}">`).join('') : '';
  return `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title === 'Home' ? local.title : `${title} — ${local.title}`)}</title>${preload}<link rel="icon" type="image/svg+xml" href="${esc(assetBase)}/${esc(favicon)}"><link rel="stylesheet" href="${esc(assetBase)}/site.css">${math ? `<link rel="stylesheet" href="${esc(assetBase)}/katex.css">` : ''}
${home ? '<link rel="stylesheet" href="/static/home-scroll.css">' : ''}${styles.map(url => `<link rel="stylesheet" href="${esc(url)}">`).join('')}${[...modules, 'ru-hover', 'click-ink'].map(module => `${assetBase}/${module}.js`).concat(scripts).map(url => `<script type="module" src="${esc(url)}"></script>`).join('')}
</head><body${home ? ' class="scroll-lab site-home" data-handoff="figma"' : ''}><a class="skip" href="#main">本文へ</a>${top}
<main class="shell" id="main">${body}</main><footer class="shell site-footer"><span>(c)${new Date().getFullYear()} ${esc(local.title === 'Ryu Umehara' ? 'umehara' : local.title)}</span><div class="footer-links">${socialLinks(local.social)}</div></footer></body></html>`;
}

function list(docs, documentURL, empty = 'まだありません。') {
  return docs.length ? `<ul class="entry-list">${docs.map(doc => `<li><a href="${documentURL(doc.id)}">${esc(doc.title)} <span aria-hidden="true">↗</span></a></li>`).join('')}</ul>` : `<p class="muted">${empty}</p>`;
}

export function writingPage(library, local, options = {}) {
  const { authoring } = options;
  // Only the local adapter opts into drafts and supplies editable-document rules.
  // Change the display title, not the underlying document, to mark drafts in
  // the list, quick previews, and connection graph.
  const docs = authoring?.documents ? sorted(authoring.documents) : authoring
    ? sorted(library.docs.values()).flatMap(doc => {
      if (authoring.isDraft?.(doc.id)) return [{ ...doc, title: `下書き · ${doc.title}` }];
      return isPublicDocument(doc.id) ? [doc] : [];
    })
    : collection(library).filter(doc => !isWork(doc));
  const title = authoring?.works ? 'Works' : writing;
  return layout(title, authoring?.works ? '/works/' : '/articles/', `<div class="page-title blog-title"><h1>${title}</h1>${authoring?.tools ?? '<p>僕はなかなかのメモ魔ですが、<br>その一部をお見せします。</p>'}</div>${thoughtsContent(docs, library.links, authoring?.rowActions, library.documentURL, authoring?.list)}`, local, ['blog', 'force-graph'], false, options);
}

export function publishReviewPage(body, local, options = {}) {
  return layout('公開を確認', '/publish/', `<div class="page-title blog-title"><h1>公開を確認</h1><p><a href="/articles/">記事一覧に戻る</a></p></div>${body}`, local, [], false, options);
}

export const pagePaths = ['/', '/articles/', '/notes/', '/graph/', '/works/', '/about/'];
export function page(url, library, local) {
  const works = () => collection(library).filter(isWork).map(doc => ({ doc, href: library.documentURL(doc.id) }));
  if (url === '/') return layout('Home', url, homeContent(collection(library).filter(doc => !isWork(doc)), library.documentURL, works()), local, ['home-motion', 'home-works', 'work-frames']);
  if (url === '/articles/' || url === '/notes/') return writingPage(library, local);
  if (url === '/works/') return layout('Works', url, worksContent(local.works, works()), local, ['works', 'work-frames']);
  if (url === '/about/') return layout('About', url, aboutContent(local), local, ['work-frames']);
  if (url === '/graph/') return layout('Graph', url, `<div class="page-title"><h1>Graph</h1></div>${graph(library)}`, local, ['force-graph']);
}

function graph(library) {
  const { documentURL = docURL } = library;
  const docs = collection(library);
  if (!docs.length) return '<p class="muted">まだ記事・公開メモがありません。</p>';
  const positions = new Map(docs.map((doc, i) => {
    const angle = (Math.PI * 2 / docs.length) * i - Math.PI / 2;
    const radius = docs.length < 2 ? 0 : 130;
    return [doc.id, [Math.round(350 + radius * Math.cos(angle)), Math.round(165 + radius * Math.sin(angle))]];
  }));
  const indices = new Map(docs.map((doc, i) => [doc.id, i]));
  const lines = [];
  const seen = new Set();
  for (const [id, [x, y]] of positions) for (const target of library.links.get(id)) {
    if (!positions.has(target)) continue;
    const a = indices.get(id), b = indices.get(target);
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    if (a === b || seen.has(key)) continue;
    seen.add(key);
    const [tx, ty] = positions.get(target);
    lines.push(`<line data-edge="${a} ${b}" x1="${x}" y1="${y}" x2="${tx}" y2="${ty}"/>`);
  }
  return `<div class="graph-stage"><p class="graph-hint">点をつかんで動かすか、「組み直す」で配置を変えられます。</p><div class="graph-controls" aria-label="グラフの拡大・縮小"><button type="button" data-graph-zoom="1.25" aria-label="拡大">＋</button><button type="button" data-graph-zoom="0.8" aria-label="縮小">−</button><button type="button" data-graph-zoom="reset">倍率を戻す</button><button type="button" data-graph-reflow>組み直す</button></div><svg class="graph" data-force-graph viewBox="0 0 700 330" role="group" aria-label="公開ページのつながり">${lines.join('')}${docs.map(doc => {
    const [x, y] = positions.get(doc.id);
    return `<a data-node href="${documentURL(doc.id)}" aria-label="${esc(doc.title)}"><circle cx="${x}" cy="${y}" r="8"/><text x="${x + 12}" y="${y + 4}">${esc([...doc.title].slice(0, 16).join(''))}</text></a>`;
  }).join('')}</svg></div>${list(docs, documentURL)}`;
}

export async function documentPage(doc, library, local, options = {}) {
  const { assetBase = '/static', authoring } = options;
  const contents = await renderDocument(doc, { reading: true });
  const date = doc.date ? `<time class="article-cover-date" datetime="${doc.date}">${doc.date.replaceAll('-', '.')}</time>` : '';
  const meta = date || authoring ? `<div class="article-cover-meta"><div>${date}${authoring?.dateEditor ?? ''}</div>${authoring?.tools ?? ''}</div>` : '';
  return layout(doc.title, isWork(doc) ? '/works/' : '/articles/', `<div class="article-layout">${guide(doc, library, authoring?.isDraft)}<article class="reading"${authoring ? ' data-authoring' : ''}>
<header class="article-cover"><img class="article-cover-art" src="${esc(assetBase)}/article-interference.svg" alt="" width="446" height="233"><h1 class="doc-title"${doc.headingId ? ` id="${esc(doc.headingId)}"` : ''}><span>${esc(doc.title)}</span></h1>${authoring?.titleEditor ?? ''}${meta}</header>
<div id="reading-body"${authoring ? '' : ' class="prose"'} data-no-click-ink>${authoring ? `${authoring.notes ?? ''}<div class="prose" data-reading-content>${contents}</div>${authoring.editor}` : contents}</div>
${authoring ? '' : reactions(doc)}</article></div>`, local, ['reading', 'force-graph'], contents.includes('class="katex'), options);
}