import {questionText} from './icons.mjs';
import {button, el, notify, openDialog} from './ui.mjs';

// Offsets count visible text. The SVG blanks occupy no characters in a DOM Range.
export function annotatedText(text, field, items) {
  const ranges = [];
  for (const item of items) {
    for (const part of item.parts) {
      if (part.field === field) ranges.push({...part, kind: item.kind});
    }
  }
  if (!ranges.length) return questionText(text);
  return questionText(text, {run(value, offset) {
    const end = offset + value.length;
    const hits = ranges.filter(r => r.start < end && r.end > offset);
    if (!hits.length) return value;
    const cuts = new Set([offset, end]);
    for (const r of hits) { cuts.add(Math.max(offset, r.start)); cuts.add(Math.min(end, r.end)); }
    const positions = [...cuts].sort((a, b) => a - b);
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < positions.length - 1; i++) {
      const point = positions[i], segment = value.slice(point - offset, positions[i + 1] - offset);
      const active = hits.filter(r => r.start <= point && point < r.end);
      if (!active.length) fragment.append(segment);
      else fragment.append(el('span', active.some(r => r.kind === 'note') ? 'ink-note' : 'ink-line', segment));
    }
    return fragment;
  }});
}

function selectedPassage() {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || !selection.rangeCount) return null;
  const range = selection.getRangeAt(0);
  const owner = node => (node.nodeType === 1 ? node : node.parentElement)?.closest('[data-qid]');
  const card = owner(range.startContainer);
  if (!card || card !== owner(range.endContainer)) return null;
  const parts = [];
  for (const field of card.querySelectorAll('[data-field]')) {
    if (!range.intersectsNode(field)) continue;
    const slice = document.createRange();
    slice.selectNodeContents(field);
    const offset = (node, index, fallback) => {
      if (!field.contains(node)) return fallback;
      const prefix = slice.cloneRange();
      prefix.setEnd(node, index);
      return prefix.toString().length;
    };
    const text = field.textContent;
    const start = offset(range.startContainer, range.startOffset, 0);
    const end = offset(range.endContainer, range.endOffset, text.length);
    const quote = text.slice(start, end);
    if (quote.trim()) parts.push({field: field.dataset.field, start, end, quote});
  }
  return parts.length ? {id: card.dataset.qid, parts, rect: range.getBoundingClientRect()} : null;
}

const quotation = parts => parts.map(p => p.quote).join(' / ');

export function annotationTools({active, read, write}) {
  const bar = el('div', 'annotation-toolbar');
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', '选中文字');
  bar.hidden = true;
  document.body.append(bar);
  let passage = null;

  function clear() { passage = null; bar.hidden = true; }
  function store(id, items, message) {
    write(id, items);
    notify(message, 'pencil');
  }
  function edit(id, parts, previous) {
    openDialog(previous ? '编辑批注' : '给这段话写批注', dialog => {
      const quote = el('blockquote', 'note-quote', quotation(parts));
      const input = el('textarea', 'note-input');
      input.setAttribute('aria-label', '批注内容');
      input.autofocus = true;
      input.value = previous?.text || '';
      const actions = el('div', 'action-group');
      const cancel = button('取消', null, null), save = button('保存批注', 'right', null, 'primary');
      const check = () => { save.disabled = !input.value.trim(); };
      check(); input.addEventListener('input', check);
      cancel.onclick = () => dialog.close();
      save.onclick = () => {
        const item = {kind: 'note', parts, text: input.value.trim()};
        if (!item.text) return;
        const existing = read(id);
        store(id, previous ? existing.map(i => i === previous ? item : i) : [...existing, item], '批注已保存');
        dialog.close();
      };
      actions.append(cancel, save); dialog.append(quote, input, actions);
    });
  }
  function list(id) {
    openDialog('本题批注与划线', dialog => {
      const entries = el('div', 'notes-list');
      function show() {
        entries.replaceChildren();
        const items = read(id);
        if (!items.length) entries.append(el('p', '', '暂无批注或划线'));
        for (const item of items) {
          const row = el('div', 'note-row');
          row.append(el('blockquote', 'note-quote', quotation(item.parts)));
          if (item.kind === 'note') row.append(el('p', 'note-copy', item.text));
          const actions = el('div', 'action-group');
          if (item.kind === 'note') {
            const modify = button('编辑', 'pencil', null);
            modify.onclick = () => { dialog.close(); edit(id, item.parts, item); };
            actions.append(modify);
          }
          const remove = button(item.kind === 'line' ? '移除划线' : '删除批注', 'close', null);
          remove.onclick = () => { store(id, read(id).filter(i => i !== item), '已移除'); show(); };
          actions.append(remove); row.append(actions); entries.append(row);
        }
      }
      const close = button('完成', 'right', null, 'primary'); close.onclick = () => dialog.close();
      show(); dialog.append(entries, close);
    });
  }
  for (const [kind, label, glyph] of [['line', '划线', 'underline'], ['note', '批注', 'pencil']]) {
    const tool = button(label, glyph, null);
    tool.dataset.annotate = kind;
    tool.addEventListener('mousedown', event => event.preventDefault());
    tool.onclick = () => {
      if (!passage) return;
      const {id, parts} = passage;
      clear(); window.getSelection()?.removeAllRanges();
      if (kind === 'note') { edit(id, parts); return; }
      const items = read(id);
      if (!items.some(i => i.kind === 'line' && JSON.stringify(i.parts) === JSON.stringify(parts)))
        store(id, [...items, {kind, parts}], '已划线');
    };
    bar.append(tool);
  }
  function position() {
    if (!active() || document.querySelector('dialog[open]')) { clear(); return; }
    const selected = selectedPassage();
    if (!selected) { if (!bar.contains(document.activeElement)) clear(); return; }
    passage = selected;
    const rect = selected.rect;
    if (rect.bottom < 0 || rect.top > window.innerHeight) { bar.hidden = true; return; }
    bar.hidden = false;
    const width = bar.offsetWidth, height = bar.offsetHeight;
    bar.style.left = Math.max(6, Math.min(innerWidth - width - 6, rect.left + (rect.width - width) / 2)) + 'px';
    bar.style.top = Math.max(6, Math.min(innerHeight - height - 6,
      rect.bottom + height + 12 <= innerHeight ? rect.bottom + 8 : rect.top - height - 8)) + 'px';
  }
  let queued = false;
  function schedule() {
    if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; position(); }); }
  }
  document.addEventListener('selectionchange', schedule);
  document.addEventListener('mouseup', schedule);
  document.addEventListener('touchend', schedule, {passive: true});
  document.addEventListener('scroll', () => { if (passage) schedule(); }, true);
  window.addEventListener('resize', () => { if (passage) schedule(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !bar.hidden) { clear(); window.getSelection()?.removeAllRanges(); } });
  return {clear, list, selecting: id => active() && selectedPassage()?.id === id};
}
