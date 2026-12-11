// Mobile Home (Figma 119:8336): the cover's sideways white ru hands off to the nav logo.
export function initMobileHomeMotion(art, hero, mobile) {
  const top = hero.closest('.home-top');
  const header = top.querySelector('.home-mobile-header');
  const pin = art.closest('.scroll-pin');
  const origin = art.querySelector('.home-mobile-ru-origin');
  const dock = header.querySelector('.brand');
  const flight = dock.querySelector('.home-mobile-ru-flight');
  const works = document.querySelector('#home-works-title');
  // Deform all 18 paths with the same spatial field; neighboring strokes stay together.
  const coordinate = /(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g;
  const paths = [...art.querySelectorAll('.home-mobile-wave path')].map(el => ({ el, base: el.getAttribute('d') }));
  const clamp = value => Math.max(0, Math.min(1, value));
  const smooth = value => { const t = clamp(value); return t * t * (3 - 2 * t); };
  const windowProgress = (value, from, to) => smooth((value - from) / (to - from));
  let frame = 0, geometry, lastProgress, lastBend = -Infinity;

  function bend(time, scrollProgress) {
    if (time - lastBend < 31) return;
    lastBend = time;
    const phase = time * .00132 + scrollProgress * 2.3;
    const strength = 1 + scrollProgress * .45;
    for (const { el, base } of paths) {
      el.setAttribute('d', base.replace(coordinate, (_, x, y) => {
        const px = Number(x), py = Number(y);
        const wave = phase - py * .015 + px * .003;
        const dx = strength * (10 * Math.sin(wave) + 3 * Math.sin(wave * 2 + .6));
        const dy = strength * 6 * Math.sin(wave + px * .012);
        return `${(px + dx).toFixed(2)} ${(py + dy).toFixed(2)}`;
      }));
    }
  }

  function measure() {
    const stage = art.getBoundingClientRect();
    const runway = Math.max(1, hero.offsetHeight - pin.offsetHeight);
    const fadeEnd = runway + 115;
    return { start: 0, runway, fadeEnd, end: Math.max(fadeEnd, runway + pin.offsetHeight * .42), width: stage.width, height: stage.height };
  }

  function draw(time) {
    frame = 0;
    if (!mobile.matches || document.hidden) return;
    const { runway, fadeEnd, end, width, height } = geometry ??= measure();
    const p = clamp(scrollY / end);
    const passage = clamp(scrollY / runway);
    if (passage < .98) {
      bend(time, passage);
      schedule();
    }
    const b = dock.getBoundingClientRect();
    const viewport = window.visualViewport;
    const viewTop = viewport?.offsetTop ?? 0;
    const viewHeight = viewport?.height ?? window.innerHeight;
    // If the nav arrives early (e.g. a short browser viewport), complete the handoff early too.
    const arrival = windowProgress((viewTop + viewHeight - b.top) / viewHeight, .55, .85);
    const travel = Math.max(windowProgress(p, runway * .48 / end, .88), arrival);
    if (travel === 1 && p === lastProgress && lastProgress === 1) return;
    lastProgress = p;
    const push = windowProgress(passage, .035, .95);
    const drift = Math.sin(Math.PI * travel);
    const shade = Math.max(windowProgress(p, .34, .77), arrival);
    const docked = Math.max(windowProgress(p, .88, .92), windowProgress(arrival, .97, 1));
    const ink = [242 - 174 * shade, 238 - 188 * shade, 238 - 188 * shade];
    const a = origin.getBoundingClientRect();
    const x = a.left + a.width / 2 - (b.left + b.width / 2);
    const y = a.top + a.height / 2 - (b.top + b.height / 2);
    const zoom = 1 + (b.width / a.height - 1) * travel;
    const angle = travel * Math.PI / 2;
    const halfHeight = zoom * (a.width * Math.sin(angle) + a.height * Math.cos(angle)) / 2;
    const flightY = y * (1 - travel) - 26 * drift;
    const safeTop = viewTop + 16;
    const center = b.top + b.height / 2 + flightY;
    const minCenter = safeTop + halfHeight;
    // The oversized mark must not swing down across the Works title as it approaches the nav.
    const maxCenter = Math.max(minCenter, works.getBoundingClientRect().top - halfHeight - 8);
    const feather = 20;
    const soften = distance => distance < -feather ? -distance
      : distance < feather ? (feather - distance) ** 2 / (4 * feather) : 0;
    const safeCenter = center + soften(center - minCenter);
    const correction = safeCenter - center - soften(maxCenter - safeCenter);
    // The moving copy lives inside its destination link, not in the sticky cover.
    // At arrival both copies share exactly the same center even across compositor layers.
    flight.style.width = `${a.width}px`;
    flight.style.height = `${a.height}px`;
    flight.style.transform = `translate(-50%,-50%) translate3d(${x * (1 - travel) + drift * 12}px,${flightY + correction * (1 - docked)}px,0) rotate(${-90 * travel}deg) scale(${zoom})`;
    flight.style.backgroundColor = `rgb(${ink.join(' ')})`;
    const flying = windowProgress(travel, .002, .044);
    art.style.setProperty('--mobile-ru-source-alpha', 1 - flying);
    flight.style.opacity = flying * (1 - docked);
    header.style.setProperty('--mobile-dock-alpha', docked);
    header.style.setProperty('--mobile-nav-reveal', windowProgress(passage, .44, .98));
    // Approach the opening of the large lower loop: push the lines out toward the edges.
    art.style.setProperty('--mobile-art-x', `${-.12 * width * push}px`);
    art.style.setProperty('--mobile-art-y', `${-.23 * height * push}px`);
    art.style.setProperty('--mobile-art-scale', 1 / (1 - .64 * push));
    // Fade the lines as the nav arrives without cutting the bottom of the moving artwork.
    const rim = 1 - .46 * windowProgress(passage, .56, 1);
    const curtain = 1 - windowProgress(scrollY, runway * .82, fadeEnd);
    art.style.setProperty('--mobile-art-alpha', rim * curtain);
    art.style.setProperty('--mobile-code-alpha', 1 - windowProgress(passage, .13, .50));
    art.style.setProperty('--mobile-name-alpha', 1 - windowProgress(passage, .12, .56));
    art.style.setProperty('--mobile-name-lift', `${-36 * push}px`);
  }

  function schedule() {
    if (!frame && mobile.matches && !document.hidden) frame = requestAnimationFrame(draw);
  }
    function sync() {
        geometry = undefined;
        lastProgress = undefined;
        if (frame) {
            cancelAnimationFrame(frame);
            frame = 0;
        }
        if (mobile.matches && !document.hidden) draw(performance.now());
        else schedule();
    }
    function resize() { geometry = undefined; lastProgress = undefined; schedule(); }
    function applyMode() {
        if (!mobile.matches) {
            if (frame) cancelAnimationFrame(frame);
            frame = 0;
            top.removeAttribute('data-mobile-motion');
            for (const { el, base } of paths) el.setAttribute('d', base);
            resize();
        } else {
            top.setAttribute('data-mobile-motion', '');
            sync();
        }
    }
    mobile.addEventListener('change', applyMode);
    addEventListener('scroll', schedule, { passive: true });
    addEventListener('resize', resize);
    window.visualViewport?.addEventListener('resize', resize);
    addEventListener('pageshow', sync);
    document.addEventListener('visibilitychange', sync);
    const observer = new ResizeObserver(resize);
    observer.observe(art);
    observer.observe(header);
    applyMode();
    return () => geometry ??= measure();
}
