// TOP1 and TOP2 use the same groups: 24 red curves out of 67.
const figma = [
  [17, '#573037', .9], [18, '#e37878', .9], [9, '#aa6576', .9],
  [17, '#bd929a', .9], [6, '#dd7379', 1.35],
];

// Shared by the stationary views and the moving camera lab; u follows the curve family.
export function originalWaveDepth(u, t) {
  return .28 * Math.sin(Math.PI * u) * Math.cos(2 * t - .48 + u * 1.3)
    + .25 * (u - .5) * Math.sin(t + .55) + .09 * Math.sin(t - .4);
}

export function figmaStroke(index) {
  let slot = (index * 31) % 67;
  for (const [count, fill, width] of figma) {
    if (slot < count) return [fill, width];
    slot -= count;
  }
}
