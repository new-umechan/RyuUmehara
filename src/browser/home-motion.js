import { initHomeHandoff } from './home-handoff.js';
import { initMobileHomeMotion } from './home-mobile-motion.js';

const art = document.querySelector('.site-home .scroll-art');
const hero = art.closest('.scroll-hero');
const canvas = art.querySelector('.wave-vector');
const origin = art.querySelector('.ru-origin');
const destination = document.querySelector('.ru-destination');
const logo = art.querySelector('.moving-ru');
const name = art.querySelector('#scroll-name');
const nameButton = name.querySelector('button');
const links = [...art.querySelectorAll('.scroll-nav a')];
const labels = links.map(link => link.querySelector('[data-nav-label]'));
const nav = art.querySelector('.scroll-nav');
const navStyle = getComputedStyle(nav);
const lineInset = parseFloat(navStyle.getPropertyValue('--nav-line-height')) +
  parseFloat(navStyle.getPropertyValue('--nav-line-bottom'));
const starts = [...art.querySelectorAll('.scroll-nav-origin > span')];
const ends = [...document.querySelectorAll('.scroll-nav-destination > span')];
const clamp = n => Math.min(1, Math.max(0, n));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = n => { const t = clamp(n); return t * t * (3 - 2 * t); };
const handoffStart = 14;
const mobileHome = matchMedia('(max-width: 34rem)');
const mobileRange = initMobileHomeMotion(art, hero, mobileHome);
let renderer, rendererRequested = false, rendererFailed = false, geometry, vectorState, frame = 0, startTime, dirty = true;
let hoverMode;
const hover = { pointer: null, pressId: null, press: 0, active: false, mix: 0, x: 0, y: 0, xSlow: 0, ySlow: 0, lastTime: 0 };

function syncPending() {
    const pending = !mobileHome.matches && !renderer && !rendererFailed && scrollY > handoffStart;
    art.toggleAttribute('data-gpu-pending', pending);
}

const canHover = event => event.pointerType === 'mouse' || event.pointerType === 'pen';
function trackPointer(event) {
    hover.pointer = { x: event.clientX, y: event.clientY };
    if (!mobileHome.matches && renderer && vectorState?.alpha > 0) schedule();
}
function containsPointer(pointer, box, pad = 0) {
    return pointer && box.width > 0 && box.height > 0 &&
        pointer.x >= box.left - pad && pointer.x <= box.right + pad &&
        pointer.y >= box.top - pad && pointer.y <= box.bottom + pad;
}
document.addEventListener('pointermove', event => {
    if (canHover(event)) trackPointer(event);
}, { passive: true });
document.addEventListener('pointerdown', event => {
    if (!canHover(event) || event.button !== 0 || mobileHome.matches || !renderer ||
        event.target.closest?.('a, button') || !vectorState?.alpha || vectorState.depthProgress >= .38) return;
    trackPointer(event);
    if (!containsPointer(hover.pointer, art.getBoundingClientRect())) return;
    hover.pressId = event.pointerId;
    hover.press = Math.max(.32, hover.press);
    hover.mix = Math.max(.6, hover.mix);
    hover.x = hover.xSlow = event.clientX;
    hover.y = hover.ySlow = event.clientY;
}, { passive: true });
addEventListener('pointerup', event => {
    if (hover.pressId === event.pointerId) hover.pressId = null;
}, { passive: true });
const clearPointer = () => {
    hover.pointer = null;
    hover.pressId = null;
    if (hover.active) schedule();
};
document.documentElement.addEventListener('pointerleave', clearPointer);
addEventListener('pointercancel', clearPointer);
addEventListener('blur', clearPointer);

