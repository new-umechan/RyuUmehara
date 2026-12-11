import { tabSelection } from './tab-selection.js';

const blog = document.querySelector('[data-blog]');
if (blog) {
  const all = selector => [...blog.querySelectorAll(selector)];
  const entries = all('[data-blog-entry]');
  const selection = tabSelection(blog.querySelector('.blog-entries'), entries);
  const nodes = all('[data-blog-node]');
  const edges = all('[data-blog-edge]').map(el => ({ el, ids: el.dataset.blogEdge.split(' ') }));
  const wide = matchMedia('(width > 48rem)');
  const network = blog.querySelector('.blog-network');
  const preview = blog.querySelector('.blog-preview');
  const templates = new Map(all('[data-blog-preview]').map(node => [node.dataset.blogPreview, node]));
  let hovered, focused, dragged, active, frame = 0;
  function positionDivider() {
    frame = 0;
    const row = wide.matches && entries[active];
    if (!row) {
      network.style.removeProperty('--blog-divider-start');
      network.style.removeProperty('--blog-divider-end');
      return;
    }
    const { top, bottom } = row.getBoundingClientRect();
    const origin = network.getBoundingClientRect().top;
    network.style.setProperty('--blog-divider-start', `${Math.max(0, top - origin)}px`);
    network.style.setProperty('--blog-divider-end', `${Math.max(0, bottom - origin)}px`);
  }
  const scheduleDivider = () => { if (wide.matches && !frame) frame = requestAnimationFrame(positionDivider); };
  function updateDesktop(snap = false) {
    const row = wide.matches ? entries[active] : undefined;
    entries.forEach(entry => entry.classList.toggle('is-active', entry === row));
    selection.set(row, snap);
    const template = wide.matches && templates.get(active);
    preview.replaceChildren(...(template ? [template.content.cloneNode(true)] : []));
    preview.hidden = !template;
    if (wide.matches) scheduleDivider();
    else {
      if (frame) cancelAnimationFrame(frame);
      positionDivider();
    }
  }
  const update = () => {
    const next = dragged ?? hovered ?? focused;
    if (next === active) return;
    active = next;
    const related = new Set([active]);
    for (const { el, ids } of edges) {
      const match = ids.includes(active);
      el.classList.toggle('is-related', match);
      if (match) for (const id of ids) related.add(id);
    }
    blog.classList.toggle('has-highlight', active !== undefined);
    nodes.forEach(node => {
      node.classList.toggle('is-related', related.has(node.dataset.blogNode));
      node.classList.toggle('is-active', node.dataset.blogNode === active);
    });
    updateDesktop();
  };
  wide.addEventListener('change', () => updateDesktop(true));
  addEventListener('scroll', scheduleDivider, { passive: true });
  addEventListener('resize', scheduleDivider);
  document.fonts.ready.then(scheduleDivider);
  for (const node of nodes) {
    node.addEventListener('blog-drag-start', () => { dragged = node.dataset.blogNode; update(); });
    node.addEventListener('blog-drag-end', () => { dragged = undefined; update(); });
  }
  for (const el of [...entries, ...nodes]) {
    const id = el.dataset.blogEntry ?? el.dataset.blogNode;
    el.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'touch') { hovered = id; update(); }
    });
    el.addEventListener('pointerleave', () => {
      if (hovered === id) { hovered = undefined; update(); }
    });
    el.addEventListener('focus', () => { focused = id; update(); });
    el.addEventListener('blur', () => { focused = undefined; update(); });
  }
}
