import { readFileSync } from 'node:fs';
import { figmaStroke } from './browser/home-wave-palette.js';
import { menu, writing } from './navigation.mjs';

function artwork() {
  const f = value => value.toFixed(1);
  const colors = ['#493237', '#714752', '#aa6576', '#bd929a', '#e37878'];
  const layers = Array.from({ length: 3 }, () => colors.map(() => []));
  // Keep the same curve family; interleave extra curves as the view expands.
  for (let k = 0; k <= 198; k++) {
    const i = k / 3;
    let d = '';
    const a = 1 + (i - 33) * .012, b = .91 + (i - 33) * .009;
    const samples = k % 3 === 0 ? 80 : 64;
    for (let j = 0; j < samples; j++) {
      const angle = j * 2 * Math.PI / samples;
      const x = 550 + 329 * a * Math.cos(angle) + 82 * Math.cos(3 * angle + i * .066) + 33 * Math.sin(5 * angle + i * .09);
      const y = 246 + 153 * b * Math.sin(angle) + 58 * Math.sin(2 * angle + i * .097) + 28 * Math.cos(4 * angle + i * .08);
      d += `${j ? 'L' : 'M'}${f(x)} ${f(y)}`;
    }
    const n = Math.floor(i);
    const color = n % 13 === 0 ? 4 : n % 7 === 0 ? 2 : n % 3 === 0 ? 1 : n % 2 === 0 ? 0 : 3;
    layers[k % 3][color].push({ d: `${d}Z`, lane: k });
  }
  const lines = paths => paths.map((curves, i) => `<path d="${curves.map(curve => curve.d).join('')}" data-wave-lanes="${curves.map(curve => curve.lane).join(' ')}" fill="none" stroke="${colors[i]}" stroke-width="${i === 4 ? 1.35 : .9}" vector-effect="non-scaling-stroke"/>`).join('');
  // Both density layers use the same deformation map so adjacent curves move together.
  const filters = `<defs><filter id="wave-reshape" x="-5%" y="-12%" width="110%" height="124%"><feTurbulence type="fractalNoise" baseFrequency=".004 .008" numOctaves="1" seed="7" result="field"/><feDisplacementMap in="SourceGraphic" in2="field" scale="0" xChannelSelector="R" yChannelSelector="G"><animate data-deform="reshape" attributeName="scale" values="0;44;0;-44;0" keyTimes="0;.25;.5;.75;1" calcMode="spline" keySplines=".4 0 .6 1;.4 0 .6 1;.4 0 .6 1;.4 0 .6 1" dur="15s" begin="indefinite" repeatCount="indefinite"/></feDisplacementMap></filter><filter id="wave-ripple" x="-5%" y="-12%" width="110%" height="124%"><feTurbulence type="fractalNoise" baseFrequency=".007 .003" numOctaves="1" seed="12"/><feOffset dx="0" result="field"><animate data-deform="ripple" attributeName="dx" values="-55;55;-55" keyTimes="0;.5;1" calcMode="spline" keySplines=".45 0 .55 1;.45 0 .55 1" dur="12s" begin="indefinite" repeatCount="indefinite"/></feOffset><feDisplacementMap in="SourceGraphic" in2="field" scale="29" xChannelSelector="B" yChannelSelector="G"/></filter></defs>`;
  const additional = layers[1].map((paths, i) => paths.concat(layers[2][i]));
  const base = lines(layers[0]);
  const extra = lines(additional);
  const frontCurves = layers[0].flat();
  const publicLines = paths => paths.flat().map(({ d, lane }, i) => {
    const [color, width] = figmaStroke(i);
    return `<path d="${d}" data-wave-lanes="${lane}" fill="none" stroke="${color}" stroke-width="${width}" vector-effect="non-scaling-stroke"/>`;
  }).join('');
  const publicArt = `<svg class="scroll-wave density-0" viewBox="0 0 1100 492" aria-hidden="true">${publicLines(layers[0])}</svg><svg class="scroll-wave density-extra" viewBox="0 0 1100 492" aria-hidden="true">${publicLines(additional)}</svg><canvas class="scroll-wave wave-vector" aria-hidden="true" hidden></canvas>`;
  return { base, extra, frontCurves, publicArt, html: `<svg class="scroll-wave density-0" viewBox="0 0 1100 492" aria-hidden="true">${filters}<g class="wave-shape">${base}</g></svg><svg class="scroll-wave density-extra" viewBox="0 0 1100 492" aria-hidden="true"><g class="wave-shape">${extra}</g></svg><canvas class="scroll-wave wave-gpu" width="1650" height="738" aria-hidden="true" hidden></canvas><canvas class="scroll-wave wave-vector" aria-hidden="true" hidden></canvas>` };
}

