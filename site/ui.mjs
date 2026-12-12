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

export function progressBar(label, cls) {
  const bar = el('div', cls);
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-label', label);
  bar.setAttribute('aria-valuemin', '0');
  bar.append(el('span'));
  return bar;
}

export function setProgress(bar, value, total) {
  bar.setAttribute('aria-valuemax', String(total || 1));
  bar.setAttribute('aria-valuenow', String(value));
  bar.firstElementChild.style.transform = 'scaleX(' + (total ? value / total : 0) + ')';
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

export function openPanel(title, build) {
  return openDialog(title, dialog => {
    dialog.classList.add('tool-panel');
    const close = button('', 'close', null, 'quiet panel-close');
    close.setAttribute('aria-label', '关闭' + title);
    close.onclick = () => dialog.close();
    dialog.append(close);
    build(dialog);
  });
}

export function setupTools(settings, credits) {
  const tools = document.getElementById('tools');
  const toggle = button('', 'dots', null, 'quiet');
  toggle.id = 'open-tools';
  toggle.append(el('span', '', '更多'));
  toggle.setAttribute('aria-label', '更多');
  toggle.setAttribute('aria-controls', 'tools-menu');
  const menu = el('div', 'tools-menu');
  menu.id = 'tools-menu';
  function expand(open) {
    menu.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }
  expand(false);
  toggle.onclick = () => expand(menu.hidden);
  for (const [name, glyph, open] of [['设置', 'controls', settings], ['鸣谢', 'heart', credits]]) {
    const item = button(name, glyph, null, 'tool-item');
    item.setAttribute('aria-haspopup', 'dialog');
    item.onclick = () => {
      expand(false);
      toggle.focus({preventScroll: true});
      open();
    };
    menu.append(item);
  }
  tools.append(toggle, menu);
  const dismiss = event => {
    if (!menu.hidden && !tools.contains(event.target)) expand(false);
  };
  document.addEventListener('click', dismiss);
  document.addEventListener('focusin', dismiss);
  tools.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !menu.hidden) {
      expand(false);
      toggle.focus();
    }
  });
}
