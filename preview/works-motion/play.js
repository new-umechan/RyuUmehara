const variants = [
  ['fade', 'A — フェード', '色が面全体で均等に現れる。'],
  ['wipe', 'B — ワイプ', '左から右へ、直線の境界が進む。'],
  ['wipe-diagonal', 'B2 — 斜めのワイプ', '傾いた境界が、左から右へ進む。'],
  ['wipe-soft', 'B3 — 境界のやわらかいワイプ', '色の境目だけをぼかし、左から右へ進む。'],
  ['wipe-up', 'B4 — 下からのワイプ', '境界の硬さはBのまま、下から上へ。'],
  ['iris', 'C — 中央から円', '中央を起点に、円が外へ広がる。'],
  ['cursor', 'D — ポインターから円', '入った位置を起点に、円が広がる。'],
  ['material', 'E — Material風', '薄い色が重なり、画像が影を伴ってわずかに浮く。'],
  ['split', 'F — 中央から面', '中心の細い面が、四辺へ開く。'],
  ['material-cursor', 'G — E＋D', '450msの円と、影を伴う浮き上がり。'],
  ['circle-still', 'H — 位置を動かさない円', '円は330ms。影・浮き上がりを重ねず、色の広がりだけを見せる。'],
];
const projects = [
  ['mamorun', '防災アプリ まもるん', '#Web', '#eabbac'],
  ['lenia', 'Lenia', '#Java', '#b8c3d2'],
  ['kosen-festival', '高専祭 ゲーム展示', '#Game', '#c6b8cd'],
  ['synapse', 'メモアプリ Synapse', '#Web', '#dfcfac'],
  ['recorder-study', 'Tascam DR07X コピー品制作', '#基盤設計', '#bfc6d8'],
];
const grid = document.querySelector('[data-samples]');
const template = document.querySelector('#sample');
const picker = document.querySelector('[data-image]');
const slow = document.querySelector('[data-slow]');
for (const [id, title] of projects) picker.add(new Option(title, id));

for (const [kind, label, description] of variants) {
  const sample = template.content.firstElementChild.cloneNode(true);
  sample.dataset.kind = kind;
  sample.querySelector('h2').textContent = label;
  sample.querySelector('p').textContent = description;
  const photo = sample.querySelector('.motion-photo');
  photo.addEventListener('pointerenter', event => {
    // Only real pointer entry determines the origin; keyboard activation uses the center.
    const rect = photo.getBoundingClientRect();
    setOrigin(photo, (event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
  });
  photo.addEventListener('click', event => {
    if (!event.detail) setOrigin(photo, .5, .5);
    photo.setAttribute('aria-pressed', String(photo.getAttribute('aria-pressed') === 'false'));
  });
  grid.append(sample);
}
function setOrigin(photo, x, y) {
  x = Math.max(0, Math.min(1, x));
  y = Math.max(0, Math.min(1, y));
  photo.style.setProperty('--x', `${x * 100}%`);
  photo.style.setProperty('--y', `${y * 100}%`);
  const radius = Math.hypot(photo.clientWidth * Math.max(x, 1 - x), photo.clientHeight * Math.max(y, 1 - y));
  photo.style.setProperty('--cover', `${radius + 1}px`);
}
function loadImage() {
  const [id, title, tag] = projects.find(([id]) => id === picker.value);
  for (const sample of grid.children) {
    const photo = sample.querySelector('.motion-photo');
    photo.setAttribute('aria-label', `${title}：色の表示を切り替える`);
    photo.firstElementChild.src = `/static/works/${id}.webp`;
    photo.lastElementChild.src = `/static/works/color/${id}.webp`;
    sample.querySelector('[data-title]').textContent = title;
    sample.querySelector('[data-tag]').textContent = tag;
  }
}
picker.addEventListener('change', loadImage);
slow.addEventListener('change', () => grid.toggleAttribute('data-slow', slow.checked));

let timer, frame;
document.querySelector('[data-replay]').addEventListener('click', () => {
  clearTimeout(timer);
  cancelAnimationFrame(frame);
  const photos = [...grid.querySelectorAll('.motion-photo')];
  for (const photo of photos) {
    delete photo.dataset.on;
    photo.setAttribute('aria-pressed', 'false');
  }
  frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => {
      for (const photo of photos) {
        setOrigin(photo, .24, .58);
        photo.dataset.on = '';
      }
      timer = setTimeout(() => { for (const photo of photos) delete photo.dataset.on; }, slow.checked ? 1700 : 850);
    });
  });
});
loadImage();

// One surface, rendered underneath every card. Its perimeter deforms rather than
// giving each card its own animated outline or scaling a single rigid rectangle.
const stage = document.querySelector('.motion-morph-stage');
const polygon = stage.querySelector('polygon');
const cards = stage.querySelector('.motion-morph-cards');
let points = [], active, spring, lastTick, leaveTimer, phase = 0;
const edgeSteps = 4;
const vertices = 4 * edgeSteps;
function shape(x, y, w, h) {
  return Array.from({ length: vertices }, (_, i) => {
    const side = Math.floor(i / edgeSteps), t = (i % edgeSteps) / edgeSteps;
    return [[x + w * t, y], [x + w, y + h * t], [x + w * (1 - t), y + h], [x, y + h * (1 - t)]][side];
  });
}
function bounds(card) {
  const view = stage.getBoundingClientRect(), r = card.getBoundingClientRect();
  return shape(r.left - view.left, r.top - view.top, r.width, r.height);
}
function paint() {
  polygon.setAttribute('points', points.map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' '));
}
function tick(time) {
  spring = undefined;
  if (!active) return;
  const delta = Math.min(32, time - (lastTick ?? time - 16)) / (slow.checked ? 33 : 16);
  lastTick = time;
  const rect = bounds(active);
  // A change in target reassigns the perimeter points around the rectangle.
  // The same surface seems to roll over, rather than merely translating.
  const target = points.map((_, i) => rect[(i + phase) % vertices]);
  let energy = 0;
  const drag = .78 ** delta;
  for (const [i, p] of points.entries()) {
    const [x, y] = target[i];
    p.vx = (p.vx + (x - p.x) * .11 * delta) * drag;
    p.vy = (p.vy + (y - p.y) * .11 * delta) * drag;
    const speed = Math.hypot(p.vx, p.vy);
    const cap = Math.min(1, 41 / (speed || 1));
    p.x += (p.vx *= cap) * delta;
    p.y += (p.vy *= cap) * delta;
    energy += Math.abs(x - p.x) + Math.abs(y - p.y) + Math.abs(p.vx) + Math.abs(p.vy);
  }
  if (energy > .5) spring = requestAnimationFrame(tick);
  else { points = target.map(([x, y]) => ({ x, y, vx: 0, vy: 0 })); lastTick = undefined; }
  paint();
}
function engage(card, color, event) {
  clearTimeout(leaveTimer);
  if (!active) {
    const rect = stage.getBoundingClientRect(), r = card.getBoundingClientRect();
    const x = (event?.type === 'pointerenter' ? event.clientX : r.left + r.width / 2) - rect.left;
    const y = (event?.type === 'pointerenter' ? event.clientY : r.top + r.height / 2) - rect.top;
    points = Array.from({ length: vertices }, (_, i) => {
      const angle = -Math.PI * .75 + i * Math.PI * 2 / vertices;
      return { x: x + 9 * Math.cos(angle), y: y + 9 * Math.sin(angle), vx: 0, vy: 0 };
    });
    phase = 0;
    paint();
  }
  if (active !== card) {
    const center = points.reduce((sum, p) => [sum[0] + p.x / vertices, sum[1] + p.y / vertices], [0, 0]);
    const target = bounds(card);
    const dx = (target[0][0] + target[8][0]) / 2 - center[0];
    const dy = (target[0][1] + target[8][1]) / 2 - center[1];
    const direction = Math.abs(dx) > Math.abs(dy) ? dx : dy;
    phase = (phase + vertices + (direction >= 0 ? 2 : -2)) % vertices;
    if (active) delete active.dataset.active;
  }
  active = card;
  card.dataset.active = '';
  polygon.style.fill = color;
  polygon.dataset.on = '';
  spring ??= requestAnimationFrame(tick);
}
function disengage(card) {
  if (card !== active) return;
  clearTimeout(leaveTimer);
  leaveTimer = setTimeout(() => {
    delete card.dataset.active;
    delete polygon.dataset.on;
    active = undefined;
    lastTick = undefined;
  }, 160);
}
for (const [id, title, tag, color] of [projects[0], projects[3], projects[4]]) {
  const card = document.createElement('button');
  card.type = 'button';
  const media = document.createElement('span');
  media.className = 'works-media';
  for (const prefix of ['', 'color/']) {
    const image = new Image(608, 456);
    image.src = `/static/works/${prefix}${id}.webp`;
    image.className = prefix ? 'works-photo works-photo-color' : 'works-photo';
    image.alt = '';
    media.append(image);
  }
  const label = document.createElement('span');
  label.textContent = title;
  const caption = document.createElement('small');
  caption.textContent = tag;
  card.append(media, label, caption);
  for (const event of ['pointerenter', 'focus', 'click']) card.addEventListener(event, e => engage(card, color, e));
  for (const event of ['pointerleave', 'blur']) card.addEventListener(event, () => disengage(card));
  cards.append(card);
}
new ResizeObserver(() => { if (active) spring ??= requestAnimationFrame(tick); }).observe(stage);
slow.addEventListener('change', () => stage.toggleAttribute('data-slow', slow.checked));

