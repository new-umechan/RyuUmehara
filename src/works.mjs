import { toString } from 'mdast-util-to-string';
import { esc } from './render.mjs';

import projects from './content/works.json' with { type: 'json' };

// Figma: Works ｜ 261209 暫定採用 (119:3016)
const tags = ['Web', 'Java', 'Game', '基盤設計'];

export function workCards({ filterable = false, examples, replaced = new Set() } = {}) {
  const heading = filterable ? 'h2' : 'h3';
  const cards = examples ? examples.map(id => projects.find(project => (project.id ?? project.image) === id)).filter(Boolean) : projects.filter(project => !replaced.has(project.id ?? project.image));
  return cards.map(({ image, date, title, tags }, index) => {
    const classes = [!filterable && !examples && 'home-work-card', !image && 'works-text-only'].filter(Boolean);
    const lazy = !filterable || index >= 3 ? ' loading="lazy"' : '';
    const media = image ? `<span class="works-media"><img class="works-photo" src="/static/works/${image}.webp" alt="" width="608" height="456"${lazy}><img class="works-photo works-photo-color" src="/static/works/color/${image}.webp" alt="" width="608" height="456"${lazy}></span>` : '<span class="works-no-image">No Image</span>';
    return `<li${classes.length ? ` class="${classes.join(' ')}"` : ''}${filterable ? ` data-works-tags="${esc(tags.join(' '))}"` : ''}>
${media}<div class="works-caption" data-no-click-ink><time datetime="${date}">${date.replace('-', '.')}</time><${heading}>${esc(title)}</${heading}><p>${tags.map(tag => `<span>#${esc(tag)}</span>`).join('')}</p></div>
</li>`;
  }).join('');
}

// Reuse the published article so the card follows edits in chisen.
const meta = doc => doc.tree.children[0]?.type === 'yaml' ? doc.tree.children[0].value : '';
export const isWork = doc => /^work:[ \t]*true[ \t]*$/m.test(meta(doc));
function detailCard({ doc, href, labels, original }, home = false) {
  const heading = home ? 'h3' : 'h2';
  const paragraphs = doc.renderTree.children.filter(node => node.type === 'paragraph');
  const intro = paragraphs.map(node => toString(node, { includeImageAlt: false, includeHtml: false }).trim()).find(Boolean);
  const image = paragraphs.flatMap(node => node.children).find(node => node.type === 'image' && node.url.startsWith('/media/publish/assets/') && !/\.(mp4|webm)$/i.test(node.url));
  const cover = image ? `<span class="works-media"><img class="works-photo" src="${esc(image.url)}" alt="" width="608" height="456"></span>` : original?.image ? `<span class="works-media"><img class="works-photo" src="/static/works/${original.image}.webp" alt="" width="608" height="456"><img class="works-photo works-photo-color" src="/static/works/color/${original.image}.webp" alt="" width="608" height="456"></span>` : '';
  const date = doc.date?.slice(0,7) || original?.date;
  return `<li${home ? ' class="home-work-card"' : ''} data-works-tags="${esc(labels.join(' '))}"><a class="work-detail" href="${esc(href)}">${cover}<div class="works-caption">${date ? `<time datetime="${date}">${date.replace('-', '.')}</time>` : ''}<${heading}>${esc(doc.title)} ↗</${heading}>${intro && !home ? `<p>${esc(intro)}</p>` : ''}<p>${labels.map(label => `<span>#${esc(label)}</span>`).join('')}</p></div></a></li>`;
}

function portfolioCards(works, home = false) {
  const replaced = new Set();
  const cards = works.map(({ doc, href }) => {
    const original = projects.find(p => href === `/${p.id ?? p.image}/`);
    if (original) replaced.add(original.id ?? original.image);
    const custom = meta(doc).match(/^workTags:[ \t]*([^\r\n]+)/m)?.[1]?.trim();
    const labels = custom ? custom.split(/\s+/) : original?.tags ?? [];
    return { doc, href, labels, original };
  });
  return {
    cards,
    html: cards.map(card => detailCard(card, home)).join('') + workCards({ filterable: !home, replaced }),
  };
}

export const homeCards = works => portfolioCards(works, true).html;

export function worksContent(portfolioUrl, works = []) {
  const { cards, html } = portfolioCards(works);
  let portfolio;
  try {
    const url = new URL(portfolioUrl);
    if (url.protocol === 'https:' && !url.username && !url.password) portfolio = url.href;
  } catch { /* The portfolio is optional. */ }
  const filters = [...new Set(['', ...tags, ...cards.flatMap(card => card.labels)])].map(tag => `<button type="button" data-works-filter="${esc(tag)}" aria-controls="works-grid" aria-pressed="${!tag}"><span>${tag ? '#' + esc(tag) : 'すべて'}</span></button>`).join('');
  return `<div class="works-page" data-works>
<div class="page-title"><h1>Works</h1></div>
<div class="works-filters" role="group" aria-label="作品の絞り込み" data-no-click-ink hidden>${filters}</div>
<p class="works-status" role="status"></p>
<ul class="works-grid" id="works-grid" role="list" data-work-frames>${html}</ul>
${portfolio ? `<p class="works-portfolio"><a href="${esc(portfolio)}">作品サイトを見る ›</a></p>` : ''}
</div>`;
}
