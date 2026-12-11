const modes = [
  ['A', '左から右へ', '左端を起点に、右へ一本の線を引く。'],
  ['B', '中央から左右へ', '文字の中央を起点に、左右へ広がる。'],
  ['C', 'カーソルの位置から（採用）', '文字に入った位置を起点に、左右へ広がる。'],
  ['D', '両端から中央へ', '左右の端から描いて、中央でつながる。'],
];

const template = document.querySelector('#sample');
const container = document.querySelector('[data-samples]');
const toggle = document.querySelector('[data-half-toggle]');
const compare = [];
const timers = new WeakMap();
let half = false;
let replayFrame;

function reset(link) {
  clearTimeout(timers.get(link));
  timers.delete(link);
  link.removeAttribute('data-replay-line');
}
function setOrigin(link, event) {
  const box = link.firstElementChild.getBoundingClientRect();
  const origin = event ? Math.min(100, Math.max(0, 100 * (event.clientX - box.left) / box.width)) : 28;
  link.style.setProperty('--pointer-origin', `${origin}%`);
}
function replay(link) {
  reset(link);
  link.setAttribute('data-replay-line', '');
  timers.set(link, setTimeout(() => reset(link), 620));
}
function showHalf(show) {
  half = show;
  toggle.setAttribute('aria-pressed', String(show));
  toggle.textContent = show ? '停止を解除' : '途中で止める';
  for (const link of compare) {
    reset(link);
    setOrigin(link);
    link.toggleAttribute('data-half', show);
  }
}
for (const [letter, title, description] of modes) {
  const fragment = template.content.cloneNode(true);
  fragment.querySelector('.variant').dataset.variation = letter;
  fragment.querySelector('h2').textContent = letter + '　' + title;
  fragment.querySelector('.description').textContent = description;
  const nav = fragment.querySelector('nav');
  nav.setAttribute('aria-label', letter + ' ' + title);
  for (const link of nav.querySelectorAll('button')) {
    if (link.textContent === 'Works') compare.push(link);
    link.addEventListener('pointerenter', event => {
      if (event.pointerType === 'touch') return;
      setOrigin(link, event);
      link.setAttribute('data-hover', '');
    });
    link.addEventListener('pointerleave', () => link.removeAttribute('data-hover'));
    link.addEventListener('pointercancel', () => link.removeAttribute('data-hover'));
    link.addEventListener('click', event => {
      setOrigin(link, event.detail ? event : null);
      if (!half || !link.hasAttribute('data-half')) replay(link);
    });
  }
  container.append(fragment);
}

document.querySelector('[data-replay]').addEventListener('click', () => {
  cancelAnimationFrame(replayFrame);
  showHalf(false);
  replayFrame = requestAnimationFrame(() => {
    replayFrame = requestAnimationFrame(() => {
      for (const link of compare) replay(link);
    });
  });
});
toggle.addEventListener('click', () => {
  cancelAnimationFrame(replayFrame);
  showHalf(!half);
});
