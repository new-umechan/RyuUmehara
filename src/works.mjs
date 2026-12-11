import { esc } from './render.mjs';

import projects from './content/works.json' with { type: 'json' };

// Figma: Works ｜ 261209 暫定採用 (119:3016)
const tags = ['Web', 'Java', 'Game', '基盤設計'];

export function workCards({ filterable = false, examples } = {}) {
  const heading = filterable ? 'h2' : 'h3';
  const cards = examples ? examples.map(id => projects.find(project => (project.id ?? project.image) === id)).filter(Boolean) : projects;
  return cards.map(({ image, date, title, tags }, index) => {
    const classes = [!filterable && !examples && 'home-work-card', !image && 'works-text-only'].filter(Boolean);
    const lazy = !filterable || index >= 3 ? ' loading="lazy"' : '';
    const media = image ? `<span class="works-media"><img class="works-photo" src="/static/works/${image}.webp" alt="" width="608" height="456"${lazy}><img class="works-photo works-photo-color" src="/static/works/color/${image}.webp" alt="" width="608" height="456"${lazy}></span>` : '<span class="works-no-image">No Image</span>';
    return `<li${classes.length ? ` class="${classes.join(' ')}"` : ''}${filterable ? ` data-works-tags="${esc(tags.join(' '))}"` : ''}>
${media}<div class="works-caption" data-no-click-ink><time datetime="${date}">${date.replace('-', '.')}</time><${heading}>${esc(title)}</${heading}><p>${tags.map(tag => `<span>#${esc(tag)}</span>`).join('')}</p></div>
</li>`;
  }).join('');
}

export function worksContent(portfolioUrl) {
  let portfolio;
  try {
    const url = new URL(portfolioUrl);
    if (url.protocol === 'https:' && !url.username && !url.password) portfolio = url.href;
  } catch { /* The portfolio is optional. */ }
  const filters = ['', ...tags].map(tag => `<button type="button" data-works-filter="${esc(tag)}" aria-controls="works-grid" aria-pressed="${!tag}"><span>${tag ? '#' + esc(tag) : 'すべて'}</span></button>`).join('');
  return `<div class="works-page" data-works>
<div class="page-title"><h1>Works</h1></div>
<div class="works-filters" role="group" aria-label="作品の絞り込み" data-no-click-ink hidden>${filters}</div>
<p class="works-status" role="status"></p>
<ul class="works-grid" id="works-grid" role="list" data-work-frames>${workCards({ filterable: true })}</ul>
${portfolio ? `<p class="works-portfolio"><a href="${esc(portfolio)}">作品サイトを見る ›</a></p>` : ''}
</div>`;
}
