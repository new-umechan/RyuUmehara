import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from 'd3-force';

// Server-rendered positions and links stay usable without JS or motion.
for (const svg of document.querySelectorAll('[data-force-graph]')) {
  const nodes = [...svg.querySelectorAll('[data-node]')].map(el => {
    const circle = el.querySelector('circle');
    const x = Number(circle.getAttribute('cx')), y = Number(circle.getAttribute('cy'));
    return { el, x, y, homeX: x, homeY: y };
  });
  const byElement = new Map(nodes.map(n => [n.el, n]));
  const edges = [...svg.querySelectorAll('[data-edge]')].map(el => {
    const [a, b] = el.dataset.edge.split(' ').map(i => nodes[Number(i)]);
    return { el, a, b, source: a, target: b, initialDistance: Math.hypot(a.x - b.x, a.y - b.y) };
  });
  let drag, suppressClick = false;
  const { width, height } = svg.viewBox.baseVal;
  const compact = svg.classList.contains('connection-graph');
  const overview = compact && Boolean(svg.closest('[data-blog]'));
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const defaultBounds = { left: 16, right: width - 16, top: 20, bottom: height - 20 };
  function measureBounds() {
    for (const node of nodes) {
      node.bounds = defaultBounds;
      if (!compact || overview) continue;
      // The smaller article panel keeps labels inside; the overview bounds the dots only.
      const box = node.el.getBBox();
      if (!box.width || !box.height) continue;
      const pad = 8;
      node.bounds = {
        left: Math.max(defaultBounds.left, node.homeX - box.x + pad),
        right: Math.min(defaultBounds.right, width - (box.x + box.width - node.homeX) - pad),
        top: Math.max(defaultBounds.top, node.homeY - box.y + pad),
        bottom: Math.min(defaultBounds.bottom, height - (box.y + box.height - node.homeY) - pad),
      };
    }
  }
  function walls(alpha) {
    for (const node of nodes) {
      const { left, right, top, bottom } = node.bounds;
      const margin = 12;
      node.vx += (clamp(node.x, left + margin, right - margin) - node.x) * alpha * .4;
      node.vy += (clamp(node.y, top + margin, bottom - margin) - node.y) * alpha * .4;
    }
  }
  function returnToCenter(alpha) {
    if (drag?.moved || !nodes.length) return;
    const centerX = (Math.min(...nodes.map(n => n.x)) + Math.max(...nodes.map(n => n.x))) / 2;
    const centerY = (Math.min(...nodes.map(n => n.y)) + Math.max(...nodes.map(n => n.y))) / 2;
    // Center the visible span, not the average, which a dense cluster can skew.
    const vx = (width / 2 - centerX) * alpha * .14;
    const vy = (height / 2 - centerY) * alpha * .14;
    for (const node of nodes) { node.vx += vx; node.vy += vy; }
  }
  measureBounds();
  const linkDistance = compact ? edge => clamp(edge.initialDistance * .78, 76, 156) : 96;
  const sim = forceSimulation(nodes).stop()
    .force('link', forceLink(edges).distance(linkDistance).strength(compact ? .42 : .56))
    .force('walls', compact ? walls : null)
    .force('repel', forceManyBody().strength(compact ? -85 : -175).distanceMax(compact ? 210 : 380))
    .force('collision', forceCollide(compact ? 15 : 22))
    .force('x', forceX(width / 2).strength(.055))
    .force('y', forceY(height / 2).strength(.075))
    .force('return-to-center', overview ? returnToCenter : null)
    .velocityDecay(.44).alphaDecay(overview ? .035 : .045).on('tick', draw);
  // Both compact graphs start settled in the same logical coordinate space.
  if (compact) { sim.tick(90); draw(); }
  else sim.alpha(1).restart();
  if (compact) {
    const fit = () => { measureBounds(); draw(); };
    document.fonts.ready.then(fit);
    new ResizeObserver(fit).observe(svg);
  }
  let generation = 0;
  svg.parentElement.querySelector('[data-graph-reflow]')?.addEventListener('click', () => {
    generation++;
    nodes.forEach((node, i) => {
      const angle = i * 2.39996 + generation * 1.27;
      const radius = .20 + ((i + generation) % 4) * .07;
      node.x = width * (.5 + Math.cos(angle) * radius);
      node.y = height * (.5 + Math.sin(angle) * radius);
      node.vx = node.vy = 0;
    });
    sim.alphaTarget(0).alpha(1);
    draw();
    sim.restart();
  });
  let zoom = 1;
  for (const button of svg.parentElement.querySelectorAll('[data-graph-zoom]')) {
    button.addEventListener('click', () => {
      zoom = button.dataset.graphZoom === 'reset' ? 1 : clamp(zoom * Number(button.dataset.graphZoom), 1, 3);
      const w = width / zoom, h = height / zoom;
      svg.setAttribute('viewBox', `${(width - w) / 2} ${(height - h) / 2} ${w} ${h}`);
    });
  }
  function draw() {
    for (const n of nodes) {
      const { left, right, top, bottom } = n.bounds;
      n.x = clamp(n.x, left, right);
      n.y = clamp(n.y, top, bottom);
      n.el.setAttribute('transform', `translate(${n.x - n.homeX} ${n.y - n.homeY})`);
    }
    for (const { el, a, b } of edges) {
      el.setAttribute('x1', a.x); el.setAttribute('y1', a.y);
      el.setAttribute('x2', b.x); el.setAttribute('y2', b.y);
    }
  }
  function point(event) {
    const matrix = svg.getScreenCTM();
    if (!matrix) return null;
    return new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  }
  // SVG links are clickable but should not start the browser's native link drag.
  svg.addEventListener('dragstart', event => {
    if (byElement.has(event.target.closest('[data-node]'))) event.preventDefault();
  });
  svg.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary || drag) return;
    suppressClick = false;
    const node = byElement.get(event.target.closest('[data-node]'));
    const p = node && point(event);
    if (p) drag = { node, id: event.pointerId, x: event.clientX, y: event.clientY, dx: node.x - p.x, dy: node.y - p.y };
  });
  window.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    if (!event.buttons && event.pointerType === 'mouse') { end(event); return; }
    if (!drag.moved) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return;
      drag.moved = true;
      svg.setPointerCapture(event.pointerId);
      svg.dataset.dragging = '';
      if (drag.node.el.hasAttribute('data-blog-node')) drag.node.el.dispatchEvent(new Event('blog-drag-start'));
      drag.node.el.classList.add('drag-neighbor');
      for (const { el, a, b } of edges) {
        if (drag.node !== a && drag.node !== b) continue;
        el.classList.add('drag-edge');
        (a === drag.node ? b : a).el.classList.add('drag-neighbor');
      }
    }
    const p = point(event);
    if (!p) return;
    const { left, right, top, bottom } = drag.node.bounds;
    drag.node.x = drag.node.fx = clamp(p.x + drag.dx, left, right);
    drag.node.y = drag.node.fy = clamp(p.y + drag.dy, top, bottom);
    sim.alpha(Math.max(sim.alpha(), .32)).alphaTarget(.25).restart();
    draw();
  });
  function end(event) {
    if (drag?.id !== event.pointerId) return;
    suppressClick = Boolean(drag.moved);
    const { node } = drag;
    node.fx = node.fy = null;
    drag = undefined;
    if (suppressClick && node.el.hasAttribute('data-blog-node')) node.el.dispatchEvent(new Event('blog-drag-end'));
    delete svg.dataset.dragging;
    for (const el of svg.querySelectorAll('.drag-edge, .drag-neighbor')) el.classList.remove('drag-edge', 'drag-neighbor');
    sim.alphaTarget(0);
    if (overview && suppressClick) {
      sim.alpha(Math.max(sim.alpha(), .34)).restart();
    }
  }
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, end);
  addEventListener('blur', () => { if (drag) end({ pointerId: drag.id }); });
  svg.addEventListener('click', event => {
    if (!suppressClick || event.detail === 0) return;
    event.preventDefault();
    suppressClick = false;
  }, { capture: true });
}
