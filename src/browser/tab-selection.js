export function tabOutlineBox(group, tab, works) {
  const rect = tab.getBoundingClientRect();
  const origin = group.getBoundingClientRect();
  const css = tab.ownerDocument.defaultView.getComputedStyle(tab);
  // Follow the visible border, which is inset from the interactive hit area.
  const left = rect.left + (works ? parseFloat(css.getPropertyValue('--tab-left')) : -16);
  const right = rect.right - (works ? parseFloat(css.getPropertyValue('--tab-right')) : -10);
  const top = rect.top + (works ? 1 : 0);
  const bottom = rect.bottom - (works ? 3 : 0);
  const inset = `${top - origin.top}px ${origin.right - right}px ${origin.bottom - bottom}px ${left - origin.left}px`;
  return { left, right, top, bottom, inset };
}

export function tabSelection(group, tabs, { works = false } = {}) {
  const outline = document.createElement(works ? 'span' : 'li');
  outline.className = 'tab-selection-outline';
  outline.dataset.siteTabOutline = '';
  outline.setAttribute('aria-hidden', 'true');
  group.append(outline);
  group.dataset.tabSelection = '';
  let selected;

  function set(tab, snap = false) {
    if (!snap && tab === selected) return;
    const inset = tab && tabOutlineBox(group, tab, works).inset;
    // On first appearance, fade at the target instead of sliding from no position.
    if (inset && !outline.style.inset && !snap) {
      outline.style.inset = inset;
      outline.getBoundingClientRect();
    }
    outline.toggleAttribute('data-snap', snap);
    if (inset) outline.style.inset = inset;
    outline.style.opacity = tab ? '1' : '0';
    selected = tab;
    if (snap) {
      outline.getBoundingClientRect();
      outline.removeAttribute('data-snap');
    }
  }

  const resize = new ResizeObserver(() => set(selected, true));
  resize.observe(group);
  for (const tab of tabs) resize.observe(tab);
  return { set };
}
