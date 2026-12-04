import './app.mjs';
import {button, el} from './ui.mjs';
import {icon} from './icons.mjs';

const smallScreen = matchMedia('(max-width: 700px)');
const side = document.getElementById('side');
const workspace = document.querySelector('.workspace');
const filters = document.getElementById('filters');
const sidebar = document.querySelector('.left');
const credits = sidebar.querySelector('.credits-link');
const header = document.querySelector('.course-header');
const heading = side.querySelector('h2');
heading.id = 'sheet-title';

const sheet = el('dialog', 'web-answer-sheet');
sheet.id = 'answer-sheet';
sheet.setAttribute('aria-labelledby', heading.id);
document.body.append(sheet);
const opener = button('答题卡', 'grid', null, 'quiet');
opener.id = 'open-sheet';
opener.setAttribute('aria-haspopup', 'dialog');
opener.setAttribute('aria-controls', sheet.id);
document.querySelector('.title-actions').prepend(opener);
const closer = el('button', 'quiet sheet-close');
closer.type = 'button';
closer.setAttribute('aria-label', '关闭答题卡');
closer.append(icon('close'));
side.querySelector('.right-head').append(closer);

opener.addEventListener('click', () => {
  sheet.showModal();
  document.querySelector('#map [aria-current="true"]')?.scrollIntoView({block: 'nearest'});
});
closer.addEventListener('click', () => sheet.close());
sheet.addEventListener('click', event => {
  if (event.target === sheet || event.target.closest('[data-goto], [data-layout], [data-action="finish"]')) sheet.close();
});
const updateOpener = () => { opener.hidden = !smallScreen.matches || side.hidden; };
new MutationObserver(updateOpener).observe(side, {attributes: true, attributeFilter: ['hidden']});

function fitLayout() {
  if (sheet.open) sheet.close();
  if (smallScreen.matches) {
    sheet.append(side);
    header.querySelector('.page-heading').after(filters);
  } else {
    workspace.append(side);
    sidebar.insertBefore(filters, credits);
  }
  updateOpener();
}
smallScreen.addEventListener('change', fitLayout);
fitLayout();
