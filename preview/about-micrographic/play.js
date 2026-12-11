import { aboutContours, aboutShapes } from '/static/about-contours.js';

const target = document.querySelector('[data-micro-samples]');
const svgNS = 'http://www.w3.org/2000/svg';
function sampleLayers(shape) {
  const layers = [['soft', []], ['accent', []]];
  aboutContours(aboutShapes[shape]).forEach((d, i) => layers[i % 5 < 2 ? 1 : 0][1].push(d));
  return layers;
}

const variants = [
  ['A｜重なる波（以前の案）', '開いた線の束。閉じた輪郭との比較用に残しています。'],
  ['B｜片側に寄る輪', '左下で折れ、右に向かって内側の空間が広がる。', sampleLayers('B')],
  ['C｜折り返す輪', '線が下へ折り返し、下側に小さな抜けができる。', sampleLayers('C')],
  ['D｜ねじれる輪', '斜めにねじれ、上の抜けと下の密な束が分かれる。', sampleLayers('D')],
];
function graphic(layers) {
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 180 100');
  svg.setAttribute('class', 'about-micrographic');
  svg.setAttribute('aria-hidden', 'true');
  for (const [color, shapes] of layers) {
    const group = document.createElementNS(svgNS, 'g');
    group.style.color = `var(--${color})`;
    group.setAttribute('fill', 'none');
    group.setAttribute('stroke', 'currentColor');
    group.setAttribute('stroke-width', '.74');
    for (const d of shapes) {
      const shape = document.createElementNS(svgNS, 'path');
      shape.setAttribute('d', d);
      group.append(shape);
    }
    svg.append(group);
  }
  return svg;
}
const positionOptions = [
  { name: '現行位置', right: -8, bottom: -40 },
  { name: '文字に深く重ねる', right: 20, bottom: -16 },
  { name: '右へ逃がす', right: -26, bottom: -32 },
  { name: '下へ置く', right: 3, bottom: -70 },
];
const sizes = [110, 145, 180, 215];
const params = new URLSearchParams(location.search);
const placement = params.get('view') === 'placement';
const refinement = params.get('view') === 'b14';
const scaleStudy = params.get('view') === 'scale';
const adjustment = params.get('view') === 'adjust';
const scaleWidths = [215, 320, 450, 560];
const refinements = [0, 16, 32].map(shift => ({
  name: shift ? `右へ ${shift}px` : '基準の位置',
  right: positionOptions[0].right - shift,
  bottom: positionOptions[0].bottom,
}));
const variantIndex = 1 + Math.max(0, ['B', 'C', 'D'].indexOf(params.get('shape')));

function sample(source, title, description, artwork) {
  const section = document.createElement('section');
  section.className = 'micro-sample';
  const h = document.createElement('h2');
  h.textContent = title;
  const p = document.createElement('p');
  p.textContent = description;
  const context = document.createElement('div');
  context.className = 'about-page';
  const intro = source.cloneNode(true);
  const current = intro.querySelector('.about-micrographic');
  const profile = intro.querySelector('.about-profile');
  if (artwork) {
    current.remove();
    profile.append(artwork.cloneNode(true));
  } else {
    current.src = '/static/about-micrographic.svg';
    profile.append(current);
  }
  context.append(intro);
  section.append(h, p, context);
  return section;
}

if (placement) {
  document.title = 'Aboutの図柄：位置と大きさを比べる';
  document.querySelector('h1').textContent = '位置と大きさを比べる';
  document.querySelector('[data-micro-description]').textContent = 'B・C・Dの形は変えず、それぞれ4つの位置 × 4つの大きさで比較します。';
  document.querySelector('[data-placement-link]').hidden = true;
  const controls = document.querySelector('[data-placement-controls]');
  controls.hidden = false;
  for (const [i, link] of [...controls.querySelectorAll('[data-shape-link]')].entries()) {
    if (i + 1 === variantIndex) link.setAttribute('aria-current', 'page');
  }
  target.classList.add('micro-placement');
} else if (refinement) {
  document.title = 'Aboutの図柄：B1-4の調整';
  document.querySelector('h1').textContent = 'B1-4をもう少し右へ、大きく';
  document.querySelector('[data-micro-description]').textContent = 'B1-4を基準に、右へずらす量と図柄の幅だけを変えています。';
  document.querySelector('[data-placement-link]').hidden = true;
  document.querySelector('[data-b14-back]').hidden = false;
  document.querySelector('[data-scale-link]').hidden = false;
  target.classList.add('micro-placement', 'micro-b14');
} else if (scaleStudy) {
  document.title = 'Aboutの図柄：小さな装飾から本文幅まで';
  document.querySelector('h1').textContent = '小さな装飾から、本文幅まで';
  document.querySelector('[data-micro-description]').textContent = 'Bの形のまま、B1-4より右へ16pxの位置で固定。幅だけを215〜560pxまで振って比べます。';
  document.querySelector('[data-placement-link]').hidden = true;
  document.querySelector('[data-scale-back]').hidden = false;
  target.classList.add('micro-placement', 'micro-scale');
} else if (adjustment) {
  document.title = 'Aboutの図柄：位置調整';
  document.querySelector('h1').textContent = 'Aboutの図柄の位置を調整';
  document.querySelector('[data-micro-description]').textContent = '採用したS3を表示しています。図柄だけ動かせます。気に入った位置はリンクをコピーして送ってください。';
  document.querySelector('[data-placement-link]').hidden = true;
  document.querySelector('[data-adjust-link]').hidden = true;
  target.classList.add('micro-adjust-view');
}

