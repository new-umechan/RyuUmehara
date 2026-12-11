import assert from 'node:assert/strict';
import test from 'node:test';
import { initHomeHandoff } from '../src/browser/home-handoff.js';

function page(t, { nativeEnd = true, reducedMotion = false } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const window = new EventTarget();
  const document = Object.assign(new EventTarget(), {
    hidden: false, scrollingElement: { scrollHeight: 2100, clientHeight: 800 },
    ...(nativeEnd ? { onscrollend: null } : {}),
  });
  const jumps = [];
  const globals = {
    addEventListener: window.addEventListener.bind(window), document,
    scrollY: 0, scrollTo: options => jumps.push(options),
    matchMedia: () => ({ matches: reducedMotion }),
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  const fire = (type, { target, ...props } = {}) => {
    const event = Object.assign(new Event(type), props);
    if (target) Object.defineProperty(event, 'target', { value: target });
    window.dispatchEvent(event);
  };
  const move = (y, type, props) => {
    // A passive listener may see the new offset before the scroll event arrives.
    globalThis.scrollY = y;
    if (type) fire(type, props);
    fire('scroll');
  };
  initHomeHandoff(new EventTarget(), () => ({ start: 14, end: 800.2 }));
  return {
    fire, move, jumps,
    wheel: (y, deltaY, props) => move(y, 'wheel', { deltaY, deltaX: 0, ...props }),
    end: () => document.dispatchEvent(new Event('scrollend')),
    idle: () => t.mock.timers.tick(200),
  };
}

test('downward Home wheel completes only after page scrollend and quiet', t => {
  const p = page(t);
  p.wheel(180, 180);
  p.idle();
  assert.deepEqual(p.jumps, []);
  p.end();
  p.idle();
  assert.deepEqual(p.jumps, [{ top: 801, behavior: 'smooth' }]);
  p.move(300);
  p.fire('keydown', { key: 'Home' });
  assert.deepEqual(p.jumps.at(-1), { top: 300, behavior: 'instant' });
  p.move(0);
  p.end();
  p.idle();
  assert.equal(p.jumps.length, 2);
});

test('page scroll alone, upward reversal, overshoot, Works and links never settle', t => {
  const p = page(t);
  const finish = () => { p.end(); p.idle(); assert.deepEqual(p.jumps, []); };
  p.move(300); finish();
  p.wheel(450, 150); p.wheel(400, -50); finish();
  p.wheel(900, 500); finish();
  p.move(550); p.wheel(620, 70, { target: { closest: selector => selector === '#home-work-scroller' } }); finish();
  p.wheel(700, 80); p.fire('click'); finish();
});

test('touch waits for release and inertial scrolling even without native scrollend', t => {
  const p = page(t, { nativeEnd: false, reducedMotion: true });
  p.fire('touchstart', { touches: [{ clientY: 500 }] });
  p.move(170, 'touchmove', { touches: [{ clientY: 330 }] });
  p.idle();
  assert.deepEqual(p.jumps, []);
  p.fire('touchend');
  t.mock.timers.tick(120);
  p.move(280);
  t.mock.timers.tick(120);
  assert.deepEqual(p.jumps, []);
  p.idle();
  assert.deepEqual(p.jumps, [{ top: 801, behavior: 'instant' }]);
});
