import { aboutContours, aboutShapes } from './browser/about-contours.js';
import { figmaStroke } from './browser/home-wave-palette.js';

export function aboutArt() {
  const paths = aboutContours(aboutShapes.B).map((d, index) => {
    const [color, width] = figmaStroke(index);
    return `<path d="${d}" stroke="${color}" stroke-width="${width}" vector-effect="non-scaling-stroke"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 100" fill="none">${paths.join('')}</svg>`;
}
