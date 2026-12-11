const share = document.querySelector('[data-share]');
const status = document.querySelector('[data-share-status]');
const reading = document.querySelector('.article-layout');
const guide = reading.querySelector('.article-guide');
const cover = reading.querySelector('.article-cover');
const title = cover.querySelector('.doc-title > span');
const positionCover = () => {
  // Keep the reading cover dimensions while the local editor replaces the title.
  if (title.closest('[hidden]')) return;
  const lines = [...title.getClientRects()].filter(rect => rect.width > 0);
  const lineCount = new Set(lines.map(rect => rect.top)).size;
  cover.dataset.titleLines = String(lineCount);
  const width = lines[0]?.width ?? 0;
  const short = lineCount === 1 && width <= cover.clientWidth * .62;
  cover.toggleAttribute('data-short-title', short);
  if (short) cover.style.setProperty('--cover-title-width', `${width}px`);
};
new ResizeObserver(positionCover).observe(cover);
document.fonts.ready.then(positionCover);
positionCover();
const small = matchMedia('(max-width: 56rem)');
if (guide) {
  const update = () => { guide.open = !small.matches; };
  if (small.matches) update();
  small.addEventListener('change', update);
  const article = reading.querySelector('.reading');
  const summary = guide.querySelector('summary');
  const content = guide.querySelector('.guide-content');
  let slide, arrow, exit;
  const options = { duration: 420, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' };
  summary.addEventListener('click', event => {
    if (event.defaultPrevented) return;
    event.preventDefault();
    const before = article.getBoundingClientRect();
    const beforeArrow = summary.getBoundingClientRect();
    slide?.cancel();
    arrow?.cancel();
    exit?.remove();
    if (guide.open && !small.matches) {
      const { left, top, width } = content.getBoundingClientRect();
      const overlay = document.createElement('div');
      overlay.className = 'guide-exit-overlay';
      overlay.inert = true;
      overlay.setAttribute('aria-hidden', 'true');
      const picture = content.cloneNode(true);
      picture.classList.add('article-guide', 'guide-exit');
      Object.assign(picture.style, { left: `${left}px`, top: `${top}px`, width: `${width}px` });
      overlay.append(picture);
      document.body.append(overlay);
      exit = overlay;
      picture.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(104px)' }], options)
        .finished.then(() => overlay.remove(), () => overlay.remove());
    }
    guide.open = !guide.open;
    const move = (el, previous) => {
      const after = el.getBoundingClientRect();
      const x = previous.left - after.left, y = previous.top - after.top;
      if (x || y) return el.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], options);
    };
    slide = move(article, before);
    arrow = move(summary, beforeArrow);
  });
}

const toc = [...(guide?.querySelectorAll('nav a[href^="#"]') ?? [])];
if (toc.length) {
  const body = reading.querySelector('#reading-body');
  const rendered = toc.map(link => document.getElementById(decodeURIComponent(link.hash.slice(1))));
  const editorTargets = () => {
    const editor = body.querySelector('#editor:not([hidden]) .ProseMirror');
    return editor ? [...editor.querySelectorAll(':scope > :is(h1,h2,h3,h4)')] : null;
  };
  let frame = 0;
  function updateLocation() {
    frame = 0;
    // The live editor uses its own outline; these saved anchors are detached.
    if (!toc[0].isConnected) return;
    const targets = editorTargets() ?? rendered;
    const threshold = Math.min(160, innerHeight * .25);
    let current = -1;
    for (const [index, heading] of targets.entries()) {
      if (heading?.getClientRects().length && heading.getBoundingClientRect().top <= threshold) current = index;
    }
    if (current >= 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 1) current = targets.length - 1;
    toc.forEach((link, index) => {
      if (index === current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  const scheduleLocation = () => { if (!frame) frame = requestAnimationFrame(updateLocation); };
  addEventListener('scroll', scheduleLocation, { passive: true });
  addEventListener('resize', scheduleLocation);
  new ResizeObserver(scheduleLocation).observe(body);
  new MutationObserver(scheduleLocation).observe(body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  for (const [index, link] of toc.entries()) link.addEventListener('click', event => {
    const heading = editorTargets()?.[index];
    if (!heading) return;
    event.preventDefault();
    heading.scrollIntoView({ block: 'start' });
    scheduleLocation();
  });
  scheduleLocation();
}

const discussion = document.querySelector('[data-discussion-term]');
const control = discussion?.querySelector('[data-discussion-toggle]');
const panel = discussion?.querySelector('#article-discussion-panel');
function setDiscussionOpen(open) {
  panel.hidden = !open;
  control.setAttribute('aria-expanded', String(open));
}
control?.addEventListener('click', () => setDiscussionOpen(panel.hidden));
// Local previews must not open, or create, live GitHub Discussions.
if (discussion && location.origin === 'https://new-umechan.github.io' &&
    location.pathname.startsWith('/RyuUmehara/')) {
  const repo = 'new-umechan/RyuUmehara';
  const giscus = 'https://giscus.app';
  const count = discussion.querySelector('[data-heart-count]');
  const feedback = discussion.querySelector('[data-discussion-status]');
  feedback.textContent = 'リアクションを読み込んでいます。';
  let started = false;
  addEventListener('message', event => {
    if (event.origin !== giscus) return;
    const iframe = discussion.querySelector('iframe.giscus-frame');
    if (!iframe || event.source !== iframe.contentWindow) return;
    const data = event.data?.giscus?.discussion;
    if (data?.repository?.nameWithOwner !== repo) return;
    const heart = data.reactions?.HEART;
    if (!Number.isSafeInteger(heart?.count) || heart.count < 0) return;
    count.textContent = String(heart.count);
    control.setAttribute('aria-label', `ハート ${heart.count} 件。リアクションを開閉`);
    control.toggleAttribute('data-reacted', heart.viewerHasReacted === true);
  });
  function loadDiscussion() {
    if (started) return;
    started = true;
    observer.disconnect();
    const client = document.createElement('script');
    client.src = `${giscus}/client.js`;
    client.async = true;
    client.crossOrigin = 'anonymous';
    Object.assign(client.dataset, {
      repo,
      repoId: 'R_kgDOWO7_-w',
      category: 'Announcements',
      categoryId: 'DIC_kwDOWO7_-84DNPAq',
      mapping: 'specific',
      term: discussion.dataset.discussionTerm,
      strict: '1',
      reactionsEnabled: '1',
      emitMetadata: '1',
      inputPosition: 'bottom',
      theme: 'noborder_light',
      lang: 'ja',
    });
    client.addEventListener('load', () => { feedback.hidden = true; });
    client.addEventListener('error', () => {
      feedback.textContent = 'リアクションを読み込めませんでした。';
    });
    panel.append(client);
  }
  // Fetch the count as the article footer approaches, even while it is closed.
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) loadDiscussion();
  }, { rootMargin: '250px' });
  observer.observe(discussion);
  control.addEventListener('click', loadDiscussion);
  if (new URLSearchParams(location.search).has('giscus')) {
    setDiscussionOpen(true);
    loadDiscussion();
  }
}
share?.addEventListener('click', async () => {
  const url = location.href.split('#')[0];
  try {
    if (navigator.share) await navigator.share({ title: document.querySelector('.doc-title').textContent, url });
    else {
      await navigator.clipboard.writeText(url);
      status.textContent = 'リンクをコピーしました';
    }
  } catch (error) {
    if (error.name !== 'AbortError') status.textContent = 'アドレスバーからリンクをコピーしてください';
  }
});
