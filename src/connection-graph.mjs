import { docURL } from './public-paths.mjs';
import { esc } from './render.mjs';

const width = 360;
const height = 222;

// Both reading views share coordinates, glyphs and the force controller. The
// caller supplies the graph data and, for the list only, preview bindings.
export function connectionGraph(docs, edges, { current, list = false, documentURL = docURL } = {}) {
  const degree = Array(docs.length).fill(0);
  for (const [a, b] of edges) { degree[a]++; degree[b]++; }
  const order = docs.map((_, i) => i).sort((a, b) => {
    if (docs[a].id === current) return -1;
    if (docs[b].id === current) return 1;
    if (Boolean(docs[a].unpublished) !== Boolean(docs[b].unpublished)) return docs[a].unpublished ? 1 : -1;
    return degree[b] - degree[a];
  });
  const primary = new Set(order.slice(0, 6));
  const positions = [];
  order.forEach((index, rank) => {
    const angle = -Math.PI / 2 + 2 * Math.PI * (rank - 1) / Math.max(1, docs.length - 1);
    const radius = rank ? (docs.length > 8 ? .65 + (rank % 3) * .16 : 1) : 0;
    positions[index] = [Math.round(width / 2 + 108 * radius * Math.cos(angle)), Math.round(height / 2 + 65 * radius * Math.sin(angle))];
  });
  const lines = edges.map(([a, b]) => {
    const [x1, y1] = positions[a], [x2, y2] = positions[b];
    const style = docs[a].unpublished || docs[b].unpublished ? ' class="connection-edge-unpublished"' : '';
    return `<line data-edge="${a} ${b}"${list ? ` data-blog-edge="${a} ${b}"` : ''}${style} x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  }).join('');
  const nodes = docs.map(({ id, title, unpublished }, index) => {
    const [x, y] = positions[index];
    const self = id === current;
    const chars = [...title];
    const label = self ? 'この記事' : chars.length > 8 ? chars.slice(0, 8).join('') + '…' : title;
    const shape = `<circle class="connection-node-hit" cx="${x}" cy="${y}" r="9"/><circle class="connection-node-dot" cx="${x}" cy="${y}" r="${self ? 6 : 4}"/><text x="${x}" y="${y + (self ? 17 : -11)}" aria-hidden="true">${esc(label)}</text>`;
    if (self) return `<g class="is-current" data-node role="img" aria-label="この記事">${shape}</g>`;
    const secondary = list && !primary.has(index) ? ' connection-node-secondary' : '';
    const blog = list ? ` data-blog-node="${index}"` : '';
    if (unpublished) {
      const description = esc(id.startsWith('unpublished:anonymous:') ? title : `${title}（未公開）`);
      return `<g${blog} data-node class="connection-node-unpublished${secondary}" role="img" aria-label="${description}"><title>${description}</title>${shape}</g>`;
    }
    return `<a${blog} data-node href="${documentURL(id)}" aria-label="${esc(title)}"${secondary ? ' class="' + secondary.trim() + '"' : ''}>${shape}</a>`;
  }).join('');
  const label = docs.length === 1 && current ? 'この記事（関連メモなし）' : '記事のつながり';
  return `<svg class="connection-graph" data-force-graph viewBox="0 0 ${width} ${height}" role="group" aria-label="${label}">${lines}${nodes}</svg>`;
}
