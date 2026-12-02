import {icon} from './icons.mjs';
import {el} from './ui.mjs';

const factors = [
  {key: 'attempted', label: '已练过', weight: 20},
  {key: 'correct', label: '最近答对', weight: 50},
  {key: 'consolidated', label: '跨日巩固', weight: 30}
];

export function practiceDay(date = new Date()) {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}

export function restoredEvidence(record, answer) {
  if (record.readiness) return record.readiness;
  if (!record.graded || !record.picked) return null;
  // Older records kept the verdict but no date for the attempt.
  return {correct: record.picked === answer && !record.wrong, firstCorrectDay: null, consolidated: false};
}

export function gradedEvidence(previous, correct, day) {
  if (!correct) return {correct: false, firstCorrectDay: null, consolidated: false};
  const firstCorrectDay = previous?.firstCorrectDay ?? day;
  const consolidated = previous?.consolidated === true || day > firstCorrectDay;
  return {correct: true, firstCorrectDay, consolidated};
}

export function measureReadiness(questions, records, epoch) {
  const counts = {attempted: 0, correct: 0, consolidated: 0};
  for (const {id} of questions) {
    const record = records[id];
    if (!record?.readiness || (record.practiceEpoch ?? 0) !== epoch) continue;
    counts.attempted++;
    if (record.readiness.correct) {
      counts.correct++;
      if (record.readiness.consolidated) counts.consolidated++;
    }
  }
  const total = questions.length;
  const points = factors.reduce((sum, {key, weight}) => sum + counts[key] * weight, 0);
  let percent = total ? Math.round(points * 10 / total) / 10 : 0;
  if (counts.consolidated < total) percent = Math.min(percent, 99.9);
  return {...counts, total, percent};
}

export function createReadinessPanel() {
  const panel = el('details', 'readiness');
  panel.id = 'readiness';
  panel.hidden = true;
  const summary = el('summary'), label = el('span', 'readiness-label', '满分准备度');
  label.prepend(icon('award'));
  const meter = el('progress', 'readiness-meter'), value = el('span', 'readiness-value');
  meter.max = 100;
  meter.setAttribute('aria-label', '满分准备度');
  summary.append(label, meter, value, icon('down', 'readiness-chevron'));

  const breakdown = el('dl', 'readiness-counts');
  const numbers = factors.map(({label, weight}) => {
    const row = el('div'), term = el('dt', '', label), count = el('dd');
    term.append(el('small', '', weight + '%'));
    row.append(term, count);
    breakdown.append(row);
    return count;
  });
  const rules = el('p', 'readiness-rules',
    '按全册题目计算。练习、错题重练和测试交卷时的已答题都会计入。同一道题在两个不同日期连续答对就算巩固，答错后从头巩固这道题。');
  panel.append(summary, breakdown, rules);

  function update(stats, course) {
    meter.value = stats.percent;
    const display = stats.percent + '%';
    value.textContent = display;
    summary.setAttribute('aria-label', course + '满分准备度 ' + display + '，查看计算明细');
    factors.forEach(({key}, i) => { numbers[i].textContent = stats[key] + ' / ' + stats.total + ' 题'; });
  }
  return {panel, update};
}
