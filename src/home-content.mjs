import { writing } from './navigation.mjs';
import { docURL } from './public-paths.mjs';
import { esc } from './render.mjs';
import { homeCards } from './works.mjs';

const chevron = `<svg aria-hidden="true" viewBox="0 0 13 25" width="13" height="25" fill="none"><path d="m1 1 11 11.5L1 24" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export function homeContent(documents, documentURL = docURL, works = []) {
  // HOME H4 + Thoughts D3 (119:7811). Use the public snapshot, not Figma's example articles.
  const recent = [...documents].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')).slice(0, 3);
  const entries = recent.map(doc => `<li><a href="${documentURL(doc.id)}">${doc.date ? `<time datetime="${doc.date}">${doc.date.replaceAll('-', '.')}</time>` : ''}<span>${esc(doc.title)}</span></a></li>`).join('');
  const curve = `<svg class="home-update-curve" viewBox="0 0 992 20" preserveAspectRatio="none" aria-hidden="true"><path d="M9 0c121 0 217 17 326 19 M353 19c120 0 205-15 326-18 M697 1c126 0 200 5 295 5" fill="none" stroke="currentColor" vector-effect="non-scaling-stroke"/></svg>`;
  return `<div class="home-sections">
<section class="home-works works-page" aria-labelledby="home-works-title">
<h2 class="home-works-heading" id="home-works-title"><a href="/works/">Works</a></h2>
<div class="home-work-scroll" id="home-work-scroller" tabindex="0" role="region" aria-label="作品のプレビュー"><ul role="list" data-work-frames>${homeCards(works)}<li class="home-work-more"><a href="/works/" aria-label="Works一覧を見る"><span>more</span>${chevron}</a></li></ul></div>
</section>
<section class="home-writing" aria-labelledby="home-thoughts-title">
<h2 id="home-thoughts-title"><a class="home-writing-heading" href="/articles/"><span>${writing}</span>${chevron}</a></h2>
${recent.length ? `<div class="home-updates">${curve}<ul role="list">${entries}</ul></div>` : '<p class="muted">公開記事はまだありません。</p>'}
</section></div>`;
}
