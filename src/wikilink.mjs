// The editor keeps the complete match for serialization; only display and lookup split it.
export const wikiSyntax = String.raw`(!?)\[\[([^\[\]\r\n]+)\]\]`;
export const wikiPattern = new RegExp(wikiSyntax, 'g');
const completeWikiLink = new RegExp(`^${wikiSyntax}$`);

export function parseWikiLink(raw) {
  const match = completeWikiLink.exec(raw);
  if (!match) return;
  const [, embed, inner] = match;
  const [target, alias] = inner.split('|');
  const anchorAt = target.indexOf('#');
  const file = (anchorAt < 0 ? target : target.slice(0, anchorAt)).trim();
  const anchor = anchorAt < 0 ? '' : target.slice(anchorAt + 1).trim();
  if (!file && !anchor) return;
  return { embed: Boolean(embed), file, anchor, alias: alias?.trim() };
}