function stepHover(time) {
    const dt = hover.lastTime ? Math.min(.05, Math.max(0, (time - hover.lastTime) / 1000)) : 1 / 60;
    hover.lastTime = time;
    const box = art.getBoundingClientRect();
    const hoverWeight = 1 - smooth((vectorState.depthProgress - .08) / .30);
    const hovered = hoverWeight > 0 && containsPointer(hover.pointer, box, 28);
    const pressing = hovered && hover.pressId !== null;
    hover.press += ((pressing ? 1 : 0) - hover.press) * (1 - Math.exp(-dt * (pressing ? 16 : 5)));
    const halfW = Math.max(1, box.width * .5);
    const halfH = Math.max(1, box.height * .5);
    if (hovered && hover.mix < .01) {
        hover.x = hover.xSlow = hover.pointer.x;
        hover.y = hover.ySlow = hover.pointer.y;
    }
    const mixEase = 1 - Math.exp(-dt * (hovered ? 6.5 : 3.2));
    hover.mix += ((hovered ? 1 : 0) - hover.mix) * mixEase;
    if (hovered) {
        const fastEase = 1 - Math.exp(-dt * 18);
        const slowEase = 1 - Math.exp(-dt * 6.5);
        hover.x += (hover.pointer.x - hover.x) * fastEase;
        hover.y += (hover.pointer.y - hover.y) * fastEase;
        hover.xSlow += (hover.pointer.x - hover.xSlow) * slowEase;
        hover.ySlow += (hover.pointer.y - hover.ySlow) * slowEase;
    } else {
        const settle = 1 - Math.exp(-dt * 6.5);
        hover.xSlow += (hover.x - hover.xSlow) * settle;
        hover.ySlow += (hover.y - hover.ySlow) * settle;
    }
    const wasActive = hover.active;
    hover.active = hovered || hover.mix >= .002 || hover.press >= .002;
    if (!hover.active) {
        hover.mix = 0;
        hover.press = 0;
        if (!wasActive) return null;
    }
    return {
        pointerHover: [hover.x, hover.y, hover.xSlow, hover.ySlow],
        pointerDrag: [0, 0, hover.mix * hoverWeight, hover.press],
        pointerBox: [box.left + halfW, box.top + halfH, halfW, hoverMode],
    };
}

function measure() {
  const box = art.getBoundingClientRect();
  const relative = el => {
    const { left, top, width } = el.getBoundingClientRect();
    return { x: left - box.left, y: top - box.top, width };
  };
  const documentPosition = el => {
    const { left, top, width } = el.getBoundingClientRect();
    return { x: left + scrollX, y: top + scrollY, width };
  };
  const headerTop = parseFloat(getComputedStyle(destination.parentElement).scrollMarginTop);
  const last = documentPosition(destination);
  return {
    first: relative(origin), last, from: starts.map(relative), to: ends.map(documentPosition),
    start: handoffStart, end: Math.max(160, last.y - headerTop),
  };
}

function scrollLayout() {
  const { first, last, from, to, start, end } = geometry ??= measure();
  const box = art.getBoundingClientRect();
  const x = box.left + scrollX, y = box.top + scrollY;
  const progress = clamp((scrollY - start) / (end - start));
  const travel = smooth((progress - .34) / .66);
  const lift = Math.min(innerHeight * .1, 84) * clamp(scrollY / (end * .66));
  const after = Math.max(0, scrollY - end);
  const scroller = document.scrollingElement;
  const maxScroll = scroller.scrollHeight - scroller.clientHeight;
  const fadeDistance = Math.max(1, Math.min(innerHeight * .65, maxScroll - end));
  const alpha = scrollY >= maxScroll && maxScroll > 0 ? 0 : 1 - smooth(after / fadeDistance);
  // Zoom comes from the perspective camera, not a CSS enlargement of the drawing.
  art.style.setProperty('--art-transform', `translate3d(0,${-after}px,0)`);
  art.style.setProperty('--art-visibility', alpha);
  art.style.setProperty('--code-opacity', .48 * (1 - smooth(progress / .62)));
  canvas.style.setProperty('--vector-position', `translate3d(${-box.left}px,${-box.top}px,0)`);
  canvas.style.setProperty('--vector-width', `${innerWidth}px`);
  canvas.style.setProperty('--vector-height', `${innerHeight}px`);
  vectorState = {
    width: innerWidth, height: innerHeight, x: box.left, y: box.top - after,
    scaleX: box.width / 1100, scaleY: box.height / 492,
    dockWeight: smooth((travel - .65) / .35), extraOpacity: 0, alpha,
    depth: 'fitted-soft-pass', depthProgress: progress, fittedAmbient: 1 - smooth(progress / .22),
  };
  const move = (el, a, b, scale = 1) => {
    el.style.transform = `translate3d(${mix(a.x, b.x - x, travel)}px,${mix(a.y - lift, b.y - y, travel)}px,0) scale(${scale})`;
  };
  move(logo, first, last, mix(first.width / last.width, 1, travel));
  logo.toggleAttribute('data-ru-docked', travel >= .995);
  nav.toggleAttribute('data-docked', travel >= .995);
  const ink = smooth((travel - .2) / .65);
  logo.style.color = `rgb(${mix(242, 68, ink)},${mix(238, 50, ink)},${mix(238, 50, ink)})`;
  name.style.transform = `translate3d(0,${-lift}px,0)`;
  const titleOpacity = 1 - smooth((progress - .65) / .19);
  name.style.opacity = titleOpacity;
  // A transparent heading must not intercept the docked ru beneath it.
  name.style.pointerEvents = titleOpacity === 0 ? 'none' : '';
  const nameTabIndex = titleOpacity === 0 ? -1 : 0;
  if (nameButton.tabIndex !== nameTabIndex) nameButton.tabIndex = nameTabIndex;
  nav.style.setProperty('--nav-docked', travel);
  // Position the three links without a composited transform, which can
  // resample a crisp underline along with the fractional layer position.
  links.forEach((link, i) => {
    link.style.left = `${mix(from[i].x, to[i].x - x, travel)}px`;
    link.style.top = `${mix(from[i].y - lift, to[i].y - y, travel)}px`;
  });

  // At integer scales a whole CSS pixel is also a device-pixel boundary.
  // Use that grid so the browser rounds the fractional line height consistently.
  const dpr = window.devicePixelRatio || 1;
  const ratio = Number.isInteger(dpr) ? 1 : dpr;
  const lineTops = labels.map(label => label.getBoundingClientRect().bottom - lineInset);
  labels.forEach((label, i) => {
    const top = lineTops[i];
    const shift = Math.round(top * ratio) / ratio - top;
    label.style.setProperty('--nav-line-shift', `${shift}px`);
  });
}