// Every request uses the same art; don't regenerate it for each visit.
const waveArtwork = artwork();
export function homeFrontCurves() {
  return waveArtwork.frontCurves.map(({ d, lane }, index) => ({ d, lane, stroke: figmaStroke(index) }));
}
export function waveTexture(layer, sharp = false) {
  const contents = layer === 'field'
    ? '<filter id="field" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".004 .008" numOctaves="1" seed="7" result="noise"/><feComponentTransfer in="noise"><feFuncA type="linear" slope="0" intercept="1"/></feComponentTransfer></filter><rect width="1100" height="492" filter="url(#field)"/>'
    : waveArtwork[layer].replaceAll(' vector-effect="non-scaling-stroke"', '');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sharp ? 2200 : 1650}" height="${sharp ? 984 : 738}" viewBox="0 0 1100 492">${contents}</svg>`;
}
const controls = [
  ['scale', '最大倍率', 1.2, 3, .05, 2.25, '×'],
  ['span', '拡大し切る位置', 20, 100, 1, 65, '%'],
  ['center-x', '拡大の中心・横', 0, 100, 1, 50, '%'],
  ['center-y', '拡大の中心・縦', 0, 100, 1, 50, '%'],
  ['lag', '追従の遅れ', 0, 450, 5, 0, ' ms'],
];

const handoffs = [
  ['figma', 'Figma最新版：TOP1 → TOP2'],
  ['original', '比較用：いまの動き'],
  ['staged', 'A：背景が引いてから移動'],
  ['swap', 'B：縦を消してから横を表示'],
  ['soft', 'C：背景を薄くして移動'],
  ['still', 'D：拡大せず、その場でフェード'],
  ['drift', 'E：拡大せず、上へ流す'],
];
// Keep Figma's paths in the document so the mobile motion can bend the lines individually.
const mobileWave = readFileSync(new URL('./assets/home-mobile-cover.svg', import.meta.url), 'utf8').trim()
  .replace('<svg ', '<svg class="home-mobile-wave" width="390" height="834" ');
export function homeHero({ lab = false, title = 'Ryu<br>Umehara' } = {}) {
  const mobileArt = lab ? '' : `<div class="home-mobile-graphic" aria-hidden="true">${mobileWave}<img class="home-mobile-code" src="/static/home-mobile-code.svg" width="390" height="700" alt=""></div><span class="home-mobile-ru-origin" aria-hidden="true"></span>`;
  const slots = menu.map(([, label]) => `<span>${lab ? '' : label}</span>`).join('');
  const links = menu.map(([url, label]) => `<a href="${lab ? '/_preview' : ''}${url}" aria-label="${label}"><span class="nav-regular" aria-hidden="true"${lab ? '' : ' data-nav-label'}>${label}</span>${lab ? `<span class="nav-medium" aria-hidden="true">${label}</span>` : ''}</a>`).join('');
  return `<section class="scroll-hero" aria-labelledby="scroll-name"><div class="scroll-pin"><div class="scroll-art">${lab ? waveArtwork.html : waveArtwork.publicArt}${mobileArt}<pre class="scroll-code" aria-hidden="true">const a = j * 2 * Math.PI / samples;
const x = 550 + 329 * scale * Math.cos(a)
  + 82 * Math.cos(3 * a + i * .066);
const y = 246 + 153 * depth * Math.sin(a)
  + 58 * Math.sin(2 * a + i * .097);</pre><span class="ru-origin" aria-hidden="true"></span><h1 id="scroll-name">${lab ? title : `<button class="scroll-name-button" type="button"><span data-name-ink>${title}</span></button>`}</h1><a href="#" class="moving-ru" aria-label="ページ先頭へ"${lab ? '' : ' data-ru-hover="home"'}>${lab ? '' : '<span class="home-ru-mask" aria-hidden="true"></span>'}</a><div class="scroll-nav-origin" aria-hidden="true">${slots}</div><nav class="scroll-nav" aria-label="${lab ? '目次' : 'メイン'}" data-no-click-ink>${links}</nav></div></div></section>
<div id="scroll-index" class="scroll-index" tabindex="-1"><div class="ru-destination" aria-hidden="true"></div><div class="scroll-nav-destination" aria-hidden="true">${slots}</div></div>`;
}

