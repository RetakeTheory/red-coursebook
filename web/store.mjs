// This module replaces the native store only in the web build.
import * as guest from './guest-store.mjs';
import {mergeRecord, studyKeys, studyField} from './sync.mjs';
import {courses, coursePrefix} from './courses.mjs';

export const native = false;
export const account = {user: null, status: 'loading', empty: true, hasGuest: false};
let cloud = {}, baseline = {}, pending = {}, revision = 0;
let timer, running, paused = false, needsRefresh = false, rememberQueued = false;
let checking = false, applying = false;
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('red-coursebook-account') : null;
const checkpoint = () => window.dispatchEvent(new Event('coursebook:checkpoint'));
const cacheKey = () => 'coursebook-unsent-' + account.user.id;

function status(name) {
  if (name === account.status) return;
  account.status = name;
  window.dispatchEvent(new Event('coursebook:account'));
}

export async function request(action, body) {
  const payload = body && JSON.stringify(body);
  const response = await fetch('/api/account/' + action, {
    method: body ? 'POST' : 'GET', cache: 'no-store', credentials: 'same-origin',
    signal: AbortSignal.timeout(action === 'session' ? 6500 : 16000),
    headers: {'X-Coursebook': '1', ...(body && {'Content-Type': 'application/json'})},
    ...(body && {body: payload, keepalive: action === 'sync' && payload.length < 15000})
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error), {data});
  return data;
}

function remember() {
  rememberQueued = false;
  try {
    if (Object.keys(pending).length) sessionStorage.setItem(cacheKey(), JSON.stringify(pending));
    else sessionStorage.removeItem(cacheKey());
  } catch { /* A live sync still works if session storage is disabled. */ }
}

function deferred(delay = 550) {
  clearTimeout(timer);
  timer = setTimeout(flush, delay);
}

function changesFor(batch) {
  return Object.fromEntries(Object.entries(batch).map(([key, change]) =>
    [key, mergeRecord(key, change.base, change.value, cloud[key])]));
}

const hasProgress = key => key !== 'library' && studyField(key) !== 'prefs';

// Open shared course links in both guest and signed-in sessions without resetting progress.
function openCourse(records) {
  const url = new URL(location.href);
  if (!account.user && url.searchParams.has('practice')) return records;
  const course = url.searchParams.get('practice') || url.searchParams.get('course');
  if (!Object.hasOwn(courses, course)) return records;
  const key = coursePrefix(course) + 'prefs';
  records.library = {...records.library, bank:course};
  records[key] = {...records[key], mode:'practice', practiceSetup:!url.searchParams.has('practice')};
  url.searchParams.delete('practice');
  url.searchParams.delete('course');
  history.replaceState(history.state,'',url);
  return records;
}

export async function restore() {
  const local = studyKeys(await guest.restore());
  account.hasGuest = Object.keys(local).some(hasProgress);
  let snapshot;
  try { snapshot = await request('session'); }
  catch { status('offline'); return openCourse(local); }
  if (!snapshot.user) { status('guest'); return openCourse(local); }
  account.user = snapshot.user;
  revision = snapshot.revision;
  cloud = snapshot.records;
  account.empty = revision === 0;
  try { pending = JSON.parse(sessionStorage.getItem(cacheKey())) || {}; } catch { pending = {}; }
  baseline = structuredClone({...cloud, ...changesFor(pending)});
  if (Object.keys(pending).length) { status('pending'); deferred(); }
  else status('synced');
  return openCourse(structuredClone(baseline));
}

export function save(key, value) {
  if (paused) return Promise.resolve();
  if (!account.user) {
    if (hasProgress(key)) account.hasGuest = true;
    return guest.save(key, value);
  }
  pending[key] = {base: baseline[key], value: structuredClone(value)};
  // A full paper updates hundreds of questions in the same task.
  if (!rememberQueued) { rememberQueued = true; queueMicrotask(remember); }
  if (account.status === 'expired') return Promise.resolve();
  status('pending');
  deferred();
  return Promise.resolve();
}

