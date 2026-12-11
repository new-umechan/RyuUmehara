const scroller = document.querySelector('#home-work-scroller');

if (scroller) {
  const mobile = matchMedia('(max-width: 34rem)');
  const syncTabStop = () => { scroller.tabIndex = mobile.matches ? -1 : 0; };
  mobile.addEventListener('change', syncTabStop);
  syncTabStop();
  scroller.addEventListener('wheel', event => {
    if (mobile.matches) return;
    // Let horizontal gestures, Shift+wheel and browser zoom work natively.
    if (event.deltaX || !event.deltaY || event.shiftKey || event.ctrlKey || event.metaKey || !event.cancelable) return;
    const max = scroller.scrollWidth - scroller.clientWidth;
    const current = scroller.scrollLeft;
    // Give scrolling back to the page when the strip reaches either end.
    if (event.deltaY > 0 ? max - current <= 1 : current <= 1) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? scroller.clientWidth : 1;
    event.preventDefault();
    scroller.scrollLeft = Math.max(0, Math.min(max, current + event.deltaY * unit));
  }, { passive: false });
}