// These sketches share a strip, images, and control scheme. Only the transfer of color varies.
const studyGroups = [
  ['方向と受け渡し', [
    ['01', '素のB', '入りも戻りも、いつも左を起点に。', 'straight'],
    ['02', '入った側から', '左から入れば左から。右から入れば右から。', 'entry', { direction: 'entry' }],
    ['03', '受け渡し', '右へ進むと色が右へ抜け、次の左端から入る。逆向きにも対応。', 'handoff', { direction: 'travel', carry: true }],
    ['04', '速度を引き継ぐ', 'カード間をすばやく横切ると短く、ゆっくり入ると長く。', 'momentum', { direction: 'travel', carry: true, speed: 'pointer' }],
    ['05', '縦も拾う', '上から近づけば上から。横に移れば横へ。', 'four-ways', { direction: 'nearest', carry: true }],
    ['06', '一拍遅れる', '次の色が入ったあとも、前の画像に少しだけ色が残る。', 'overlap', { direction: 'travel', carry: true, linger: 155 }],
  ]],
  ['境界の形', [
    ['07', '斜線', '斜めの線が1本、画像を横切る。', 'diagonal'],
    ['08', 'ほどける斜線', '斜めで始まり、終わるころには垂直に。', 'straighten'],
    ['09', 'うねり', '細いS字に近い境界が、強弱をつけながら進む。', 'wave'],
    ['10', '階段', '段ごとにわずかに遅れ、階段の境界が進む。', 'steps'],
    ['11', '二段ずらし', '上半分が先に、下半分があとから進む。', 'zipper'],
    ['12', '中央から両側へ', '中央の細い帯が、左右へ開く。', 'split'],
  ]],
  ['色の出方とリズム', [
    ['13', '薄い境目', '境目だけをぼかす。輪郭の進む向きはBのまま。', 'soft'],
    ['14', '先触れの帯', '薄い色の帯が先行し、濃い色があとを追う。', 'echo'],
    ['15', '二度染め', '先に形だけ進み、あとから本来の彩度まで戻る。', 'tint'],
    ['16', '押し出し', '少しためてから、一気に色が広がる。', 'hold'],
    ['17', '余韻', '入るのは短く、色が引く間は長く。', 'linger', { duration: 290, exitDuration: 760 }],
    ['18', '端で一息', '大部分をすばやく通過し、最後のひと幅だけゆっくり。', 'brake'],
  ]],
];
const studyRoot = document.querySelector('[data-wipe-studies]');
const clamp01 = v => Math.max(0, Math.min(1, v));
const ease = t => t * t * (3 - 2 * t);
const studyProjects = [projects[0], projects[3], projects[4]];

function studyPaint(card, kind, p, axis, reverse) {
  const color = card.color.style;
  const x = p * 100;
  let clip = 'none', mask = 'none';
  const direction = axis === 'y' ? (reverse ? 'to top' : 'to bottom') : (reverse ? 'to left' : 'to right');
  if (kind === 'soft' || kind === 'echo') {
    // Let the feathered edge start and finish off the photo so the endpoints are clean.
    const stop = p * 124 - 12;
    mask = kind === 'soft'
      ? `linear-gradient(${direction}, #000 ${stop - 8}%, transparent ${stop + 8}%)`
      : `linear-gradient(${direction}, #000 ${stop - 5}%, #0005 ${stop - 4}%, #0002 ${stop + 8}%, transparent ${stop + 11}%)`;
  } else if (kind === 'split') {
    const edge = (100 - x) / 2;
    clip = `inset(0 ${edge}% 0 ${edge}%)`;
  } else if (['diagonal', 'straighten', 'wave', 'steps', 'zipper'].includes(kind)) {
    const fade = Math.sin(Math.PI * p);
    const ramp = (offsets, stops) => offsets.map((offset, i) => [x + offset * fade, stops[i]]);
    let edge;
    if (kind === 'diagonal') edge = ramp([25, -25], [0, 100]);
    if (kind === 'straighten') edge = ramp([46 * (1 - p), -46 * (1 - p)], [0, 100]);
    if (kind === 'wave') edge = ramp([0, -8, -9, -4, 4, 9, 8, 0], [0, 14, 28, 42, 57, 71, 85, 100]);
    if (kind === 'steps') edge = ramp([13, 13, 4, 4, -4, -4, -13, -13], [0, 25, 25, 50, 50, 75, 75, 100]);
    if (kind === 'zipper') edge = ramp([19, 19, -19, -19], [0, 50, 50, 100]);
    const points = [[0, 0], ...edge, [0, 100]];
    clip = `polygon(${points.map(([x, y]) => `${reverse ? 100 - x : x}% ${y}%`).join(',')})`;
  } else if (axis === 'y') {
    clip = reverse ? `inset(${100 - x}% 0 0)` : `inset(0 0 ${100 - x}% 0)`;
  } else {
    clip = reverse ? `inset(0 0 0 ${100 - x}%)` : `inset(0 ${100 - x}% 0 0)`;
  }
  color.clipPath = clip;
  color.maskImage = mask;
  color.filter = kind === 'tint' ? `saturate(${Math.max(.10, p ** 2)})` : '';
  // Avoid faint seams at p=0 and p=1; keep the original image fully visible while idle.
  color.opacity = p <= 0 ? '0' : '1';
}

