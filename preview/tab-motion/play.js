import { tabOutlineBox } from '/static/tab-selection.js';

const pages = { thoughts: ['Thoughts', '/articles/'], works: ['Works', '/works/'] };
const modes = {
  current: 'A：枠はすぐ切り替わります。',
  slide: 'B：1つの枠と罫線の切れ目が一緒に滑ります。',
  stretch: 'B2：進行方向の端が先に動き、反対の端が追いつきます。',
  settle: 'B3：枠が着地点をわずかに通り過ぎてから戻ります。',
  shallow: 'B3a：B3と同じ時間で、行き過ぎを小さくします。',
  double: 'B3b：一度行き過ぎてから手前まで戻り、最後にそっと着地します。',
  handoff: 'C：古い枠が薄れながら、新しい枠が浮かびます。',
};
const frame = document.querySelector('.lab-frame');
const hint = document.querySelector('.lab-hint');
const original = document.querySelector('.lab-original');
const demo = document.querySelector('[data-demo]');
const replay = document.querySelector('[data-replay]');
const slow = document.querySelector('[data-slow]');
const pageButtons = [...document.querySelectorAll('[data-page]')];
const modeButtons = [...document.querySelectorAll('[data-mode]')];
let page = 'thoughts';
let mode = 'settle';
let specimen;

function updateToolbar() {
  demo.disabled = replay.disabled = !specimen?.canDemo();
  const instruction = !specimen ? '読み込み中…' : !specimen.hasTabs ? (page === 'thoughts'
    ? '記事がありません。公開用スナップショットでビルドしてください。' : 'Worksを読み込めませんでした。')
    : page === 'works' ? '上のタグをクリックして絞り込みます。'
    : specimen.wide.matches ? '左の行にカーソルを重ねるか、Tabキーで移動します。' : 'Thoughtsの左側の枠はデスクトップ幅（768px超）で表示されます。';
  hint.textContent = `${instruction} ${modes[mode]}`;
}
function loadPage(next) {
  specimen?.destroy();
  specimen = undefined;
  page = next;
  const [name, url] = pages[page];
  pageButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.page === page)));
  frame.title = `${name}の実寸プレビュー`;
  original.href = url;
  frame.src = url;
  updateToolbar();
}
for (const button of pageButtons) button.onclick = () => {
  if (page !== button.dataset.page) loadPage(button.dataset.page);
};
for (const button of modeButtons) button.onclick = () => {
  if (mode === button.dataset.mode) return;
  mode = button.dataset.mode;
  modeButtons.forEach(option => option.setAttribute('aria-pressed', String(option === button)));
  specimen?.reset?.();
  updateToolbar();
};
slow.onchange = () => specimen?.setSpeed?.();
demo.onclick = () => specimen?.advance?.();
replay.onclick = () => specimen?.replay?.();

frame.addEventListener('load', () => {
  const doc = frame.contentDocument;
  if (!doc || doc.location.pathname !== pages[page][1]) return;
  specimen?.destroy();
  specimen = mount(doc, page === 'works');
  updateToolbar();
});
loadPage(page);

