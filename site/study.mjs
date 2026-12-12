import {blankPattern, icon, questionText} from './icons.mjs';
import {button, el} from './ui.mjs';

export function filledAnswers(question) {
  const blanks = (question.stem.match(blankPattern()) || []).length;
  const texts = question.options.filter(o => question.answer.includes(o.key)).map(o => o.text);
  if (blanks > 1) {
    if (texts.length === blanks) return texts;
    if (texts.length === 1) {
      const pieces = texts[0].split(/[、；;]/u).map(x => x.trim());
      if (pieces.length === blanks && pieces.every(Boolean)) return pieces;
    }
  }
  return [texts.join('；')];
}

export function studyCard(question, index, length, chapter, star, seen) {
  const card = el('article', 'card study-card');
  const top = el('div', 'question-meta');
  top.append(el('span', 'chapter-tag', chapter || '复习'), el('span', 'index', (index + 1) + ' / ' + length), star);
  const title = el('h2', 'question-title study-stem');
  title.tabIndex = -1;
  const answers = filledAnswers(question), open = new Set();
  const count = (question.stem.match(blankPattern()) || []).length;
  const inline = count === answers.length && answers.every(a => a.length <= 10);
  function mask(answer, i, block = false) {
    const chip = el('button', 'answer-mask' + (block ? ' answer-block' : ''));
    chip.type = 'button'; chip.setAttribute('aria-pressed', 'false');
    const text = el('span', 'answer-value', answer);
    const cover = el('span', 'answer-cover');
    cover.append(icon('eye'));
    if (block) cover.append('揭开答案');
    chip.append(text, cover);
    const paint = () => {
      const visible = open.has(i);
      chip.setAttribute('aria-pressed', String(visible));
      chip.setAttribute('aria-label', visible ? answer + '，点击重新遮住' : '揭开答案' + (answers.length > 1 ? ' ' + (i + 1) : ''));
      text.setAttribute('aria-hidden', String(!visible));
    };
    chip.onclick = () => {
      if (open.has(i)) open.delete(i); else open.add(i);
      paint();
      if (open.size === (inline ? answers.length : 1)) seen();
    };
    paint(); return chip;
  }
  if (inline) {
    title.append(questionText(question.stem, {blank: i => mask(answers[i], i)}));
  } else {
    const parts = question.options.filter(o => question.answer.includes(o.key)).map(o => o.text);
    title.append(questionText(question.stem), mask(parts.join('\n'), 0, true));
  }
  const actions = el('div', 'panel-actions');
  actions.append(button('上一题', 'left', 'prev', 'ghost', index === 0),
    button('下一题', 'next', 'next', 'primary', index === length - 1));
  card.append(top, title, actions);
  return card;
}