function makeStudy([id, title, hint, kind, options = {}]) {
  const sample = document.createElement('article');
  sample.className = 'wipe-study';
  sample.dataset.study = id;
  const header = document.createElement('div');
  const label = document.createElement('h3');
  label.textContent = `${id} — ${title}`;
  const replay = document.createElement('button');
  replay.type = 'button';
  replay.textContent = '再生';
  replay.setAttribute('aria-label', `${id} ${title}を再生`);
  header.append(label, replay);
  const caption = document.createElement('p');
  caption.textContent = hint;
  const strip = document.createElement('div');
  strip.className = 'wipe-study-strip';
  let lastMove, velocity = 0, lastIndex, pendingLeave, locked, replayToken = 0;
  const tracks = studyProjects.map(([id, name], index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', name);
    const base = new Image(608, 456);
    base.src = `/static/works/${id}.webp`;
    base.alt = '';
    base.loading = 'lazy';
    const color = new Image(608, 456);
    color.className = 'wipe-study-color';
    color.src = `/static/works/color/${id}.webp`;
    color.alt = '';
    color.loading = 'lazy';
    button.append(base, color);
    strip.append(button);
    return { button, color, index, axis: 'x', reverse: false, p: 0, frame: 0 };
  });
  sample.append(header, caption, strip);

  function animate(track, goal, entering) {
    cancelAnimationFrame(track.frame);
    const initial = track.p;
    const base = entering ? options.duration ?? 430 : options.exitDuration ?? 360;
    const duration = (slow.checked ? 2.5 : 1) * (entering && options.speed === 'pointer'
      ? Math.max(200, Math.min(690, 665 / (1 + velocity * 1.2))) : base);
    let start;
    const step = time => {
      start ??= time;
      const t = clamp01((time - start) / duration);
      let k = ease(t);
      if (kind === 'hold' && entering) k = t < .28 ? .14 * (t / .28) : .14 + .86 * ease((t - .28) / .72);
      if (kind === 'brake' && entering) k = 1 - (1 - t) ** 3.2;
      track.p = initial + (goal - initial) * k;
      studyPaint(track, kind, track.p, track.axis, track.reverse);
      if (t < 1) track.frame = requestAnimationFrame(step);
    };
    track.frame = requestAnimationFrame(step);
  }
  function direction(track, e) {
    const rect = track.button.getBoundingClientRect();
    const useNearest = options.direction === 'nearest' && e;
    if (lastIndex !== undefined && lastIndex !== track.index && options.direction === 'travel') {
      return { axis: 'x', reverse: track.index < lastIndex };
    }
    if (options.direction && e) {
      const dx = (e.clientX - rect.left) / rect.width - .5;
      const dy = (e.clientY - rect.top) / rect.height - .5;
      if (useNearest && Math.abs(dy) > Math.abs(dx)) return { axis: 'y', reverse: dy > 0 };
      return { axis: 'x', reverse: dx > 0 };
    }
    return { axis: 'x', reverse: false };
  }
  function leave(track, nextDirection = { axis: track.axis, reverse: track.reverse }) {
    clearTimeout(track.timer);
    const retreat = () => {
      // A completed reveal can leave through the opposite edge without a seam.
      // If interrupted midway, retract the visible shape instead of flipping it mid-frame.
      if (options.carry && track.p >= .998) {
        track.axis = nextDirection.axis;
        track.reverse = !nextDirection.reverse;
      }
      animate(track, 0, false);
    };
    if (options.linger) track.timer = setTimeout(retreat, options.linger * (slow.checked ? 2.5 : 1));
    else retreat();
  }
  function clearPending(nextDirection) {
    if (!pendingLeave) return;
    clearTimeout(pendingLeave.timer);
    leave(pendingLeave.track, nextDirection);
    pendingLeave = undefined;
  }
  function enter(track, e, forcedDirection) {
    const nextDirection = forcedDirection ?? direction(track, e);
    if (pendingLeave?.track === track) { clearTimeout(pendingLeave.timer); pendingLeave = undefined; }
    clearPending(nextDirection);
    clearTimeout(track.timer);
    if (track.p <= .002) Object.assign(track, nextDirection);
    lastIndex = track.index;
    animate(track, 1, true);
  }
  function queueLeave(track) {
    clearPending();
    if (!options.carry) { leave(track); return; }
    pendingLeave = { track, timer: setTimeout(() => clearPending(), 75) };
  }
  sample.addEventListener('pointermove', ({ clientX, clientY, timeStamp }) => {
    if (lastMove) {
      const dt = timeStamp - lastMove.t;
      if (dt > 0) velocity = dt < 165 ? Math.hypot(clientX - lastMove.x, clientY - lastMove.y) / dt : 0;
    }
    lastMove = { x: clientX, y: clientY, t: timeStamp };
  });
  for (const track of tracks) {
    track.button.addEventListener('pointerenter', e => {
      if (e.pointerType === 'touch') return;
      replayToken++;
      if (locked && locked !== track) leave(locked);
      locked = undefined;
      enter(track, e);
    });
    track.button.addEventListener('pointerleave', () => { if (locked !== track) queueLeave(track); });
    track.button.addEventListener('focus', () => { if (track.button.matches(':focus-visible')) enter(track); });
    track.button.addEventListener('blur', () => { if (locked !== track) queueLeave(track); });
    track.button.addEventListener('click', () => {
      replayToken++;
      if (locked === track) { locked = undefined; leave(track); return; }
      if (locked) leave(locked);
      locked = track;
      enter(track);
    });
  }
  replay.addEventListener('click', () => {
    const token = ++replayToken;
    const speed = slow.checked ? 2.5 : 1;
    const path = [0, 1, 2, 1, 0];
    locked = undefined;
    clearPending();
    for (const track of tracks) { clearTimeout(track.timer); animate(track, 0, false); }
    path.forEach((index, step) => setTimeout(() => {
      if (replayToken !== token) return;
      const previous = path[step - 1];
      const nextDirection = { axis: 'x', reverse: step > 0 && index < previous };
      if (previous !== undefined) leave(tracks[previous], nextDirection);
      if (options.speed === 'pointer') velocity = step < 2 ? .4 : 1.8;
      enter(tracks[index], undefined, options.direction ? nextDirection : undefined);
    }, speed * (60 + step * 510)));
    setTimeout(() => { if (replayToken === token) leave(tracks[0], { axis: 'x', reverse: true }); }, speed * 2710);
  });
  return sample;
}

for (const [name, variants] of studyGroups) {
  const group = document.createElement('section');
  const heading = document.createElement('h2');
  heading.textContent = name;
  const grid = document.createElement('div');
  grid.className = 'wipe-study-grid';
  for (const variant of variants) grid.append(makeStudy(variant));
  group.append(heading, grid);
  studyRoot.append(group);
}

