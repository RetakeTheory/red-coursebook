import {icon} from './icons.mjs';
import {el} from './ui.mjs';
import {shownLetters} from './model.mjs';

export const states = {
  right: ['correct', '答对'], wrong: ['mistake', '答错'],
  answered: ['marked', '已答'], draft: ['clock', '待确认'],
  empty: ['empty', '未答'], seen: ['eye', '已揭晓'], unseen: ['empty', '待复习']
};

export function answerStatus({picked, graded}, answer, testing) {
  if (!picked) return 'empty';
  if (!graded) return testing ? 'answered' : 'draft';
  return picked === answer ? 'right' : 'wrong';
}

export function progressCounts(statuses) {
  const counts = {done: 0, total: statuses.length};
  for (const state of statuses) {
    counts[state] = (counts[state] || 0) + 1;
    if (['right', 'wrong', 'answered', 'seen'].includes(state)) counts.done++;
  }
  return counts;
}

// Keep the two circles mounted while the learner switches question types.
export function practiceProgress() {
  const panel = el('aside', 'card menu-progress');
  panel.hidden = true;
  const title = el('h2', '', '练习进度');
  title.id = 'practice-progress-title';
  panel.setAttribute('aria-labelledby', title.id);
  const art = el('img', 'menu-art');
  art.src = 'mascot.png';
  art.alt = '';
  art.draggable = false;
  const ring = el('div', 'progress-ring');
  const svg = name => document.createElementNS('http://www.w3.org/2000/svg', name);
  const dial = svg('svg');
  dial.setAttribute('viewBox', '0 0 120 120');
  dial.setAttribute('aria-hidden', 'true');
  const track = svg('circle');
  for (const [key, value] of Object.entries({cx:60, cy:60, r:55, pathLength:100})) {
    track.setAttribute(key, value);
  }
  const fill = track.cloneNode();
  dial.append(track, fill);
  const percent = el('strong');
  ring.append(dial, percent, el('span', '', '%'));
  const stats = el('dl', 'menu-stats');
  const values = {};
  for (const [key, glyph, label] of [
    ['right', 'right', '答对'], ['wrong', 'wrong', '答错'], ['draft', 'clock', '待确认'],
    ['empty', 'min', '未答'], ['time', 'clock', '答题用时']
  ]) {
    const row = el('div', 'stat-' + key);
    const term = el('dt');
    term.append(icon(glyph), label);
    values[key] = el('dd');
    row.append(term, values[key]);
    stats.append(row);
  }
  panel.append(art, title, ring, stats);
  function update(counts, time) {
    const {done, total} = counts;
    const rate = total ? done / total * 100 : 0;
    const label = done < total ? Math.min(99, Math.round(rate)) : Math.round(rate);
    percent.textContent = label;
    fill.style.strokeDashoffset = 100 - rate;
    fill.style.opacity = done ? '1' : '0';
    for (const key of ['right', 'wrong', 'draft', 'empty']) values[key].textContent = counts[key] || 0;
    values.draft.parentElement.hidden = !counts.draft;
    values.time.textContent = time;
  }
  return {panel, update};
}

// A partial match and a wrong choice need different marks, even in a mixed answer.
export function optionMark({picked, graded}, answer, key) {
  const selected = picked.includes(key);
  if (!graded) return selected ? 'selected' : '';
  if (!answer.includes(key)) return selected ? 'incorrect' : '';
  return !selected && picked && answer.length > 1 ? 'missed' : 'correct';
}

export function paintOptions(card, entry, question, testing) {
  const {picked, graded} = entry;
  const state = answerStatus(entry, question.answer, testing);
  card.dataset.status = state;
  const selection = card.querySelector('.pick-state');
  selection.hidden = graded || !picked || question.kind !== 'multi';
  selection.textContent = '已选 ' + picked.length + ' 项';
  for (const b of card.querySelectorAll('[data-letter]')) {
    const key = b.dataset.letter, selected = picked.includes(key);
    const mark = optionMark(entry, question.answer, key);
    if (b.dataset.mark === mark && b.disabled === !!graded) continue;
    b.dataset.mark = mark;
    b.classList.toggle('selected', selected);
    b.classList.toggle('correct', mark === 'correct' || mark === 'missed');
    b.classList.toggle('incorrect', mark === 'incorrect');
    b.setAttribute('aria-pressed', String(selected));
    b.disabled = !!graded;
    const slot = b.lastElementChild;
    slot.replaceChildren();
    b.removeAttribute('aria-label');
    if (!mark) continue;
    if (mark === 'missed') slot.textContent = '漏选';
    else slot.append(icon(mark === 'incorrect' ? 'wrong' : 'right', 'result-icon'));
    if (graded) {
      const label = mark === 'incorrect' ? '误选' : mark === 'missed' ? '漏选' : '正确选项';
      b.setAttribute('aria-label', b.firstElementChild.textContent + ' ' + b.querySelector('.copy').textContent + '，' + label);
    }
  }
}

export function verdict(entry, answer, ordered, points) {
  const {picked} = entry;
  const state = answerStatus(entry, answer, true);
  const correct = state === 'right';
  const missed = picked && !correct && [...picked].every(key => answer.includes(key));
  const title = correct ? '答对啦！' : !picked ? '未作答' : missed ? '漏选啦' : '选错了';
  const box = el('div', 'feedback ' + (correct ? 'correct' : picked ? 'wrong' : 'skipped'));
  const head = el('div', 'feedback-head');
  head.append(icon(states[state][0]), title);
  if (points) head.append(el('span', 'item-points', (correct ? points : 0) + ' / ' + points + ' 分'));
  const detail = el('p');
  if (!correct && picked) detail.append(el('span', '', '你选了 ' + shownLetters(ordered, picked)));
  detail.append(el('strong', '', '正确答案 ' + shownLetters(ordered, answer)));
  box.append(head, detail);
  return box;
}
