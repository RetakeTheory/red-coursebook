const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Apply only the local edits to the newest cloud data. A tab that hasn't seen a
// different device's new star, note or answer must not erase it on the next save.
function mergeMap(base, local, remote) {
  const result = {...remote};
  for (const key of new Set([...Object.keys(base || {}), ...Object.keys(local || {})])) {
    if (equal(base?.[key], local?.[key])) continue;
    if (!Object.hasOwn(local, key)) delete result[key];
    else result[key] = local[key];
  }
  return result;
}

export const studyField = key => key.replace(/^(?:mao|history|sixiu)_/, '');

export function mergeRecord(key, base, local, remote) {
  if (remote === undefined || equal(base, remote)) return local;
  if (equal(local, base) || equal(local, remote)) return remote;
  const field = studyField(key);
  if (field === 'stars' || field === 'library') return mergeMap(base, local, remote);
  if (field === 'study') return {...remote, ...local, seen: {...remote.seen, ...local.seen}};
  if (field === 'prefs') {
    if ((local.practiceEpoch || 0) < (remote.practiceEpoch || 0)) return remote;
    const merged = mergeMap(base, local, remote);
    merged.place = (local.practiceEpoch || 0) > (remote.practiceEpoch || 0) ?
      local.place : mergeMap(base?.place, local.place || {}, remote.place);
    return merged;
  }
  if (field === 'practice_time' && local.epoch !== undefined) {
    if (local.epoch !== remote.epoch) return remote.epoch > local.epoch ? remote : local;
    return {...local, ms: (remote.ms || 0) + Math.max(0, local.ms - (base?.ms || 0))};
  }
  if (field.startsWith('notes_') && Array.isArray(remote)) {
    const old = new Set((base || []).map(n => JSON.stringify(n)));
    const latest = new Set(local.map(n => JSON.stringify(n)));
    const kept = remote.filter(n => !old.has(JSON.stringify(n)) || latest.has(JSON.stringify(n)));
    for (const n of local) {
      if (!old.has(JSON.stringify(n)) && !kept.some(item => equal(item, n))) kept.push(n);
    }
    return kept;
  }
  if (field.startsWith('exam') && remote.started > local.started) return remote;
  if (field.startsWith('exam') && local.started === remote.started) {
    if (remote.finished && !local.finished) return remote;
    if (!local.finished) return {...local, picks: mergeMap(base?.picks, local.picks || {}, remote.picks)};
  }
  if (field.startsWith('q_') && (remote.practiceEpoch || 0) > (local.practiceEpoch || 0)) return remote;
  return local;
}

const commonField = /^(?:prefs|stars|study|practice_time|exam(?:_single|_multi|_mixed|_full)?|review(?:_stars)?)$/;
export function isStudyKey(key) {
  const field = studyField(key);
  if (key === 'library' || commonField.test(field)) return true;
  if (key.startsWith('sixiu_')) return /^(?:q|notes)_SX[SM]\d{3}$/.test(field);
  return /^(?:q|notes)_(?:C\d{2})?[SM]\d{2,3}$/.test(field);
}
export function studyKeys(entries) {
  return Object.fromEntries(Object.entries(entries).filter(([key]) => isStudyKey(key)));
}
