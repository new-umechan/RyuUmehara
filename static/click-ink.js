const root = document.documentElement;
const contrast = matchMedia('(forced-colors: active)');
const canClipText = CSS.supports('background-clip', 'text') || CSS.supports('-webkit-background-clip', 'text');
const noClickInk = '[data-no-click-ink]';
const skip = `script, style, textarea, input, select, svg, [contenteditable], [hidden], ${noClickInk}`;
const radiusAtRest = parseFloat(getComputedStyle(root).getPropertyValue('--pointer-ink-radius')) || 16;
const peakRadius = 64;
const expandTime = 220;
const shrinkTime = 100;
let pulse;

function isInk(color, ink) {
  return color === ink || color === 'rgb(0, 0, 0)';
}

function within(rect, x, y, radius) {
  if (!rect.width || !rect.height) return false;
  return Math.hypot(Math.max(rect.left - x, 0, x - rect.right), Math.max(rect.top - y, 0, y - rect.bottom)) < radius;
}

// Work with the real text rather than a duplicate overlay. Muted and accent-colored text keep their colors.
function collect(x, y, radius) {
  const ink = getComputedStyle(document.body).color;
  const candidates = new Set();
  const selected = new Map();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!el || !node.nodeValue.trim() || candidates.has(el)) continue;
    candidates.add(el);
    if (el === document.body || el.closest(skip)) continue;
    const rect = el.getBoundingClientRect();
    if (!within(rect, x, y, radius)) continue;
    const style = getComputedStyle(el);
    if (style.visibility !== 'visible') continue;
    const color = style.color === 'rgba(0, 0, 0, 0)' && el.closest('[data-ink-active]') ? ink : style.color;
    if (isInk(color, ink)) selected.set(el, color);
  }
  return selected;
}

function position() {
  if (!pulse) return;
  const { x, y, targets } = pulse;
  for (const el of targets.keys()) {
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--click-ink-x', `${x - rect.left}px`);
    el.style.setProperty('--click-ink-y', `${y - rect.top}px`);
  }
}

function clear() {
  if (!pulse) return;
  const { animation, targets } = pulse;
  pulse = undefined;
  animation.cancel();
  for (const el of targets.keys()) {
    el.removeAttribute('data-click-ink');
    for (const name of ['--click-ink-x', '--click-ink-y', '--click-ink-base']) el.style.removeProperty(name);
  }
  document.dispatchEvent(new Event('click-ink-end'));
}

document.addEventListener('click', event => {
  const target = event.target;
  if (!canClipText || contrast.matches || !(target instanceof Element) || event.defaultPrevented ||
      event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey ||
      target.closest(`.brand, .moving-ru, input, textarea, select, [contenteditable], ${noClickInk}`)) return;
  const bounds = (target.closest('button, a, summary') ?? target).getBoundingClientRect();
  const x = event.detail ? event.clientX : bounds.left + bounds.width / 2;
  const y = event.detail ? event.clientY : bounds.top + bounds.height / 2;

  clear();
  const targets = collect(x, y, peakRadius);
  for (const [el, color] of targets) el.style.setProperty('--click-ink-base', color);

  // Material 3 emphasized deceleration on entry, acceleration on exit. No hold.
  const animation = root.animate([
    { '--click-ink-radius': `${radiusAtRest}px`, easing: 'cubic-bezier(.05,.7,.1,1)' },
    { '--click-ink-radius': `${peakRadius}px`, offset: expandTime / (expandTime + shrinkTime), easing: 'cubic-bezier(.3,0,.8,.15)' },
    { '--click-ink-radius': '0px' },
  ], { duration: expandTime + shrinkTime, fill: 'both' });
  pulse = { x, y, targets, animation };
  position();
  for (const el of targets.keys()) el.setAttribute('data-click-ink', '');
  animation.finished.then(() => { if (pulse?.animation === animation) clear(); }, () => {});
});

addEventListener('scroll', () => { if (pulse) requestAnimationFrame(position); }, { passive: true, capture: true });
addEventListener('resize', position);
addEventListener('pagehide', clear);
contrast.addEventListener('change', () => { if (contrast.matches) clear(); });
