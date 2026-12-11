const modes = [
  ['A', '太い輪郭', '赤い線 2px ＋ 赤い文字'],
  ['B', '細い輪郭', '薄い赤の線 1px ＋ 赤い文字'],
  ['C', '薄い墨の面', '墨色 8% の塗り ＋ 赤い文字'],
  ['D', '墨ベタ', '濃い墨色 ＋ 円の中だけ白抜き文字'],
  ['E', '文字だけ（採用）', '線も面もなく、文字だけピンク'],
];

const container = document.querySelector('[data-samples]');
const template = document.querySelector('#sample');
const replay = document.querySelector('[data-replay]');
const peak = document.querySelector('[data-peak]');
const animations = new WeakMap();
let held = false;

const specimens = modes.map(([letter, label, description]) => {
  const fragment = template.content.cloneNode(true);
  fragment.querySelector('.variant').dataset.variant = letter;
  fragment.querySelector('h2').textContent = letter + '　' + label;
  fragment.querySelector('.description').textContent = description;
  const button = fragment.querySelector('.sample');
  if (letter === 'D') button.querySelector('.sample-date').setAttribute('data-clip', '');
  button.setAttribute('aria-label', letter + ' ' + label + ' を試す');
  container.append(fragment);
  return button;
});

function reset(button) {
  animations.get(button)?.cancel();
  animations.delete(button);
  button.removeAttribute('data-playing');
  button.removeAttribute('data-held');
}

function play(button, point) {
  reset(button);
  const box = button.getBoundingClientRect();
  const x = point?.x ?? box.left + box.width * .48;
  const y = point?.y ?? box.top + box.height * .48;
  button.style.setProperty('--lab-x', `${x - box.left - button.clientLeft}px`);
  button.style.setProperty('--lab-y', `${y - box.top - button.clientTop}px`);
  for (const piece of button.querySelectorAll('[data-clip]')) {
    const rect = piece.getBoundingClientRect();
    piece.style.setProperty('--lab-x', `${x - rect.left}px`);
    piece.style.setProperty('--lab-y', `${y - rect.top}px`);
  }
  button.setAttribute('data-playing', '');
  if (held) {
    button.setAttribute('data-held', '');
    return;
  }

  const animation = button.animate([
    { '--lab-radius': '16px', easing: 'cubic-bezier(.05,.7,.1,1)' },
    { '--lab-radius': '64px', offset: 220 / 320, easing: 'cubic-bezier(.3,0,.8,.15)' },
    { '--lab-radius': '0px' },
  ], { duration: 320, fill: 'both' });
  animations.set(button, animation);
  animation.finished.then(() => {
    if (animations.get(button) === animation) reset(button);
  }, () => {});
}

function showHeld(show) {
  held = show;
  peak.setAttribute('aria-pressed', String(show));
  peak.textContent = show ? '停止を解除' : '最大時で止める';
}

for (const button of specimens) button.addEventListener('click', event => {
  play(button, event.detail ? { x: event.clientX, y: event.clientY } : undefined);
});
replay.addEventListener('click', () => {
  showHeld(false);
  specimens.forEach(button => play(button));
});
peak.addEventListener('click', () => {
  showHeld(!held);
  specimens.forEach(button => held ? play(button) : reset(button));
});