function draw(time) {
    frame = 0;
    if (document.hidden || mobileHome.matches) return;
    startTime ??= time;
    const redraw = dirty;
    if (redraw) { scrollLayout(); dirty = false; }
    // The sticky artwork can still be visible after its hero leaves the viewport.
    // Keep WebGL active through the fade instead of revealing the static SVG mid-scroll.
    const active = renderer && vectorState?.alpha > 0;
    const hoverState = active ? stepHover(time) : null;
    if (!active) hover.active = false;
    const animate = active && (vectorState.fittedAmbient > 0 || hover.active);
    if (active && (animate || redraw || canvas.hidden || hoverState)) {
        renderer.draw({
            ...vectorState,
            time: time - startTime,
            moreRed: false,
            intensity: 1,
            ...(hoverState ?? {}),
        });
    }
    canvas.hidden = !active;
    art.toggleAttribute('data-gpu-active', !!active);
    if (active || rendererFailed || !vectorState?.alpha) art.removeAttribute('data-gpu-pending');
    if (animate) schedule();
}
function schedule() { if (!frame && !document.hidden && !mobileHome.matches) frame = requestAnimationFrame(draw); }
function scroll() { dirty = true; syncPending(); schedule(); }
function resize() { geometry = undefined; scroll(); }
function syncNow() {
    geometry = undefined;
    dirty = true;
    syncPending();
    if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
    }
    if (!document.hidden && !mobileHome.matches) draw(performance.now());
}
addEventListener('scroll', scroll, { passive: true });
addEventListener('resize', resize);
addEventListener('pageshow', syncNow);
document.addEventListener('visibilitychange', syncNow);
const layout = new ResizeObserver(resize);
for (const el of [art, hero, destination.parentElement]) layout.observe(el);
document.body.classList.add('scroll-ready');
document.fonts.ready.then(resize);
const unavailable = () => {
    rendererFailed = true;
    renderer = undefined;
    art.removeAttribute('data-gpu-pending');
    schedule();
};
function applyHomeMode() {
    if (mobileHome.matches) {
        canvas.hidden = true;
        art.removeAttribute('data-gpu-active');
        art.removeAttribute('data-gpu-pending');
        hover.active = false;
        hover.mix = 0;
        hover.press = 0;
        hover.pressId = null;
        for (const prop of ['--art-transform', '--art-visibility', '--code-opacity']) art.style.removeProperty(prop);
        for (const prop of ['transform', 'opacity', 'pointer-events']) name.style.removeProperty(prop);
        nameButton.removeAttribute('tabindex');
        resize();
    } else {
        if (!rendererRequested) {
            rendererRequested = true;
            import('./home-wave-vector.js')
                .then(({ createWaveVector, waveHover }) => {
                    hoverMode = waveHover.thicken;
                    return createWaveVector(canvas, art, unavailable);
                })
                .then(result => { renderer = result; syncNow(); }, unavailable);
        }
        syncNow();
    }
}
mobileHome.addEventListener('change', applyHomeMode);
applyHomeMode();
initHomeHandoff(mobileHome, () => mobileHome.matches ? mobileRange() : geometry ??= measure());
