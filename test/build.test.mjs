import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildSite } from '../src/build.mjs';
import { socialLinks } from '../src/reading-ui.mjs';

test('public routes, Thoughts graph, links and media are rebuilt from the snapshot only', async t => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'ryu-site-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const snapshot = path.join(temp, 'snapshot');
  const output = path.join(temp, 'dist');
  const article = 'publish/articles/日本語/記事.md', note = 'publish/notes/メモ.md';
  async function input(relative, content) {
    const file = path.join(snapshot, relative);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);
  }
  await input(article, '---\ninternal: no-front-matter-in-html\ndate: "2026-12-07"\n---\n# 記事\n\n公開するプレビューの文章。[[メモ]]\n\n***\n\n***強調*** [[未公開|別名]]');
  await input(note, '---\ndate: 2026-02-31\n---\n# メモ\n\n![画像](../assets/sample.png)');
  await input('publish/notes/.hidden.md', '# Hidden');
  await input('publish/assets/sample.png', Buffer.from('asset'));
  await writeFile(path.join(temp, 'private.md'), '# Private');
  await buildSite({ snapshot, output });
  const get = relative => readFile(path.join(output, relative), 'utf8');
  for (const route of ['index.html', 'articles/index.html', 'notes/index.html', 'works/index.html', 'graph/index.html', 'about/index.html']) assert.match(await get(route), /<!doctype html>/);
  const home = await get('index.html');
  assert.match(home, /<link rel="icon" type="image\/svg\+xml" href="\/static\/ru\.svg">/);
  assert.match(home, /<nav class="scroll-nav" aria-label="メイン" data-no-click-ink>/);
  assert.match(home, /href="\/articles\/" aria-label="Thoughts"/);
  assert.match(home, /aria-label="Works一覧を見る"/);
  assert.match(home, /id="home-works-title"><a href="\/works\/">Works<\/a>/);
  assert.match(home, /class="home-writing-heading" href="\/articles\/"><span>Thoughts<\/span><svg/);
  assert.match(home, /class="home-work-scroll" id="home-work-scroller"[^>]*><ul role="list" data-work-frames>/);
  assert.match(home, /src="\/static\/work-frames\.js"/);
  await get('static/work-frames.js');
  assert.doesNotMatch(home, /class="home-work-next"/);
  assert.match(home, /src="\/static\/home-works\.js"/);
  await get('static/home-works.js');
  for (const asset of ['site.css', 'home-scroll.css', 'force-graph.js', 'home-motion.js', 'home-mobile-motion.js', 'home-wave-vector.js', 'works.js']) {
    assert.doesNotMatch(await get(`static/${asset}`), /prefers-reduced-motion/, asset);
  }
  assert.match(await get('static/home-scroll.css'), /data-gpu-pending/);
  assert.match(await get('static/site.css'), /flex-direction:column/);
  assert.match(await get('static/home-motion.js'), /pointerBox/);
  assert.match(await get('static/home-wave-vector.js'), /pointerBox/);
  assert.equal((home.match(/class="home-work-card(?: works-text-only)?"/g) ?? []).length, 5);
  assert.match(home, /class="shell site-header home-mobile-header"/);
  assert.match(await get('static/home-scroll.css'), /\.home-work-card:nth-child\(n\+3\)\{display:none\}/);
  assert.match(home, /class="home-top">[^]*<svg class="home-mobile-wave"[^]*class="shell site-header home-mobile-header"/);
  const mobileWave = home.match(/<svg class="home-mobile-wave"[^]*?<\/svg>/)[0];
  assert.equal((mobileWave.match(/<path\b/g) ?? []).length, 18);
  assert.equal(((await get('static/home-mobile-cover.svg')).match(/<path\b/g) ?? []).length, 18);
  assert.match(await get('static/home-mobile-ru.svg'), /viewBox="36 176 234 325"/);
  await get('static/home-mobile-code.svg');
  await get('static/home-mobile-motion.js');
  await get('static/home-handoff.js');
  assert.match(home, /class="home-update-curve"/);
  assert.match(home, /<time datetime="2026-12-07">2026\.12\.07<\/time>/);
  for (const weight of ['regular', 'medium']) {
    const font = await readFile(path.join(output, 'static', `zen-kaku-gothic-new-latin-${weight}.woff2`));
    assert.equal(font.toString('ascii', 0, 4), 'wOF2');
  }
  const blog = await get('articles/index.html');
  for (const route of ['articles/index.html', 'notes/index.html']) {
    const thoughts = await get(route);
    assert.match(thoughts, /<title>Thoughts — Ryu Umehara<\/title>/);
    assert.match(thoughts, /<h1>Thoughts<\/h1>/);
    assert.match(thoughts, /<nav aria-label="メイン" data-no-click-ink>/);
    assert.match(thoughts, /<span data-nav-label>Thoughts<\/span>/);
  }
  assert.match(blog, /data-blog-edge="/);
  assert.match(blog, /class="blog-network"[^]*class="connection-graph"[^]*class="blog-list"[^]*>記事一覧<\/h2>[^]*data-blog-entry="/);
  assert.doesNotMatch(blog, />Graph<\/h2>/);
  assert.match(blog, /<time datetime="2026-12-07">2026\.12\.07<\/time>/);
  assert.match(blog, /class="connection-graph" data-force-graph viewBox="0 0 360 222"/);
  assert.match(blog, /src="\/static\/force-graph\.js"/);
  assert.match(blog, /<g data-blog-node="\d+" data-node class="connection-node-unpublished[^" ]*" role="img" aria-label="別名（未公開）">/);
  assert.match(blog, /class="connection-edge-unpublished"/);
  assert.doesNotMatch(blog, /data-blog-entry="\d+"[^>]*>[^<]*別名|aria-label="未公開（未公開）"/);
  assert.match(blog, /data-blog-node="0" data-node href=/);
  assert.match(blog, /class="connection-node-hit"/);
  assert.doesNotMatch(blog, /connection-node-halo/);
  const thoughtsFont = await readFile(path.join(output, 'static/zen-kaku-gothic-new-thoughts-medium.woff2'));
  assert.equal(thoughtsFont.toString('ascii', 0, 4), 'wOF2');
  assert.match(blog, /class="blog-preview"[^>]* hidden>/);
  assert.match(blog, /<template data-blog-preview="0"><h2>記事<\/h2><p>公開するプレビューの文章。メモ<\/p>/);
  assert.doesNotMatch(blog, /datetime="2026-02-31"|id="blog-network-title"/);
  assert.match(blog, /%E6%97%A5%E6%9C%AC%E8%AA%9E/);
  assert.doesNotMatch(blog, /Hidden|Private|action="\/create"/);
  const rendered = await get('doc/' + article + '/index.html');
  assert.match(rendered, /<span data-nav-label>Thoughts<\/span>/);
  assert.doesNotMatch(rendered, /micrographic-hover\.js/);
  assert.match(rendered, /<\/h1><time class="article-cover-date" datetime="2026-12-07">2026\.12\.07<\/time><\/header>/);
  assert.match(rendered, /id="reading-body" class="prose" data-no-click-ink/);
  assert.ok(rendered.includes(`<details class="article-discussion" data-discussion-term="${article}"`));
  assert.match(rendered, /<span data-heart-count>—<\/span><\/summary>/);
  assert.doesNotMatch(rendered, /data-like|<details[^>]*article-discussion[^>]+\sopen(?:\s|>)|<script[^>]+src="https:\/\/giscus\.app/);
  assert.match(await get('_headers'), /script-src 'self' https:\/\/giscus\.app\/client\.js;[^\n]*frame-src https:\/\/giscus\.app;/);
  assert.match(rendered, /class="connection-graph" data-force-graph viewBox="0 0 360 222"/);
  assert.match(rendered, /href="\/doc\/publish\/notes\/%E3%83%A1%E3%83%A2.md\//);
  assert.match(rendered, /class="wiki-link"/);
  assert.match(rendered, /class="wiki-link unavailable">別名<\/span>/);
  assert.match(rendered, /<g data-node class="connection-node-unpublished" role="img" aria-label="別名（未公開）">/);
  assert.doesNotMatch(rendered, /<a[^>]+aria-label="別名（未公開）"/);
  assert.doesNotMatch(rendered, /筆者の外部脳には存在しますが/);
  assert.match(rendered, /<hr>/);
  assert.match(rendered, /<em><strong>強調<\/strong><\/em>/);
  assert.doesNotMatch(rendered, /no-front-matter-in-html|id="editor"|edit-shell/);
  const renderedNote = await get('doc/' + note + '/index.html');
  assert.match(renderedNote, /\/media\/publish\/assets\/sample.png/);
  assert.doesNotMatch(renderedNote, /class="article-cover-date"/);
  assert.ok(renderedNote.includes(`data-discussion-term="${note}"`));
  assert.equal(await get('media/publish/assets/sample.png'), 'asset');
  const works = await get('works/index.html');
  assert.match(works, /href="\/works\/" aria-current="page"/);
  assert.match(works, /data-works-filter="" aria-controls="works-grid" aria-pressed="true"><span>すべて<\/span><\/button>/);
  assert.match(works, /data-works-filter="基盤設計"/);
  assert.equal((works.match(/class="works-caption" data-no-click-ink/g) ?? []).length, 5);
  assert.match(works, /class="works-filters"[^>]+ data-no-click-ink hidden/);
  assert.match(works, /<time datetime="2024-10">2024\.10<\/time><h2>防災アプリ まもるん<\/h2>/);
  assert.equal((works.match(/data-works-tags=/g) ?? []).length, 5);
  assert.match(works, /<script type="module" src="\/static\/works\.js"/);
  for (const script of ['blog.js', 'works.js']) {
    assert.match(await get(`static/${script}`), /from '\.\/tab-selection\.js'/);
  }
  assert.match(await get('static/tab-selection.js'), /export function tabSelection\(/);
  const photos = [...works.matchAll(/src="\/static\/(works\/[^"]+\.webp)"/g)];
  assert.equal(photos.length, 8);
  const withoutImage = works.match(/<li class="works-text-only"[^>]*>([^]*?)<\/li>/)?.[1] ?? '';
  assert.match(withoutImage, /Tascam DR07X コピー品制作/);
  assert.match(withoutImage, /<span class="works-no-image">No Image<\/span>/);
  assert.doesNotMatch(withoutImage, /<img|works-media/);
  assert.match(works, /id="works-grid" role="list" data-work-frames/);
  assert.match(works, /src="\/static\/work-frames\.js"/);
  const basePhotos = photos.map(([, photo]) => photo).filter(photo => !photo.startsWith('works/color/'));
  assert.equal(basePhotos.length, 4);
  for (const photo of basePhotos) assert.ok(photos.some(([, variant]) => variant === photo.replace('works/', 'works/color/')));
  for (const [, photo] of photos) {
    const bytes = await readFile(path.join(output, 'static', photo));
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
  }
  const about = await get('about/index.html');
  assert.match(about, /class="about-images"><img class="about-portrait" src="\/static\/about-portrait\.webp"[^>]+fetchpriority="high"><img class="about-micrographic"/);
  assert.doesNotMatch(about, /about-portrait\.jpg|micrographic-hover\.js/);
  const portrait = await readFile(path.join(output, 'static/about-portrait.webp'));
  assert.equal(portrait.toString('ascii', 8, 12), 'WEBP');
  assert.ok(portrait.byteLength < 20_000);
  const aboutArt = await get('static/about-title-graphic.svg');
  assert.equal((aboutArt.match(/<path /g) ?? []).length, 24);
  assert.match(aboutArt, /stroke="#573037" stroke-width="0.9"/);
  assert.match(aboutArt, /stroke="#e37878" stroke-width="0.9"/);
  assert.match(about, /<div data-no-click-ink><div class="about-intro">/);
  assert.match(about, /class="about-timeline"/);
  assert.match(about, /<dt>2026<\/dt>/);
  assert.match(about, /class="about-works-more" href="\/works\/" aria-label="More — 作品一覧"><span class="about-more-label">More<span class="about-more-arrow" aria-hidden="true">→<\/span><\/span><\/a>/);
  assert.match(about, /src="\/static\/work-frames\.js"/);
  assert.match(about, /class="about-work-examples" role="list" data-work-frames[^]*works-text-only[^]*Tascam DR07X コピー品制作[^]*synapse\.webp/);
  assert.doesNotMatch(about, /紹介文は後から追加|PKM/);
  assert.doesNotMatch((await readdir(output)).join(' '), /snapshot|publish/);
  await rm(path.join(snapshot, note));
  await rm(path.join(snapshot, 'publish/assets/sample.png'));
  await buildSite({ snapshot, output });
  await assert.rejects(get('doc/' + note + '/index.html'), { code: 'ENOENT' });
  await assert.rejects(get('media/publish/assets/sample.png'), { code: 'ENOENT' });
  const afterBlog = await get('articles/index.html');
  assert.equal((afterBlog.match(/class="connection-edge-unpublished"/g) ?? []).length, 2);
  assert.equal((afterBlog.match(/data-blog-entry=/g) ?? []).length, 1);
  const isolated = await get('doc/' + article + '/index.html');
  assert.match(isolated, /class="is-current" data-node/);
  assert.match(isolated, /<g data-node[^>]+aria-label="メモ（未公開）"/);
  assert.doesNotMatch(isolated, /href="\/doc\/publish\/notes\//);
  await symlink(path.join(temp, 'private.md'), path.join(snapshot, 'publish/notes/linked.md'));
  await assert.rejects(buildSite({ snapshot, output }), /シンボリックリンク/);
  assert.match(await get('articles/index.html'), /記事/);
});

test('footer displays three marks but creates only configured HTTPS profile links', () => {
  const footer = socialLinks({ github: 'https://github.com/example', x: 'https://example.com/x' });
  assert.equal((footer.match(/class="footer-social"/g) ?? []).length, 3);
  assert.match(footer, /href="https:\/\/github\.com\/example"/);
  assert.equal((footer.match(/href=/g) ?? []).length, 1);
});

test('the build never auto-discovers a real vault', async () => {
  await assert.rejects(buildSite(), /--snapshot/);
});
