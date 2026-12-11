function mountWorkFrames(strip, group) {
  const ns = 'http://www.w3.org/2000/svg';
  const node = name => document.createElementNS(ns, name);
  const svg = node('svg');
  svg.setAttribute('class', 'work-frame-defs');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  const defs = node('defs');
  svg.append(defs);
  strip.after(svg);

  // K5f-3: trial K5f at 35% of its impulse, with the original slow timing.
  const ratio = .35;
  const width = 304, height = 228;
  const corners = [[0, 0], [width, 0], [width, height], [0, height]];
  const inward = [[0, 1], [-1, 0], [0, -1], [1, 0]];
  const pathPoint = ([x, y]) => `${(x / width).toFixed(5)} ${(y / height).toFixed(5)}`;
  const clamp01 = n => Math.max(0, Math.min(1, n));
  let recent;
  strip.querySelectorAll('.works-media').forEach((media, index) => {
    const clip = node('clipPath');
    clip.id = `work-frame-clip-${group}-${index}`;
    clip.setAttribute('clipPathUnits', 'objectBoundingBox');
    const path = node('path');
    clip.append(path);
    defs.append(clip);
    const edges = inward.map(() => ({ bend: 0, velocity: 0, along: .5, aim: .5 }));
    let frame = 0, previous;

    function step(now) {
      frame = 0;
      const dt = Math.min(25, now - (previous ?? now - 16)) / (16 * 1.52);
      previous = now;
      const bends = edges.map(edge => edge.bend);
      let energy = 0;
      for (const [i, edge] of edges.entries()) {
        const force = -.061 * edge.bend + .033 * (bends[(i + 3) % 4] + bends[(i + 1) % 4] - 2 * bends[i]);
        edge.velocity = (edge.velocity + force * dt) * .72 ** dt;
        edge.bend += edge.velocity * dt;
        edge.along += (edge.aim - edge.along) * (1 - .7 ** dt);
        energy += Math.abs(edge.bend) + Math.abs(edge.velocity) + 4 * Math.abs(edge.aim - edge.along);
      }
      if (energy <= .06) {
        media.style.removeProperty('--work-image-frame');
        for (const edge of edges) { edge.bend = edge.velocity = 0; edge.along = edge.aim; }
        previous = undefined;
        return;
      }
      const anchors = corners.map(([x, y], i) => {
        for (const side of [i, (i + 3) % 4]) {
          const pull = Math.max(0, edges[side].bend) * .27;
          x += inward[side][0] * pull;
          y += inward[side][1] * pull;
        }
        return [x, y];
      });
      const quad = edges.map(({ along, bend }, i) => {
        const t = Math.max(.16, Math.min(.84, along));
        const [nx, ny] = inward[i];
        const center = [nx ? corners[i][0] : width * t, ny ? corners[i][1] : height * t];
        center[0] += nx * bend * 2;
        center[1] += ny * bend * 2;
        return `Q ${pathPoint(center)} ${pathPoint(anchors[(i + 1) % 4])}`;
      });
      path.setAttribute('d', `M ${pathPoint(anchors[0])} ${quad.join(' ')} Z`);
      // Clip the photos, not their hit area, so a bent edge never interrupts hover.
      media.style.setProperty('--work-image-frame', `url(#${clip.id})`);
      frame = requestAnimationFrame(step);
    }
    function kick(side, along, power) {
      const edge = edges[side];
      edge.aim = along;
      if (Math.abs(edge.bend) < .1) edge.along = along;
      edge.velocity = Math.min(19, edge.velocity + power);
      if (!frame) frame = requestAnimationFrame(step);
    }
    function coordinates(event) {
      const r = media.getBoundingClientRect();
      const x = clamp01((event.clientX - r.left) / r.width);
      const y = clamp01((event.clientY - r.top) / r.height);
      const distances = [y, 1 - x, 1 - y, x];
      return [distances.indexOf(Math.min(...distances)), x, y];
    }
    media.addEventListener('pointerenter', event => {
      if (event.pointerType === 'touch') return;
      const [nearest, x, y] = coordinates(event);
      let side = nearest, across = false;
      if (recent && recent.media !== media && performance.now() - recent.at < 270) {
        const from = recent.media.getBoundingClientRect(), to = media.getBoundingClientRect();
        const dx = to.left - from.left, dy = to.top - from.top;
        // React across adjacent visible cards even after a filter or responsive reflow.
        if (from.width && Math.abs(dy) < 2 && Math.abs(dx) <= to.width * 1.4 && Math.abs(dx) > 2) {
          side = dx > 0 ? 3 : 1;
          across = true;
        } else if (from.width && Math.abs(dx) < 2 && Math.abs(dy) <= to.height * 2 && Math.abs(dy) > 2) {
          side = dy > 0 ? 0 : 2;
          across = true;
        }
      }
      kick(side, side % 2 ? y : x, (across ? 15 : 11) * .60 * ratio);
    });
    media.addEventListener('pointerleave', event => {
      if (event.pointerType === 'touch') return;
      const [side, x, y] = coordinates(event);
      kick(side, side % 2 ? y : x, 6.5 * ratio);
      recent = { media, at: performance.now() };
    });
  });
}

document.querySelectorAll('[data-work-frames]').forEach(mountWorkFrames);