async function send() {
  let conflicts = 0;
  while (Object.keys(pending).length && !paused) {
    const batch = {...pending};
    const changes = changesFor(batch);
    try {
      const result = await request('sync', {userId: account.user.id, revision, changes});
      revision = result.revision;
      account.empty = false;
      cloud = {...cloud, ...changes};
      for (const [key, change] of Object.entries(batch)) {
        baseline[key] = change.value;
        if (pending[key] === change) delete pending[key];
        else pending[key].base = change.value;
      }
      remember();
    } catch (error) {
      if (error.message === 'conflict' && ++conflicts <= 3) {
        cloud = error.data.records;
        revision = error.data.revision;
        needsRefresh = true;
        continue;
      }
      if (['signed_out', 'account_changed'].includes(error.message)) {
        status('expired');
      } else if (error.message === 'too_large') status('too_large');
      else {
        status('retry');
        deferred(12000);
      }
      return false;
    }
  }
  if (!paused) status(needsRefresh ? 'refresh' : 'synced');
  if (needsRefresh) setTimeout(applyLatest, 0);
  return true;
}

export function flush() {
  if (!account.user) return guest.flush();
  clearTimeout(timer);
  if (account.status === 'expired') return Promise.resolve(false);
  if (!running && !Object.keys(pending).length) return Promise.resolve(true);
  if (!running) running = send().finally(() => { running = null; });
  return running;
}

function reload(changed = false) {
  paused = true;
  if (changed) channel?.postMessage('changed');
  location.reload();
}

export async function reloadAccount(logout = false) {
  checkpoint();
  if (!await flush()) throw new Error('unsaved');
  if (logout) {
    await request('logout', {userId: account.user.id});
    try { sessionStorage.removeItem(cacheKey()); } catch { /* Storage may be disabled. */ }
  }
  reload(logout);
}

export async function authenticate(action, body, importGuest) {
  checkpoint();
  if (!await guest.flush() && importGuest) throw new Error('guest_unsaved');
  const result = await request(action, body);
  paused = true;
  if (importGuest && result.revision === 0) {
    const records = studyKeys(await guest.restore());
    const queued = Object.fromEntries(Object.entries(records).map(([key, value]) => [key, {value}]));
    try {
      await request('sync', {userId: result.user.id, revision: 0, changes: records});
    } catch {
      try { sessionStorage.setItem('coursebook-unsent-' + result.user.id, JSON.stringify(queued)); }
      catch { /* Original guest records are kept on this device. */ }
    }
  }
  reload(true);
}

export async function importRecords() {
  if (!account.user || !account.empty) return;
  const records = studyKeys(await guest.restore());
  await request('sync', {userId: account.user.id, revision: 0, changes: records});
  reload();
}

function atMenu() {
  return !paused && !document.hidden && !running && !Object.keys(pending).length &&
    document.querySelector('.practice-form') && !document.querySelector('dialog[open]');
}

async function applyLatest() {
  if (applying || !needsRefresh || !atMenu()) return;
  applying = true;
  try {
    const next = await request('session');
    if (!atMenu() || !needsRefresh || next.revision < revision) return;
    if (next.user?.id !== account.user.id) return status('expired');
    cloud = next.records;
    revision = next.revision;
    baseline = structuredClone(cloud);
    account.empty = revision === 0;
    needsRefresh = false;
    window.dispatchEvent(new CustomEvent('coursebook:records', {detail:structuredClone(cloud)}));
    status('synced');
  } catch { status('refresh'); }
  finally { applying = false; }
}

// Pull a small revision check on return. Never replace a question under the reader.
async function checkAccount() {
  if (checking || paused || !account.user || document.hidden || account.status === 'expired') return;
  if (Object.keys(pending).length) return flush();
  checking = true;
  try {
    const latest = await request('status');
    if (latest.user?.id !== account.user.id) return status('expired');
    if (latest.revision > revision) needsRefresh = true;
    if (!running && !Object.keys(pending).length) status(needsRefresh ? 'refresh' : 'synced');
    if (needsRefresh) await applyLatest();
  } catch {
    if (account.status === 'synced') status('offline');
  } finally { checking = false; }
}

setInterval(checkAccount, 15000);
window.addEventListener('focus',checkAccount);
window.addEventListener('coursebook:menu',applyLatest);
if (channel) channel.onmessage = () => { checkpoint(); reload(); };
window.addEventListener('pagehide', () => { if (account.user && !paused) queueMicrotask(flush); });
window.addEventListener('online', checkAccount);
window.addEventListener('offline', () => { if (account.status === 'synced') status('offline'); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && account.user && !paused) queueMicrotask(flush);
  if (!document.hidden) void checkAccount();
});