const depthPicker = `<p class="depth-intro">同じ位置で案を切り替えると、奥行きの違いを比べられます。<br><a href="/_design/home-object/">立体そのものを三方向から比べる ›</a></p><label class="handoff-picker"><span>立体の動き</span><select data-depth-mode><optgroup label="現行の流線を立体化"><option value="fitted-orbit">現行・外を回り込む</option><option value="fitted-straight">現行・中央を直進する</option><option value="fitted-soft-pass">現行・少しだけ曲がる</option><option value="fitted-pass">現行・大きく曲がる（比較用）</option></optgroup><optgroup label="前の中空モデル"><option value="volume-orbit">D：立体の外を回り込む</option><option value="volume-pass">E：立体の中を通り抜ける</option></optgroup><optgroup label="これまでの比較用"><option value="flat">基準：いまのC</option><option value="tunnel">A：面の縁を広げる</option><option value="orbit">B：面を傾ける</option><option value="twist">C：面をねじる</option></optgroup></select></label><label><span>立体感の強さ</span><input type="range" data-depth-strength min="40" max="160" step="10" value="100"><span data-value data-depth-value aria-hidden="true">100%</span></label>`;

export function homeScroll({ depth = false } = {}) {
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${depth ? 'Home / 立体感の比較' : 'Home / Scroll Lab'} — chisen</title><link rel="stylesheet" href="/static/site.css"><link rel="stylesheet" href="/_design/home-scroll.css"><script src="/_design/home-scroll.js" type="module"></script></head>
<body class="scroll-lab${depth ? ' scroll-depth' : ''}"><p class="scroll-js-status" data-js-status role="status">試作 · JS未起動</p><details class="scroll-tuning"${depth ? ' open' : ''}><summary>${depth ? '立体感を比べる' : '動きの調整'}</summary><div class="scroll-tuning-body">${depth ? depthPicker : ''}<label class="handoff-picker" data-lab-only><span>前後のつなぎ方</span><select data-handoff>${handoffs.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}</select></label><label class="handoff-picker" data-lab-only><span>流線のゆらぎ</span><select data-ambient><option value="gpu">カーブがふくらむ（WebGL）</option><option value="gpu-tone">A：暗い線を赤茶に寄せる</option><option value="gpu-sharp">B：細線を高解像度で描く</option><option value="gpu-edge">B2：拡大時だけ線の縁を締める</option><option value="gpu-vector">C：GPUで曲線を直接描く</option><option value="reshape">カーブがふくらむ（SVG）</option><option value="ripple">曲がりが横に伝わる</option><option value="drift">漂う（全体移動）</option><option value="breathe">呼吸する</option><option value="sway">小さく揺れる</option><option value="off">静止（比較用）</option></select></label><p class="wave-gpu-status" data-gpu-status hidden></p><label class="handoff-picker" data-vector-setting hidden><span>赤い線の頻度</span><select data-wave-red><option value="figma">Figmaに合わせる</option><option value="original">いままでの頻度</option></select></label><label data-vector-setting hidden><span>うねりの強さ</span><input type="range" data-wave-strength min="50" max="260" step="10" value="100"><span data-wave-strength-value data-value aria-hidden="true">100%</span></label><label class="handoff-picker"><span>${depth ? '時間で変わる動きを止める' : '形をそろえて比較（変形停止）'}</span><input type="checkbox" data-wave-freeze></label>${controls.map(([key, label, min, max, step, value, unit]) => `<label data-lab-only><span>${label}</span><input type="range" data-tune="${key}" data-unit="${unit}" min="${min}" max="${max}" step="${step}" value="${value}"><span data-value aria-hidden="true">${value}${unit}</span></label>`).join('')}<div class="scroll-tuning-actions">${depth ? '<button type="button" data-depth-middle>中間へ</button>' : ''}<button type="button" data-tune-preview>拡大した位置へ</button><button type="button" data-tune-play>つなぎを見る</button><button type="button" data-tune-top>最初へ</button><button type="button" data-tune-reset>初期値に戻す</button></div></div></details><main>${homeHero({ lab: true })}
<div class="scroll-content"><section><h2>${writing}</h2><p>書いたこと、考えたこと。</p><a href="/_preview/articles/">記事をすべて見る ›</a></section><section><h2>Works</h2><a href="/_preview/works/">作品を見る ›</a></section></div>
</main></body></html>`;
}
