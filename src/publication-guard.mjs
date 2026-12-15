// Ordinary chisen publication is additive. Never implicitly retire public
// URLs or assets because a partial Vault was opened or a slug changed.
export function missingPublishedPaths(previous, candidate) {
  return previous.filter(name =>
    (name === 'index.html' || name.endsWith('/index.html') || name.startsWith('media/publish/')) &&
    !candidate.has(name));
}