function adjust(page) {
  const controls = document.querySelector('[data-adjust-controls]');
  const graphic = page.querySelector('.about-micrographic');
  if (!graphic) throw Error('About graphic is missing');
  const status = controls.querySelector('[data-adjust-status]');
  const inputs = ['x', 'y'].map(axis => {
    const control = controls.querySelector('#micro-' + axis);
    const value = Number(params.get(axis));
    control.value = Number.isFinite(value) ? String(Math.round(value)) : '0';
    return { control, axis, output: controls.querySelector('[data-value-' + axis + ']') };
  });
  function update() {
    for (const { control, axis, output } of inputs) {
      const value = control.valueAsNumber;
      output.value = `${value > 0 ? '+' : ''}${value}px`;
      if (value) params.set(axis, value);
      else params.delete(axis);
    }
    graphic.style.translate = inputs.map(({ control }) => control.value + 'px').join(' ');
    history.replaceState(null, '', '?' + params.toString());
    status.textContent = '';
  }
  for (const { control } of inputs) control.addEventListener('input', update);
  controls.querySelector('[data-reset-adjust]').addEventListener('click', () => {
    for (const { control } of inputs) control.value = '0';
    update();
  });
  controls.querySelector('[data-copy-adjust]').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      status.textContent = 'リンクをコピーしました';
    } catch {
      status.textContent = 'アドレスバーのURLをコピーしてください';
    }
  });
  update();
  controls.hidden = false;
}

try {
  const response = await fetch('/about/');
  if (!response.ok) throw Error('About is unavailable');
  const about = new DOMParser().parseFromString(await response.text(), 'text/html').querySelector('.about-page');
  const source = about?.querySelector('.about-intro');
  if (!source) throw Error('About intro is missing');
  if (adjustment) {
    target.append(about);
    adjust(about);
  } else if (placement || refinement || scaleStudy) {
    const [shape, , layers] = variants[placement ? variantIndex : 1];
    const artwork = graphic(layers);
    const panels = [];
    const positions = scaleStudy ? [refinements[1]] : refinement ? refinements : positionOptions;
    const widths = scaleStudy ? scaleWidths : refinement ? [215, 248, 280] : sizes;
    for (const [p, position] of positions.entries()) {
      for (const [s, size] of widths.entries()) {
        const base = refinement && p === 0 && s === 0;
        const id = scaleStudy ? `S${s + 1}` : refinement ? `B+${p + 1}-${s + 1}` : `${shape[0]}${p + 1}-${s + 1}`;
        const caption = scaleStudy ? ['比較用', '説明文より広く', '写真の端に重ねる', '本文幅いっぱい'][s] : position.name;
        const panel = sample(source, base ? 'B1-4｜基準' : `${id}｜${caption}`, `図柄の幅 ${size}px`, artwork);
        panel.id = id;
        for (const [key, value] of Object.entries({ right: position.right, bottom: position.bottom, width: size })) {
          panel.style.setProperty(`--sample-art-${key}`, `${value}px`);
        }
        panels.push(panel);
      }
    }
    target.append(...panels);
    const requested = location.hash.slice(1);
    if (requested) document.getElementById(requested)?.scrollIntoView();
  } else {
    for (const [title, description, layers] of variants) {
      target.append(sample(source, title, description, layers ? graphic(layers) : null));
    }
  }
} catch {
  target.textContent = 'Aboutのプレビューを読み込めませんでした。ページを再読み込みしてください。';
}
