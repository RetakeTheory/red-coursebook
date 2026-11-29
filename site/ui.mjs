import {icon} from './icons.mjs';

export function el(tag, cls = '', text = '') {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}

export function button(label, glyph, action, style = 'ghost', disabled = false) {
  const node = el('button', 'pill ' + style);
  node.type = 'button';
  if (action) node.dataset.action = action;
  if (glyph) node.append(icon(glyph));
  node.append(label);
  node.disabled = disabled;
  return node;
}

let toast;
let dismiss;
export function notify(message, glyph = 'correct') {
  document.getElementById('announce').textContent = message;
  if (!toast) {
    toast = el('div', 'book-toast');
    toast.setAttribute('aria-hidden', 'true');
    document.body.append(toast);
  }
  clearTimeout(dismiss);
  toast.replaceChildren(icon(glyph), el('span', '', message));
  toast.classList.add('visible');
  dismiss = setTimeout(() => toast.classList.remove('visible'), 3400);
}

export function openDialog(title, build) {
  const dialog = el('dialog', 'book-dialog');
  const heading = el('h2', '', title);
  dialog.setAttribute('aria-label', title);
  dialog.append(heading);
  build(dialog);
  dialog.addEventListener('close', () => dialog.remove(), {once: true});
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}