// The print is a registered image of the artwork, not a texture drawn over it.
const printGrid = document.querySelector('[data-print-studies]');
const offshootGrid = document.querySelector('[data-print-offshoots]');
const printFocusGrid = document.querySelector('[data-print-focus]');
const printVariants = [
  ['R0', '対照：フェード', '網点を挟まず、元の色へ直接切り替える。', 'base'],
  ['R1', '網点を挟んで元の色へ', '赤インクと紙色で刷った状態を一拍見せ、それから元の色へ。', 'dots'],
  ['R2', '赤い網点で止める', 'ホバー時の最終状態を赤い2色刷りにする。元の色には戻さない。', 'hold'],
  ['R3', '網点なしの2色刷り', 'R1と同じ速度。赤い中間状態だけを、なめらかな濃淡に変える。', 'smooth'],
  ['R4', '網点の帯が先に通る', '写真の構図を保ったまま、赤い網点の帯が色の境目として進む。', 'sweep'],
];
const printOffshoots = [
  ['R5', '斜めの帯', '斜めの網点が左から走り、その傾きのまま元の色が続く。', 'slash'],
  ['R6', '下から持ち上がる帯', '画像は動かさず、網点と色だけが下から上へ。', 'rise'],
  ['R7', 'リング', 'ホバーの入口から網点の円が開く。元の色があとを追い、網点は輪に見える。', 'ring'],
  ['R8', '中央から両開き', '中央の筋が二つの帯に分かれ、左右の端へ抜ける。', 'doors'],
  ['R9', '赤い帯だけ通過', '網点の帯は通るが、その跡は低彩度のまま。', 'pass'],
  ['R10', 'カーソルで帯を送る', '画像の上を左右になぞると、網点と元の色の境界がその場で進んだり戻ったりする。', 'scrub'],
];
const printFocus = [
  ['R7a', '幅の揃ったリング', '網点の輪が細く一定の幅を保って広がる。輪の内側は元の色。', 'ring-steady'],
  ['R7b', '赤い輪だけが通る', '広がり方はR7aと同じ。輪が通り過ぎると、低彩度に戻る。', 'ring-pass'],
  ['R10a', '色が少し遅れて追う', '網点は先に動き、元の色は追い付く。カーソルを止めた瞬間にも差が見える。', 'scrub-glide'],
  ['R10b', '丸い窓がついてくる', 'カーソルの近くにだけ元の色が戻る。その外周は赤い網点。', 'print-lens'],
];
function buildPrintSamples(variants, container) {
  return variants.map(([id, title, copy, kind]) => makePrintSample(id, title, copy, kind, container));
}
function makePrintSample(id, title, copy, kind, container) {
  const sample = template.content.firstElementChild.cloneNode(true);
  sample.dataset.print = kind;
  const washRing = kind === 'ring-steady' || kind === 'ring-pass';
  const front = ['sweep', 'slash', 'rise', 'ring', 'doors', 'scrub', 'scrub-glide'].includes(kind) || washRing;
  const lens = kind === 'print-lens';
  const interactive = ['scrub', 'scrub-glide', 'print-lens'].includes(kind);
  if (front || lens) sample.dataset.front = '';
  if (interactive && !lens) sample.dataset.scrub = '';
  sample.querySelector('h2').textContent = id + ' — ' + title;
  sample.querySelector('p').textContent = copy;
  const button = sample.querySelector('.motion-photo');
  const [base, color] = button.children;
  const print = new Image(304, 228);
  print.className = 'motion-print-layer';
  print.alt = '';
  if (kind !== 'base') button.append(print);
  container.append(sample);

  let runs = [], pinned = false, scrubbing = false;
  let followFrame = 0, followTime, scrubTarget = 0, printFront = 0, colorFront = 0;
  const layers = kind === 'base' ? [color] : [color, print];
  function stop() {
    cancelAnimationFrame(followFrame);
    followFrame = 0;
    followTime = undefined;
    for (const motion of runs) motion.cancel();
    runs = [];
    if (scrubbing) {
      for (const layer of layers) { layer.style.opacity = ''; layer.style.clipPath = ''; }
      scrubbing = false;
    }
  }
  function sweepClip(p, origin) {
    const n = clamp01(p) * 100;
    if (kind === 'slash') {
      const edge = -34 + p * 134;
      return `polygon(-100% 0,${edge + 34}% 0,${edge}% 100%,-100% 100%)`;
    }
    if (kind === 'rise') return `inset(${100 - n}% 0 0)`;
    if (kind === 'doors') return `inset(0 ${(100 - n) / 2}% 0 ${(100 - n) / 2}%)`;
    if (kind === 'ring') {
      const [x, y] = origin;
      // The outer front and inner front use the same center and the actual far corner.
      const r = Math.hypot(button.clientWidth * Math.max(x, 1 - x), button.clientHeight * Math.max(y, 1 - y));
      return `circle(${p * (r + 2)}px at ${x * 100}% ${y * 100}%)`;
    }
    return `inset(0 ${100 - n}% 0 0)`;
  }
  function circleClip(radius, [x, y]) {
    return `circle(${radius}px at ${x * 100}% ${y * 100}%)`;
  }
  function setPrintClips(outer, inner) {
    print.style.opacity = '1';
    print.style.clipPath = outer;
    color.style.opacity = '1';
    color.style.clipPath = inner;
  }
  function lagTick(time) {
    const delta = Math.min(48, time - (followTime ?? time - 16));
    followTime = time;
    const scale = slow.checked ? 2.5 : 1;
    printFront += (scrubTarget - printFront) * (1 - Math.exp(-delta / (29 * scale)));
    colorFront += (scrubTarget - .24 - colorFront) * (1 - Math.exp(-delta / (97 * scale)));
    // On the way back, don't let the slower color front overtake the print front.
    setPrintClips(sweepClip(printFront), sweepClip(Math.min(colorFront, printFront - .075)));
    if (Math.abs(scrubTarget - printFront) + Math.abs(scrubTarget - .24 - colorFront) > .001) {
      followFrame = requestAnimationFrame(lagTick);
    } else { followFrame = 0; followTime = undefined; }
  }
  function showScrub(event) {
    const rect = button.getBoundingClientRect();
    const x = clamp01((event.clientX - rect.left) / rect.width);
    const y = clamp01((event.clientY - rect.top) / rect.height);
    if (!scrubbing) {
      stop();
      printFront = x * 1.24;
      colorFront = printFront - .24;
    }
    scrubbing = true;
    if (lens) {
      const short = Math.min(rect.width, rect.height);
      setPrintClips(circleClip(short * .32, [x, y]), circleClip(short * .205, [x, y]));
    } else if (kind === 'scrub-glide') {
      scrubTarget = x * 1.24;
      if (!followFrame) followFrame = requestAnimationFrame(lagTick);
    } else {
      setPrintClips(sweepClip(x * 1.24), sweepClip(x * 1.24 - .24));
    }
  }
  function tween(layer, keyframes, duration, delay = 0, easing = 'linear') {
    const scale = slow.checked ? 2.5 : 1;
    runs.push(layer.animate(keyframes, { duration: duration * scale, delay: delay * scale, fill: 'forwards', easing }));
  }
  function enter(event) {
    stop();
    if (kind === 'base') {
      tween(color, [{ opacity: 0 }, { opacity: 1 }], 340, 0, 'ease-in-out');
    } else if (kind === 'hold') {
      tween(print, [{ opacity: 0 }, { opacity: 1 }], 280, 0, 'ease-in-out');
    } else if (front || lens) {
      const rect = button.getBoundingClientRect();
      const origin = event?.type === 'pointerenter' ? [
        clamp01((event.clientX - rect.left) / rect.width),
        clamp01((event.clientY - rect.top) / rect.height),
      ] : [.28, .62];
      if (washRing) {
        const [x, y] = origin;
        const width = Math.min(rect.width, rect.height) * .115;
        const distance = Math.hypot(rect.width * Math.max(x, 1 - x), rect.height * Math.max(y, 1 - y)) + 2;
        const stopAt = 660 * distance / (distance + width);
        const delay = 660 - stopAt;
        tween(print, [{ opacity: 1, clipPath: circleClip(0, origin) }, { opacity: 1, clipPath: circleClip(distance + width, origin) }], 660);
        tween(color, [{ opacity: 1, clipPath: circleClip(0, origin) }, { opacity: 1, clipPath: circleClip(distance, origin) }], stopAt, delay);
      } else if (lens) {
        const short = Math.min(rect.width, rect.height);
        const route = [[.2, .64], [.51, .38], [.8, .58]];
        for (const [layer, radius] of [[print, short * .32], [color, short * .205]]) {
          tween(layer, [
            { opacity: 1, clipPath: circleClip(0, route[0]) },
            ...route.map((point, i) => ({ opacity: 1, clipPath: circleClip(radius, point), offset: [.18, .5, 1][i] })),
          ], 820, 0, 'ease-in-out');
        }
      } else {
        const frames = [{ opacity: 1, clipPath: sweepClip(0, origin) }, { opacity: 1, clipPath: sweepClip(1, origin) }];
        const duration = kind === 'ring' || kind === 'doors' ? 570 : 520;
        const ease = 'cubic-bezier(.33,.18,.35,1)';
        // Draw the color above the print using the same front a beat later.
        tween(print, frames, duration, 0, ease);
        tween(color, frames, duration, kind === 'scrub-glide' ? 205 : 135, ease);
      }
    } else if (kind === 'pass') {
      tween(print, [
        { opacity: 1, clipPath: 'inset(0 100% 0 0)' },
        { opacity: 1, clipPath: 'inset(0 74% 0 0)', offset: .2 },
        { opacity: 1, clipPath: 'inset(0 0 0 74%)', offset: .8 },
        { opacity: 1, clipPath: 'inset(0 0 0 100%)' },
      ], 660, 0, 'cubic-bezier(.33,.18,.35,1)');
    } else {
      tween(print, [
        { opacity: 0, easing: 'ease-out' },
        { opacity: 1, offset: .29 },
        { opacity: 1, offset: .59, easing: 'ease-in-out' },
        { opacity: 0 },
      ], 770);
      tween(color, [{ opacity: 1 }, { opacity: 1 }], 65, 350);
    }
  }
  function exit() {
    const values = layers.map(layer => {
      const { opacity, clipPath } = getComputedStyle(layer);
      return { opacity, clipPath };
    });
    const completed = runs.some(run => run.effect.target === color && run.playState === 'finished');
    stop();
    // Once the color covers the whole frame, return without uncovering a second red pass.
    if (front && completed) values[1].opacity = '0';
    layers.forEach((layer, i) => tween(layer, [values[i], { ...values[i], opacity: 0 }], 235));
  }
  function load() {
    const [key, title, tag] = projects.find(([key]) => key === picker.value);
    stop();
    base.src = '/static/works/' + key + '.webp';
    color.src = '/static/works/' + (kind === 'ring-pass' ? '' : 'color/') + key + '.webp';
    if (kind !== 'base') print.src = '/_preview/works-motion/print/' + (kind === 'smooth' ? 'smooth-' : 'dots-') + key + '.png';
    sample.querySelector('[data-title]').textContent = title;
    sample.querySelector('[data-tag]').textContent = tag;
    button.setAttribute('aria-label', title + '：2色刷りのモーションを再生');
    button.setAttribute('aria-pressed', 'false');
    pinned = false;
  }
  button.addEventListener('pointerenter', event => {
    if (event.pointerType === 'touch' || pinned) return;
    if (interactive) showScrub(event); else enter(event);
  });
  if (interactive) button.addEventListener('pointermove', event => {
    if (!pinned && event.pointerType !== 'touch') showScrub(event);
  });
  button.addEventListener('pointerleave', () => { if (!pinned) exit(); });
  button.addEventListener('focus', () => { if (button.matches(':focus-visible') && !pinned) enter(); });
  button.addEventListener('blur', () => { if (!pinned) exit(); });
  button.addEventListener('click', () => {
    pinned = !pinned;
    button.setAttribute('aria-pressed', String(pinned));
    if (pinned) enter(); else exit();
  });
  load();
  return { enter, exit, load };
}
const printSamples = buildPrintSamples(printVariants, printGrid);
const offshootSamples = buildPrintSamples(printOffshoots, offshootGrid);
const focusSamples = buildPrintSamples(printFocus, printFocusGrid);
function addPrintReplay(container, control, samples) {
  let timer;
  const clear = () => clearTimeout(timer);
  container.addEventListener('pointerdown', clear);
  picker.addEventListener('change', () => { clear(); for (const print of samples) print.load(); });
  document.querySelector(control).addEventListener('click', () => {
    clear();
    for (const print of samples) print.enter();
    timer = setTimeout(() => { for (const print of samples) print.exit(); }, 1420 * (slow.checked ? 2.5 : 1));
  });
}
addPrintReplay(printGrid, '[data-print-replay]', printSamples);
addPrintReplay(offshootGrid, '[data-print-offshoot-replay]', offshootSamples);
addPrintReplay(printFocusGrid, '[data-print-focus-replay]', focusSamples);

