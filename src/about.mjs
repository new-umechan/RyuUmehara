import { esc } from './render.mjs';
import { workCards } from './works.mjs';

const paragraphs = value => typeof value === 'string'
  ? value.trim().split(/\n\s*\n/).filter(Boolean).map(part => `<p>${esc(part)}</p>`).join('')
  : '';

export function aboutContent(site) {
  const { profile, site: description, history, activities, worksIntro } = site.about ?? {};
  const section = (title, body) => body ? `<section class="about-section"><h2>${title}</h2>${body}</section>` : '';
  const timeline = Array.isArray(activities) && activities.length
    ? `<dl class="about-timeline">${activities.map(({ year, entries }) => `<div><dt>${esc(year)}</dt>${entries.map(entry => `<dd>${esc(entry)}</dd>`).join('')}</div>`).join('')}</dl>`
    : paragraphs(history);
  const cards = workCards({ examples: ['recorder-study', 'synapse'] });
  return `<div class="about-page"><div class="page-title"><h1>About</h1></div>
<div data-no-click-ink><div class="about-intro"><div class="about-images"><img class="about-portrait" src="/static/about-portrait.webp" alt="Ryu Umehara" width="224" height="222" fetchpriority="high"><img class="about-micrographic" src="/static/about-title-graphic.svg" alt="" width="450" height="250" fetchpriority="low"></div><div class="about-profile"><h2>${esc(site.title)}</h2>${paragraphs(profile)}</div></div>
${section('活動', timeline)}${section('このサイトについて', paragraphs(description))}
<section class="about-works" aria-label="作例">${paragraphs(worksIntro)}
<ul class="about-work-examples" role="list" data-work-frames>${cards}</ul>
<a class="about-works-more" href="/works/" aria-label="More — 作品一覧"><span class="about-more-label">More<span class="about-more-arrow" aria-hidden="true">→</span></span></a>
</section>
</div></div>`;
}