function mount(doc, works) {
  const win = doc.defaultView;
  const root = doc.documentElement;
  const wide = win.matchMedia('(width > 48rem)');
  const group = doc.querySelector(works ? '.works-filters' : '.blog-entries');
  const tabs = [...(group?.querySelectorAll(works ? '[data-works-filter]' : '[data-blog-entry]') ?? [])];
  const selected = () => group?.querySelector(works ? '[aria-pressed="true"]' : '.is-active');
  const visible = () => tabs.length > 0 && (works || wide.matches);
  const canDemo = () => visible() && tabs.length > 1;
  const speed = () => slow.checked ? 3 : 1;
  let last, outline, previousDemo, demoTimer;

  for (const link of doc.querySelectorAll('a[href^="/"]')) {
    link.setAttribute('target', '_blank');
    link.setAttribute('rel', 'noopener');
  }
  if (!tabs.length) return { wide, hasTabs: false, canDemo, destroy() {} };

  const style = doc.createElement('link');
  style.rel = 'stylesheet';
  style.href = '/_preview/tab-motion/style.css';
  doc.head.append(style);

  function setSpeed() {
    const duration = mode === 'settle' ? 'var(--tab-settle-time)' : `${({ stretch: 215, shallow: 300, double: 340 }[mode] ?? 250)}ms`;
    root.style.setProperty('--tab-time', `calc(${duration} * ${speed()})`);
    root.style.setProperty('--tab-tail-time', `${310 * speed()}ms`);
  }
  function makeOutline() {
    const element = doc.createElement(works ? 'span' : 'li');
    element.className = 'tab-selection-outline tab-lab-outline';
    element.setAttribute('aria-hidden', 'true');
    group.append(element);
    return element;
  }
  function place(element, tab) {
    const { left, right, top, bottom, inset } = tabOutlineBox(group, tab, works);
    if (mode === 'stretch' && element.style.inset) {
      const current = element.getBoundingClientRect();
      // Retarget from the visible position, including on mid-flight reversals.
      element.dataset.tail = works
        ? (left + right >= current.left + current.right ? 'left' : 'right')
        : (top + bottom >= current.top + current.bottom ? 'top' : 'bottom');
    }
    element.style.inset = inset;
  }
  function fade(element, to, removeAfter = false) {
    const from = win.getComputedStyle(element).opacity;
    element.getAnimations().forEach(animation => animation.cancel());
    element.style.opacity = to;
    const animation = element.animate([{ opacity: from }, { opacity: to }], {
      duration: (to ? 200 : 150) * speed(), easing: 'ease-out',
    });
    if (removeAfter) animation.onfinish = () => element.remove();
  }
  function sync(snap = false) {
    if (!visible() || mode === 'current') return;
    const tab = selected();
    if (!snap && tab === last) return;
    if (mode !== 'handoff') {
      if (tab && !outline) {
        outline = makeOutline();
        // Get a starting position before fading in the newly placed outline.
        place(outline, tab);
        outline.getBoundingClientRect();
      }
      if (outline) {
        outline.toggleAttribute('data-snap', snap);
        if (tab) place(outline, tab);
        outline.style.opacity = tab ? 1 : 0;
        if (snap) {
          outline.getBoundingClientRect();
          outline.removeAttribute('data-snap');
        }
      }
    } else if (snap && tab === last && outline && tab) {
      place(outline, tab);
    } else {
      if (outline) fade(outline, 0, true);
      outline = tab ? makeOutline() : undefined;
      if (outline) {
        place(outline, tab);
        if (snap) outline.style.opacity = 1;
        else fade(outline, 1);
      }
    }
    last = tab;
  }
  function reset() {
    clearTimeout(demoTimer);
    group.querySelectorAll('.tab-lab-outline').forEach(element => element.remove());
    outline = last = undefined;
    root.dataset.tabLab = mode;
    setSpeed();
    sync(true);
  }
  function point(tab, event) {
    tab?.dispatchEvent(new win.PointerEvent(event, { pointerType: 'mouse' }));
  }
  function move(next) {
    if (works) next.click();
    else {
      point(previousDemo, 'pointerleave');
      point(next, 'pointerenter');
      previousDemo = next;
    }
  }
  function playFromStart(destination) {
    tabs[0].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    move(tabs[0]);
    sync(true);
    demoTimer = setTimeout(() => move(destination), 130);
  }
  function advance() {
    if (!canDemo()) return;
    clearTimeout(demoTimer);
    const index = tabs.indexOf(selected());
    if (index === -1) playFromStart(tabs[1]);
    else move(tabs[(index + 1) % tabs.length]);
  }
  function replay() {
    if (!canDemo()) return;
    clearTimeout(demoTimer);
    playFromStart(tabs[2] ?? tabs[1]);
  }
  // Read the production selection after the page's own click/hover handlers run.
  const observer = new MutationObserver(() => sync());
  for (const tab of tabs) observer.observe(tab, { attributes: true, attributeFilter: [works ? 'aria-pressed' : 'class'] });
  const resize = new ResizeObserver(() => sync(true));
  resize.observe(group);
  for (const tab of tabs) resize.observe(tab);
  const breakpoint = () => { reset(); updateToolbar(); };
  wide.addEventListener('change', breakpoint);
  reset();
  return {
    hasTabs: true, wide, canDemo, setSpeed, advance, replay, reset,
    destroy() {
      clearTimeout(demoTimer);
      observer.disconnect();
      resize.disconnect();
      wide.removeEventListener('change', breakpoint);
    },
  };
}