// Compare independent responses to movement, not just new masks for a full-card reveal.
const imageStudyGrid = document.querySelector('[data-image-studies]');
const canvasWidth = 304, canvasHeight = 228;
const imageStudyFrames = [
  ['off', 'J0 — 対照：低彩度のまま', '参照用。画像は動かず、色も変わらない。'],
  ['trace', 'J1 — 赤い網点の残像', 'なぞった跡だけが赤い2色刷りに変わり、少し遅れて消える。'],
  ['stamp', 'J2 — 網点が点々と刷られる', '動いた距離に合わせて網点の小さな版が転写される。止めると増えない。'],
  ['paint', 'J3 — 元の色を塗っていく', 'なぞった部分だけ元の色が戻る。触れているあいだは跡が残る。'],
  ['crop', 'J4 — 写真の余白まで開く', '低彩度のまま、左右に切れていた範囲が開く。カーソルで切り取る位置も少し動く。'],
];
const imageStudySamples = imageStudyFrames.map(([kind, label, hint]) => {
  const sample = template.content.firstElementChild.cloneNode(true);
  sample.dataset.imageStudy = kind;
  sample.querySelector('h2').textContent = label;
  sample.querySelector('p').textContent = hint;
  const button = sample.querySelector('.motion-photo');
  const [base, reference] = button.children;
  reference.remove();
  if (kind === 'off') {
    button.disabled = true;
    button.removeAttribute('aria-pressed');
  } else button.removeAttribute('aria-pressed');
  const canvas = document.createElement('canvas');
  canvas.width = canvasWidth;
  canvas.height = canvasHeight;
  canvas.setAttribute('aria-hidden', 'true');
  const texture = new Image();
  const brush = ['trace', 'stamp', 'paint'].includes(kind);
  if (brush) button.append(canvas);
  const ctx = brush ? canvas.getContext('2d') : null;
  imageStudyGrid.append(sample);

  let trail = [], previous, lastStamp, playFrame = 0, fadeFrame = 0;
  let paintExit, cropTimer;
  const speed = () => slow.checked ? 2.5 : 1;
  const decay = age => age < .18 ? 1 : 1 - ease(clamp01((age - .18) / .82));
  function draw(now) {
    fadeFrame = 0;
    ctx.clearRect(0, 0, canvasWidth, canvasHeight);
    if (!texture.complete || !texture.naturalWidth) return;
    let fading = false;
    trail = trail.filter(visit => visit.expires === undefined || now < visit.expires);
    for (const visit of trail) {
      const { x, y, ttl, expires } = visit;
      const age = expires === undefined ? 0 : clamp01(1 - (expires - now) / ttl);
      fading ||= expires !== undefined;
      const alpha = decay(age);
      if (kind === 'stamp') {
        ctx.fillStyle = `rgba(0,0,0,${alpha})`;
        ctx.fillRect(Math.round(x / 4) * 4 - 12, Math.round(y / 4) * 4 - 12, 24, 24);
      } else {
        const width = kind === 'paint' ? 29 : 25;
        const fill = ctx.createRadialGradient(x, y, width * .44, x, y, width);
        fill.addColorStop(0, `rgba(0,0,0,${alpha})`);
        fill.addColorStop(1, 'transparent');
        ctx.fillStyle = fill;
        ctx.fillRect(x - width, y - width, width * 2, width * 2);
      }
    }
    ctx.globalCompositeOperation = 'source-in';
    ctx.drawImage(texture, 0, 0, canvasWidth, canvasHeight);
    ctx.globalCompositeOperation = 'source-over';
    if (fading) fadeFrame = requestAnimationFrame(draw);
  }
  function schedule() { if (brush && !fadeFrame) fadeFrame = requestAnimationFrame(draw); }
  function place(x, y, now) {
    const ttl = (kind === 'stamp' ? 640 : 440) * speed();
    if (kind === 'stamp') {
      const firstStamp = !lastStamp;
      if (firstStamp) lastStamp = [x, y];
      const [px, py] = lastStamp;
      const dx = x - px, dy = y - py, distance = Math.hypot(dx, dy);
      for (let d = firstStamp ? 0 : 26; d <= distance; d += 26) {
        const k = distance ? d / distance : 0;
        lastStamp = [px + dx * k, py + dy * k];
        trail.push({ x: lastStamp[0], y: lastStamp[1], ttl, expires: now + ttl });
      }
    } else {
      const [px, py] = previous ?? [x, y];
      const count = Math.max(1, Math.ceil(Math.hypot(x - px, y - py) / 9));
      for (let i = 1; i <= count; i++) {
        trail.push({ x: px + (x - px) * i / count, y: py + (y - py) * i / count, ttl, expires: kind === 'paint' ? undefined : now + ttl });
      }
    }
    if (trail.length > 850) trail.splice(0, trail.length - 850);
    previous = [x, y];
    schedule();
  }
  function point(x, y, now) {
    if (brush) place(x, y, now);
    if (kind === 'crop') {
      button.style.setProperty('--study-pan', `${(x / canvasWidth - .5) * -10}%`);
      button.dataset.open = '';
    }
  }
  function depart() {
    previous = lastStamp = undefined;
    if (kind === 'crop') { delete button.dataset.open; button.style.removeProperty('--study-pan'); }
    if (kind === 'paint') {
      clearTimeout(paintExit);
      paintExit = setTimeout(() => {
        const ttl = 360 * speed();
        const now = performance.now();
        for (const visit of trail) if (visit.expires === undefined) Object.assign(visit, { ttl, expires: now + ttl });
        schedule();
      }, 180);
    }
  }
  function reset() {
    cancelAnimationFrame(playFrame);
    cancelAnimationFrame(fadeFrame);
    playFrame = fadeFrame = 0;
    clearTimeout(paintExit);
    clearTimeout(cropTimer);
    previous = lastStamp = undefined;
    trail = [];
    if (brush) ctx.clearRect(0, 0, canvasWidth, canvasHeight);
    delete button.dataset.open;
    button.style.removeProperty('--study-pan');
  }
  function replay() {
    reset();
    if (kind === 'off') return;
    if (kind === 'crop') {
      point(canvasWidth * .37, 0, performance.now());
      cropTimer = setTimeout(() => { cropTimer = undefined; depart(); }, 1100 * speed());
      return;
    }
    let start;
    function step(now) {
      start ??= now;
      const p = clamp01((now - start) / (820 * speed()));
      point(canvasWidth * (.09 + .82 * p), canvasHeight * (.5 + .24 * Math.sin(p * Math.PI * 2 - .6)), now);
      if (p < 1) playFrame = requestAnimationFrame(step);
      else { playFrame = 0; depart(); }
    }
    playFrame = requestAnimationFrame(step);
  }
  function follow(event) {
    if (event.pointerType === 'touch') return;
    if (playFrame || cropTimer) reset();
    clearTimeout(paintExit);
    const rect = button.getBoundingClientRect();
    const x = canvasWidth * clamp01((event.clientX - rect.left) / rect.width);
    const y = canvasHeight * clamp01((event.clientY - rect.top) / rect.height);
    // Repeated events without displacement shouldn't keep re-inking a spot.
    if (!previous || Math.hypot(x - previous[0], y - previous[1]) > 1 || !brush) point(x, y, performance.now());
  }
  if (kind !== 'off') {
    button.addEventListener('pointerenter', follow);
    button.addEventListener('pointermove', follow);
    button.addEventListener('pointerleave', depart);
    button.addEventListener('click', replay);
  }
  function load() {
    reset();
    const [key, title, tag] = projects.find(([key]) => key === picker.value);
    base.src = `/static/works/${key}.webp`;
    if (brush) texture.src = kind === 'paint' ? `/static/works/color/${key}.webp` : `/_preview/works-motion/print/dots-${key}.png`;
    sample.querySelector('[data-title]').textContent = title;
    sample.querySelector('[data-tag]').textContent = tag;
    button.setAttribute('aria-label', kind === 'off' ? title : `${title}：${label}を試す`);
  }
  texture.addEventListener('load', schedule);
  load();
  return { load, replay };
});
picker.addEventListener('change', () => imageStudySamples.forEach(sample => sample.load()));
document.querySelector('[data-image-studies-replay]').addEventListener('click', () => imageStudySamples.forEach(sample => sample.replay()));

