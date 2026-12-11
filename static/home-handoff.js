const idleTime = 160;

// Observe native page scrolling; never take over a wheel or touch event.
export function initHomeHandoff(mobile, getRange) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const hasScrollEnd = 'onscrollend' in document;
  const inWorks = event => event.target.closest?.('#home-work-scroller');
  let lastY = scrollY, touchY = null, timer, landing;
  let armed = false, moved = false, waitingForEnd = false;

  function clearPending() {
    clearTimeout(timer);
    armed = moved = waitingForEnd = false;
  }

  function cancel() {
    clearPending();
    if (landing !== undefined) {
      landing = undefined;
      // Stop our smooth scroll before the browser handles the new input.
      scrollTo({ top: scrollY, behavior: 'instant' });
    }
  }

  function settle() {
    if (touchY !== null || waitingForEnd) return;
    if (!moved || document.hidden) { clearPending(); return; }
    const { start, end } = getRange();
    const scroller = document.scrollingElement;
    const target = Math.min(Math.ceil(end), scroller.scrollHeight - scroller.clientHeight);
    const shouldLand = scrollY > start && scrollY < target - 1;
    clearPending();
    if (!shouldLand) return;
    if (!reducedMotion.matches) landing = target;
    scrollTo({ top: target, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  }

  function queue() {
    clearTimeout(timer);
    timer = setTimeout(settle, idleTime);
  }

  function arm() {
    armed = true;
    queue();
  }

  addEventListener('scroll', () => {
    const y = scrollY;
    const down = y > lastY;
    lastY = y;
    if (landing !== undefined) {
      if (y >= landing - 1) landing = undefined;
      return;
    }
    if (!armed) return;
    // Upward motion and gestures that pass the handoff stay entirely native.
    if (!down || y >= getRange().end) {
      clearPending();
      return;
    }
    moved = true;
    waitingForEnd = hasScrollEnd;
    queue();
  }, { passive: true });
  document.addEventListener('scrollend', event => {
    if (event.target !== document) return;
    landing = undefined;
    waitingForEnd = false;
    if (armed) queue();
  });

  addEventListener('wheel', event => {
    if (landing !== undefined) cancel();
    // The Works strip handles wheel scrolling on desktop, even if its edge
    // sometimes hands the gesture back to the page. Neither case arms a snap.
    if (event.defaultPrevented || inWorks(event) || event.ctrlKey || event.metaKey || event.shiftKey ||
        event.deltaY <= 0 || Math.abs(event.deltaX) >= event.deltaY) clearPending();
    else arm();
  }, { passive: true });

  addEventListener('touchstart', event => {
    cancel();
    touchY = !inWorks(event) && event.touches.length === 1 ? event.touches[0].clientY : null;
  }, { passive: true });
  addEventListener('touchmove', event => {
    if (touchY === null) return;
    const y = event.touches[0].clientY;
    if (y < touchY) arm();
    else if (y > touchY) clearPending();
    touchY = y;
  }, { passive: true });
  addEventListener('touchend', () => {
    touchY = null;
    if (armed) queue();
  }, { passive: true });
  addEventListener('touchcancel', () => { touchY = null; cancel(); }, { passive: true });

  // Links, focus navigation, Home/PageUp, and scrollbar drags take priority.
  for (const event of ['pointerdown', 'keydown', 'click', 'focusin']) {
    addEventListener(event, cancel, { capture: true, passive: true });
  }
  for (const event of ['resize', 'pageshow', 'hashchange', 'blur']) addEventListener(event, cancel);
  mobile.addEventListener('change', cancel);
  document.addEventListener('visibilitychange', cancel);
}
