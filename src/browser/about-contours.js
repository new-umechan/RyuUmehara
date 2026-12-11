export const aboutShapes = {
  B: { radius: 63, height: 21, bend: 5, tilt: -9, skew: .09, twist: .2, gathering: 0 },
  C: { radius: 58, height: 21, bend: -11, tilt: -10, skew: -.21, twist: -1.08, gathering: 2.1 },
  D: { radius: 58, height: 19, bend: 11, tilt: 5, skew: .25, twist: 1.58, gathering: 4.2 },
};

// All new sketches are families of closed contours. The lane is a small
// offset along a twisting cross-section, not a separate decorative stroke.
export function aboutContours({ radius, height, bend, tilt, skew, twist, gathering }) {
  const paths = [];
  const center = t => [90 + radius * (Math.cos(t) + skew * Math.sin(2 * t)), 53 + height * Math.sin(t) + bend * Math.cos(2 * t) + tilt * Math.cos(t)];
  for (let i = 0; i < 24; i++) {
    const lane = (2 * i / 23) - 1;
    const points = [];
    for (let j = 0; j < 100; j++) {
      const t = j * 2 * Math.PI / 100;
      const [x, y] = center(t);
      const [nextX, nextY] = center(t + .001);
      const length = Math.hypot(nextX - x, nextY - y);
      const nx = (nextY - y) / length, ny = -(nextX - x) / length;
      const phase = t + .29 * Math.sin(2 * t) + twist + lane * .33;
      const spread = 16 * (.48 + .52 * (1 - Math.cos(t - gathering)) / 2);
      const depth = Math.sin(phase);
      const offset = lane * spread;
      points.push(`${j ? 'L' : 'M'}${(x + offset * (nx * Math.cos(phase) + .37 * depth)).toFixed(2)} ${(y + offset * (ny * Math.cos(phase) - .68 * depth)).toFixed(2)}`);
    }
    paths.push(points.join(' ') + 'Z');
  }
  return paths;
}

