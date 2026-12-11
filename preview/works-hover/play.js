const variants = [
  ['ink', 'A｜文字色だけ（現行）', '文字だけを Accent に切り替える。'],
  ['line', 'B｜短い下線', '文字色は変えず、直下に Accent の線が中央から伸びる。'],
  ['wash', 'C｜淡い色面', '文字色は変えず、タグの背後に淡い Accent の色面を敷く。'],
  ['tab', 'D｜紙タブの輪郭', '上と左右に Accent の細い枠。選択済みのタブと見分けられるよう、下の罫線は開けない。'],
];

const paperVariants = [
  ['paper-fade', 'D1｜フェード', '輪郭全体が同時に、すっと浮かぶ。'],
  ['paper-drop', 'D2｜上から下へ', '上辺が先に見え、左右の線が下に伸びる。'],
  ['paper-spread', 'D3｜中央から外へ', '上辺の中央から左右に開き、端に達すると両側の線が現れる。'],
  ['paper-draw', 'D4｜一筆書き', '左下から上辺を回り、右下まで一本の線で描く。'],
];

const paper = new URLSearchParams(location.search).get('motion') === 'paper';
const samples = document.querySelector('[data-samples]');
const template = document.querySelector('#sample');
if (paper) {
  samples.classList.add('paper-motion');
  document.title = 'Worksの紙タブのモーションを比べる — Ryu Umehara';
  document.querySelector('h1').textContent = '紙タブのモーションを比べる';
  document.querySelector('#comparison-hint').textContent = 'D案の枠を subText に統一。選択済みのタブは固定し、ホバー時の枠の出方だけを変えています。';
  const back = document.querySelector('[data-switch-comparison]');
  back.href = './';
  back.textContent = '← ホバー4案に戻る';
}
for (const [variant, title, description] of (paper ? paperVariants : variants)) {
  const sample = template.content.cloneNode(true);
  const section = sample.querySelector('section');
  section.dataset.variant = variant;
  const heading = sample.querySelector('h2');
  heading.id = 'variant-' + variant;
  heading.textContent = title;
  sample.querySelector('.variant-description').textContent = description;
  sample.querySelector('.works-filters').setAttribute('aria-labelledby', heading.id);
  const buttons = [...sample.querySelectorAll('[data-tag]')];
  const photos = [...sample.querySelectorAll('[data-demo-tag]')];
  for (const button of buttons) {
    if (variant === 'paper-draw') {
      button.insertAdjacentHTML('beforeend', '<svg class="paper-stroke" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><path d="M .5 28 V 4.5 Q .5 .5 4.5 .5 H 95.5 Q 99.5 .5 99.5 4.5 V 28" pathLength="1" vector-effect="non-scaling-stroke"/></svg>');
    }
    button.addEventListener('click', () => {
      for (const option of buttons) option.setAttribute('aria-pressed', String(option === button));
      for (const photo of photos) photo.hidden = Boolean(button.dataset.tag) && photo.dataset.demoTag !== button.dataset.tag;
    });
  }
  samples.append(sample);
}

const pin = document.querySelector('[data-pin-hover]');
const webTags = [...samples.querySelectorAll('[data-tag="Web"]')];
const showWebHover = active => {
  for (const tag of webTags) tag.toggleAttribute('data-hover-preview', active);
};
if (paper) {
  const replay = document.querySelector('[data-replay-hover]');
  const slow = document.querySelector('[data-slow-hover]');
  pin.hidden = true;
  replay.hidden = false;
  slow.closest('label').hidden = false;
  let frame = 0, timer = 0;
  slow.addEventListener('change', () => samples.toggleAttribute('data-slow', slow.checked));
  replay.addEventListener('click', () => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    samples.setAttribute('data-reset-motion', '');
    showWebHover(false);
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        samples.removeAttribute('data-reset-motion');
        showWebHover(true);
        timer = setTimeout(() => showWebHover(false), slow.checked ? 1150 : 750);
      });
    });
  });
} else {
  pin.addEventListener('click', () => {
    const active = pin.getAttribute('aria-pressed') === 'false';
    pin.setAttribute('aria-pressed', String(active));
    pin.textContent = active ? '#Web のホバー固定を解除' : '#Web のホバーを全案に表示';
    showWebHover(active);
  });
}
