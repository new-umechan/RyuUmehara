import { tabSelection } from './tab-selection.js';

const page = document.querySelector('[data-works]');

if (page) {
  const filters = page.querySelector('.works-filters');
  const buttons = [...filters.querySelectorAll('[data-works-filter]')];
  const selection = tabSelection(filters, buttons, { works: true });
  const cards = [...page.querySelectorAll('[data-works-tags]')];
  const status = page.querySelector('.works-status');

  for (const button of buttons) {
    button.addEventListener('click', () => {
      const filter = button.dataset.worksFilter;
      for (const option of buttons) option.setAttribute('aria-pressed', String(option === button));
      selection.set(button);
      let count = 0;
      for (const card of cards) {
        card.hidden = Boolean(filter) && !card.dataset.worksTags.split(' ').includes(filter);
        if (!card.hidden) count++;
      }
      status.textContent = `${button.textContent}：${count}件`;
    });
  }
  filters.hidden = false;
  selection.set(buttons.find(button => button.getAttribute('aria-pressed') === 'true'), true);
}
