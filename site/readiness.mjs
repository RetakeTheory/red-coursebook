import {icon} from './icons.mjs';
import {el} from './ui.mjs';

const factors = [
  {key: 'attempted', label: '已练过', weight: 20},
  {key: 'correct', label: '最近答对', weight: 50},
  {key: 'consolidated', label: '答对巩固', weight: 30}
];

export function restoredEvidence(record, answer) {
  if (record.readiness) {
    const prior = record.readiness;
    return {...prior, correctStreak: prior.correct ? (prior.consolidated ? 2 : 1) : 0};
  }
  if (!record.graded || !record.picked) return null;
  const correct = record.picked === answer && !record.wrong;
  return {correct, correctStreak: correct ? 1 : 0, consolidated: false};
}

export function gradedEvidence(previous, correct, attemptId = '') {
  // Replaying an interrupted submission must not count the same verdict twice.
  if (attemptId && previous?.lastAttemptId === attemptId) return previous;
  const priorStreak = previous?.correct ? (previous.consolidated ? 2 : 1) : 0;
  const correctStreak = correct ? Math.min(2, priorStreak + 1) : 0;
  return {correct, correctStreak, consolidated: correctStreak === 2, lastAttemptId: attemptId};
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
    '按全册题目计算。练习、错题重练和测试交卷时的已答题都会计入。同一道题连续两次答对就算巩固，当天重做也计入。答错后，这道题重新累计。');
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