const frameGrid = document.querySelector('[data-frame-studies]');
const frameVariants = [
  ['pull', 'K1 — ふちが指に引かれる', 'カーソルに近い辺だけが写真の内側へしなる。中央に戻ると、ふちはまっすぐに戻る。'],
  ['relay', 'K2 — 縦横に弾みが伝わる', '右へ渡れば左右の辺、下へ渡れば上下の辺。向かい合うふちが順にしなる。'],
  ['corner', 'K3 — 斜めでは角からしなる', '縦横はK2と同じ。斜めに渡ると、向かい合う角の両辺が一緒にしなる。'],
  ['echo', 'K4 — 反対側まで余韻が残る', '入口の辺が弾んだあと、同じ写真の反対側が小さくしなる。'],
  ['custard', 'K5 — もっちり沈む', '入った辺から両隣の辺にしなりが広がる。全体が一度だけむにっと縮んで戻る。'],
  ['jiggle', 'K6 — ぷるんと二揺れ', '最初の弾みのあとに、小さな揺れがもう一度だけ残る。'],
  ['ripple', 'K7 — ふちを回り込む', '触れた辺から、弱い揺れが時計回りにふちを伝う。'],
];
const k5f = { spring: .061, damping: .72, coupling: .033, corner: .27, boost: .60, time: 1.52, exitPower: 6.5 };
const shallower = ratio => ({ ...k5f, boost: k5f.boost * ratio, exitPower: k5f.exitPower * ratio });
const puddingFrames = {
  custard: { spring: .061, damping: .72, coupling: .033, corner: .27, boost: 1.22 },
  jiggle: { spring: .135, damping: .86, coupling: .009, corner: .27, boost: 1.12 },
  ripple: { spring: .128, damping: .77, coupling: .005, corner: .15, boost: .90 },
  shallow: { spring: .061, damping: .72, coupling: .033, corner: .27, boost: .72 },
  unhurried: { spring: .061, damping: .72, coupling: .033, corner: .27, boost: 1.22, time: 1.52 },
  shallowUnhurried: k5f,
  shallow75: shallower(.75),
  shallow55: shallower(.55),
  shallow35: shallower(.35),
  shallow18: shallower(.18),
  broad: { spring: .065, damping: .73, coupling: .079, corner: .56, boost: 1.30 },
  fingertip: { spring: .065, damping: .72, coupling: .012, corner: 0, boost: 1.22, span: .53 },
  deep: { spring: .051, damping: .73, coupling: .034, corner: .33, boost: 1.56 },
};
const frameWidth = 304, frameHeight = 228;
const svgNS = 'http://www.w3.org/2000/svg';
const controlPoints = [[0, 0], [152, 0], [304, 0], [304, 114], [304, 228], [152, 228], [0, 228], [0, 114]];
const edgePoints = [1, 3, 5, 7];
const inward = [[0, 1], [-1, 0], [0, -1], [1, 0]];
function svgNode(tag, attrs = {}) {
  const node = document.createElementNS(svgNS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}
function makeElasticFrame(project, variant, index, mount = 'swatch') {
  const [key, title] = project;
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-label', `${title}：画像の枠の動きを試す`);
  const svg = svgNode('svg', { viewBox: `0 0 ${frameWidth} ${frameHeight}`, 'aria-hidden': 'true' });
  const id = `elastic-${mount}-${variant}-${index}`;
  const defs = svgNode('defs');
  const clip = svgNode('clipPath', { id });
  const shape = svgNode('path');
  clip.append(shape);
  defs.append(clip);
  const photo = svgNode('g', { 'clip-path': `url(#${id})` });
  const imageGroup = svgNode('g', { class: 'frame-image-content' });
  imageGroup.append(
    svgNode('image', { href: `/static/works/${key}.webp`, width: frameWidth, height: frameHeight }),
    svgNode('image', { href: `/static/works/color/${key}.webp`, width: frameWidth, height: frameHeight, class: 'elastic-frame-color' }),
  );
  photo.append(imageGroup);
  svg.append(defs, photo);
  button.append(svg);

  const feel = puddingFrames[variant];
  const springs = inward.map(() => ({ bend: 0, velocity: 0, target: 0, along: .5, aim: .5 }));
  let animation = 0, lastTick, colorTimer;
  let pendingRipples = [];
  function flashColor(duration) {
    clearTimeout(colorTimer);
    button.dataset.color = '';
    colorTimer = setTimeout(() => { delete button.dataset.color; }, duration);
  }
  function render() {
    const points = controlPoints.map(p => [...p]);
    for (const [i, spring] of springs.entries()) {
      const p = points[edgePoints[i]], [nx, ny] = inward[i];
      const along = Math.max(.16, Math.min(.84, spring.along));
      if (nx) p[1] = frameHeight * along;
      else p[0] = frameWidth * along;
      p[0] += nx * spring.bend * 2;
      p[1] += ny * spring.bend * 2;
    }
    if (feel) {
      // The corners yield a little too, rather than pinning the edges to a stiff rectangle.
      for (let i = 0; i < 4; i++) {
        for (const edge of [i, (i + 3) % 4]) {
          const [nx, ny] = inward[edge];
          const bend = Math.max(0, springs[edge].bend) * feel.corner;
          points[2 * i][0] += nx * bend;
          points[2 * i][1] += ny * bend;
        }
      }
    }
    const point = p => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`;
    const segments = edgePoints.map((i, edge) => {
      const end = points[(i + 1) % 8];
      if (!feel?.span) return `Q ${point(points[i])} ${point(end)}`;
      // Localized version: straight sides ease smoothly into the dip and back out.
      const start = controlPoints[i - 1];
      const spring = springs[edge], half = feel.span / 2;
      const along = Math.max(half, Math.min(1 - half, spring.along));
      const [nx, ny] = inward[edge];
      const at = (t, b = 0) => [start[0] + (end[0] - start[0]) * t + nx * b, start[1] + (end[1] - start[1]) * t + ny * b];
      const depth = spring.bend;
      return `L ${point(at(along - half))} C ${point(at(along - half * .53))} ${point(at(along - half * .54, depth))} ${point(at(along, depth))} C ${point(at(along + half * .54, depth))} ${point(at(along + half * .53))} ${point(at(along + half))} L ${point(end)}`;
    });
    shape.setAttribute('d', `M ${point(points[0])} ${segments.join(' ')} Z`);
  }
  function step(now) {
    animation = 0;
    const dt = Math.min(25, now - (lastTick ?? now - 16)) / ((slow.checked ? 38 : 16) * (feel?.time ?? 1));
    lastTick = now;
    let energy = 0;
    const bends = feel && springs.map(spring => spring.bend);
    for (const [i, spring] of springs.entries()) {
      const restingForce = (spring.target - spring.bend) * (feel?.spring ?? .18);
      const pressure = feel ? (bends[(i + 3) % 4] + bends[(i + 1) % 4] - 2 * bends[i]) * feel.coupling : 0;
      spring.velocity = (spring.velocity + (restingForce + pressure) * dt) * ((feel?.damping ?? .76) ** dt);
      spring.bend += spring.velocity * dt;
      spring.along += (spring.aim - spring.along) * (1 - .7 ** dt);
      energy += Math.abs(spring.velocity) + Math.abs(spring.target - spring.bend) + 4 * Math.abs(spring.aim - spring.along);
    }
    if (energy > .06) animation = requestAnimationFrame(step);
    else {
      for (const spring of springs) { spring.velocity = 0; spring.bend = spring.target; spring.along = spring.aim; }
      lastTick = undefined;
    }
    render();
  }
  function start() { if (!animation) animation = requestAnimationFrame(step); }
  function follow(x, y) {
    const distance = [y, 1 - x, 1 - y, x];
    for (const [i, spring] of springs.entries()) {
      const proximity = Math.max(0, 1 - distance[i] / .31);
      spring.target = 24 * proximity ** 1.5;
      spring.aim = i % 2 ? y : x;
    }
    start();
  }
  function release() { for (const spring of springs) spring.target = 0; start(); }
  function kick(edge, along = .5, power = 12) {
    const spring = springs[edge];
    spring.aim = along;
    if (Math.abs(spring.bend) < .1) spring.along = along;
    spring.target = 0;
    spring.velocity = Math.min(variant === 'deep' ? 25 : 19, spring.velocity + power);
    start();
  }
  function transfer(edge, along, power) {
    for (const timer of pendingRipples) clearTimeout(timer);
    pendingRipples = [];
    kick(edge, along, power * (feel?.boost ?? 1));
    if (variant !== 'ripple') return;
    // Carry the impulse around this photo’s perimeter, not between independent graphic layers.
    for (let step = 1; step <= 3; step++) {
      pendingRipples.push(setTimeout(() => {
        kick((edge + step) % 4, .46, power * [0, .60, .40, .25][step]);
      }, step * 58 * (slow.checked ? 2.5 : 1)));
    }
  }
  render();
  return { button, follow, release, kick, transfer, flashColor };
}
for (const [variant, label, description] of frameVariants) {
  const sample = document.createElement('section');
  sample.className = 'elastic-frame-study';
  sample.dataset.frameStudy = variant;
  if (variant === 'custard') sample.id = 'pudding-frames';
  const title = document.createElement('h3');
  title.textContent = label;
  const copy = document.createElement('p');
  copy.textContent = description;
  const strip = document.createElement('div');
  strip.className = 'elastic-frame-strip';
  const replay = document.createElement('button');
  replay.type = 'button';
  replay.textContent = variant === 'pull' ? '横になぞる動きを再生' : '画像を渡る動きを再生';
  sample.append(title, copy, strip, replay);
  frameGrid.append(sample);

  const frameProjects = variant === 'pull' ? studyProjects : [projects[0], projects[3], projects[4], projects[2]];
  const cards = frameProjects.map((project, index) => makeElasticFrame(project, variant, index));
  let recent, token = 0;
  const edgeAlong = (edge, x, y) => edge % 2 ? y : x;
  const normalized = (button, event) => {
    const box = button.getBoundingClientRect();
    return [clamp01((event.clientX - box.left) / box.width), clamp01((event.clientY - box.top) / box.height)];
  };
  const nearest = (x, y) => {
    const distances = [y, 1 - x, 1 - y, x];
    return distances.indexOf(Math.min(...distances));
  };
  function crossing(from, to, fallback, x, y) {
    const dx = (to % 2) - (from % 2);
    const dy = Math.floor(to / 2) - Math.floor(from / 2);
    const horizontal = dx > 0 ? 3 : 1;
    const vertical = dy > 0 ? 0 : 2;
    const h = [horizontal, dy > 0 ? .22 : .78];
    const v = [vertical, dx > 0 ? .22 : .78];
    if (dx && dy && variant === 'corner') return [h, v];
    if (dx && dy) return [[fallback, edgeAlong(fallback, x, y)]];
    const edge = dx ? horizontal : vertical;
    return [[edge, edgeAlong(edge, x, y)]];
  }
  function arrived(card, entry, power, echo = false) {
    for (const [edge, along] of entry) card.transfer(edge, along, power * (entry.length > 1 ? .86 : 1));
    if (variant === 'echo' && echo) {
      const [[edge, along]] = entry;
      const run = token;
      setTimeout(() => { if (run === token) card.kick((edge + 2) % 4, along, 6); }, slow.checked ? 225 : 90);
    }
  }
  for (const [index, card] of cards.entries()) {
    const { button } = card;
    strip.append(button);
    button.addEventListener('pointerenter', event => {
      if (event.pointerType === 'touch') return;
      token++;
      const [x, y] = normalized(button, event);
      if (variant === 'pull') card.follow(x, y);
      else {
        const paired = recent && recent.index !== index && performance.now() - recent.at < 280;
        const fallback = nearest(x, y);
        const entry = paired ? crossing(recent.index, index, fallback, x, y) : [[fallback, edgeAlong(fallback, x, y)]];
        if (entry.length > 1) {
          // The first edge already reacted on exit. Add its neighbor to emphasize the corner.
          const [[e1, k1], [e2, k2]] = entry;
          if ((e1 + 2) % 4 !== recent.edge) cards[recent.index].kick((e1 + 2) % 4, 1 - k1, 8);
          if ((e2 + 2) % 4 !== recent.edge) cards[recent.index].kick((e2 + 2) % 4, 1 - k2, 8);
        }
        arrived(card, entry, paired ? 15 : 11, paired);
      }
    });
    if (variant === 'pull') button.addEventListener('pointermove', event => {
      if (event.pointerType !== 'touch') card.follow(...normalized(button, event));
    });
    button.addEventListener('pointerleave', event => {
      if (event.pointerType === 'touch') return;
      const [x, y] = normalized(button, event);
      const edge = nearest(x, y);
      if (variant === 'pull') card.release();
      else card.kick(edge, edgeAlong(edge, x, y), 8);
      recent = { index, edge, at: performance.now() };
    });
    button.addEventListener('click', () => {
      token++;
      card.transfer(3, .5, 15);
      card.flashColor(slow.checked ? 1100 : 560);
    });
  }
  replay.addEventListener('click', () => {
    const run = ++token;
    const pace = slow.checked ? 2.5 : 1;
    const route = variant === 'pull' ? [0, 1, 2] : variant === 'corner' ? [0, 3, 2, 1, 0] : [0, 1, 3, 2, 0];
    route.forEach((index, i) => setTimeout(() => {
      if (run !== token) return;
      const card = cards[index];
      card.flashColor(285 * pace);
      if (variant === 'pull') {
        card.follow(.05, .52);
        setTimeout(() => { if (run === token) card.release(); }, 142 * pace);
      } else {
        const previous = route[i - 1];
        const entry = i ? crossing(previous, index, 3, .5, .5) : [[3, .5]];
        if (i) for (const [edge, along] of entry) cards[previous].kick((edge + 2) % 4, entry.length > 1 ? 1 - along : along, 10);
        arrived(card, entry, 15, i > 0);
      }
    }, i * 285 * pace));
  });
}

const homeFrameList = document.querySelector('[data-home-frame-cards]');
const homeFrameScroller = document.querySelector('#home-work-scroller');
const homeFrameChoice = document.querySelector('[data-home-frame-choice]');
const homeFrameNote = document.querySelector('[data-home-frame-note]');
const homeFrameVariants = [
  ['custard', 'K5 — 基準', '角にも力が伝わり、全体が一度沈んで戻る。'],
  ['shallow', 'K5a — 浅く沈む', '沈む範囲はK5と同じ。深さだけを控えめに。'],
  ['unhurried', 'K5b — ゆっくり戻る', '深さと形はK5と同じ。沈み始めから戻るまでを約1.5倍の時間で。'],
  ['broad', 'K5c — 肩まで沈む', '隣の辺と角も引き込まれて、広い範囲が一緒に沈む。'],
  ['fingertip', 'K5d — 触れたところにくぼむ', '角は動かさず、カーソルが横切った位置の近くだけが沈む。'],
  ['deep', 'K5e — 深くむにっと', '範囲はK5に近いまま、ひと回り深く沈んでから戻る。'],
  ['shallowUnhurried', 'K5f — 浅く、ゆっくり', 'ゆっくりしたテンポはそのままに、入るときも離れるときも沈みを控えめに。'],
  ['shallow75', 'K5f-1 — 75%', '直前のK5fと同じテンポで、沈みの深さを約4分の3に。'],
  ['shallow55', 'K5f-2 — 55%', '直前のK5fの約半分。形はそのまま、浅さだけを変えています。'],
  ['shallow35', 'K5f-3 — 35%', '直前のK5fの約3分の1。色の変化を邪魔しない程度に。'],
  ['shallow18', 'K5f-4 — 18%', '輪郭がごくわずかに反応するだけ。'],
];
const homeFrameDetails = [
  ['2026-10', '高専プロコン'], ['2025-08', '個人開発'], ['2025-11', 'PixelArt'], ['2025-05', 'DevCamp'], ['2025-03', '組み込み'],
];
const coolFrameVariants = [
  ['color-only', 'L0 — 色だけ戻る', '今のHomeを比較の基準に。枠も写真も動かさず、元の色だけが戻る。'],
  ['image-in', 'L1 — 枠の中で少し寄る', '枠は固定。元の色が戻りながら、写真の中だけが少し寄る。'],
  ['title-rule', 'L2 — 作品名に赤い線', '枠も写真も動かず、元の色が戻る。同時に作品名の下に細い赤線が走る。'],
  ['image-out', 'L3 — 少し引いて見せる', 'はじめは少し寄った写真。ホバーすると元の色と、端に隠れていた範囲が見える。'],
];
const homeChoices = [...coolFrameVariants, ...homeFrameVariants];
for (const [label, variants] of [['L｜枠を固定する', coolFrameVariants], ['K5｜枠が沈む', homeFrameVariants]]) {
  const group = document.createElement('optgroup');
  group.label = label;
  for (const [id, title] of variants) group.append(new Option(title, id));
  homeFrameChoice.append(group);
}
homeFrameChoice.value = location.hash === '#home-frame-preview' ? 'shallow35' : 'image-in';
function renderHomeFrames() {
  const scrollLeft = homeFrameScroller.scrollLeft;
  const variant = homeFrameChoice.value;
  const fixedFrame = coolFrameVariants.some(([id]) => id === variant);
  homeFrameList.dataset.frameMode = variant;
  homeFrameNote.textContent = homeChoices.find(([id]) => id === variant)[2];
  const list = document.createDocumentFragment();
  let recent;
  for (const [index, project] of projects.entries()) {
    const [, title, tag] = project;
    const [date, detail] = homeFrameDetails[index];
    const card = makeElasticFrame(project, variant, index, 'home');
    const li = document.createElement('li');
    li.className = 'home-work-card';
    card.button.classList.add('home-frame-thumb');
    const caption = document.createElement('div');
    caption.className = 'works-caption';
    const time = document.createElement('time');
    time.dateTime = date;
    time.textContent = date.replace('-', '.');
    const heading = document.createElement('h3');
    heading.textContent = title;
    const tags = document.createElement('p');
    for (const label of (index === 2 ? [`#${detail}`, tag] : [tag, `#${detail}`])) {
      const item = document.createElement('span');
      item.textContent = label;
      tags.append(item);
    }
    caption.append(time, heading, tags);
    li.append(card.button, caption);
    list.append(li);

    const coordinates = event => {
      const r = card.button.getBoundingClientRect();
      const x = clamp01((event.clientX - r.left) / r.width), y = clamp01((event.clientY - r.top) / r.height);
      const distances = [y, 1 - x, 1 - y, x];
      return [distances.indexOf(Math.min(...distances)), x, y];
    };
    card.button.addEventListener('pointerenter', event => {
      if (fixedFrame || event.pointerType === 'touch') return;
      const [nearest, x, y] = coordinates(event);
      const across = recent && Math.abs(recent.index - index) === 1 && performance.now() - recent.at < 270;
      const desktop = getComputedStyle(homeFrameList).display === 'flex';
      const edge = across && desktop ? (index > recent.index ? 3 : 1) : nearest;
      card.transfer(edge, edge % 2 ? y : x, across ? 15 : 11);
    });
    card.button.addEventListener('pointerleave', event => {
      if (fixedFrame || event.pointerType === 'touch') return;
      const [edge, x, y] = coordinates(event);
      card.kick(edge, edge % 2 ? y : x, puddingFrames[variant]?.exitPower ?? 8);
      recent = { index, at: performance.now() };
    });
    card.button.addEventListener('click', () => {
      if (!fixedFrame) card.transfer(3, .5, 15);
      card.flashColor(slow.checked ? 1100 : 560);
    });
  }
  const more = document.createElement('li');
  more.className = 'home-work-more';
  const link = document.createElement('a');
  link.href = '/works/';
  link.setAttribute('aria-label', 'Works一覧を見る');
  const wording = document.createElement('span');
  wording.textContent = 'more';
  const arrow = svgNode('svg', { viewBox: '0 0 8 16', fill: 'none', 'aria-hidden': 'true' });
  arrow.append(svgNode('path', { d: 'M1 2l6 6-6 6', stroke: 'currentColor', 'stroke-width': '1.25' }));
  link.append(wording, arrow);
  more.append(link);
  list.append(more);
  homeFrameList.replaceChildren(list);
  homeFrameScroller.scrollLeft = scrollLeft;
}
homeFrameChoice.addEventListener('change', renderHomeFrames);
window.addEventListener('hashchange', () => {
  const choice = { '#cool-works': 'image-in', '#home-frame-preview': 'shallow35' }[location.hash];
  if (!choice || homeFrameChoice.value === choice) return;
  homeFrameChoice.value = choice;
  renderHomeFrames();
});
renderHomeFrames();
