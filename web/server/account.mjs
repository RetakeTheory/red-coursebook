import {createHash, createHmac, randomBytes, randomInt, randomUUID, scryptSync, timingSafeEqual} from 'node:crypto';
import {isStudyKey, studyField} from '../sync.mjs';
import {manageLink, publishSummary, getLink} from './main-link.mjs';

const minute = 60000;
const lifetime = 30 * 24 * 60 * minute;
const hash = value => createHash('sha256').update(value).digest('hex');
const secret = () => randomBytes(32).toString('hex');
const cookie = (value, seconds) => '__Host-redSession=' + value +
  '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=' + seconds;
export const clearCookie = cookie('', 0);

export function reply(data, status = 200, sessionCookie) {
  const headers = {'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff'};
  if (sessionCookie) headers['Set-Cookie'] = sessionCookie;
  return Response.json(data, {status, headers});
}
export const failure = (status, error) => reply({error}, status);

// This runs inside the account Durable Object. Each account's checks and writes
// are synchronous, except the outbound email delivery and alarm scheduling.
function passwordHash(password, salt) {
  return scryptSync(password, salt, 32, {N: 16384, r: 8, p: 5, maxmem: 32 * 1024 * 1024});
}
function validPassword(password) {
  return typeof password === 'string' && [...password].length >= 10 &&
    [...password].length <= 128 && password.trim().length > 0;
}
function same(a, b) {
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}
function codeDigest(key, purpose, email, code) {
  return createHmac('sha256', key).update([purpose, email, code].join('\n')).digest('hex');
}

function safeValue(value, depth = 0) {
  if (depth > 12) return false;
  if (!value || typeof value !== 'object') return true;
  return Object.keys(value).every(k => !['__proto__', 'constructor', 'prototype'].includes(k)
    && safeValue(value[k], depth + 1));
}
function validRecords(changes) {
  return changes && typeof changes === 'object' && !Array.isArray(changes)
    && Object.entries(changes).every(([key, value]) => isStudyKey(key) && value !== null
      && (typeof value === 'object' || (key.endsWith('practice_time') && Number.isFinite(value)))
      && (studyField(key).startsWith('notes_') === Array.isArray(value)) && safeValue(value));
}

export class CoursebookAccount {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.storage = ctx.storage;
    this.kv = ctx.storage.kv;
    this.env = env;
  }

  async fetch(request) {
    const {data, address, session, proof, origin} = await request.json();
    const action = new URL(request.url).pathname.slice(1);
    const now = Date.now();
    // These two index operations are internal DO calls, never public routes.
    if (action === 'lookup') return reply({address:this.kv.get('address')});
    if (action === 'index') {
      const current = this.kv.get('address');
      if (current && current !== address) return failure(409, 'conflict');
      this.kv.put('address', address);
      return reply({ok:true});
    }
    if (action === 'passkey-login') {
      const {loginWithKey} = await import('./passkeys.mjs');
      return loginWithKey(this, data.response, proof, origin);
    }
    if (action === 'code') return this.issueCode(data, now);
    if (action === 'register' || action === 'reset') return this.verify(action, data, address, now);
    if (action === 'login') return this.login(data, address, now);

    const sessions = this.activeSessions(now);
    const digest = hash(session);
    const found = sessions.some(item => same(item.digest, digest));
    const user = this.kv.get('user');
    if (!found || !user) {
      if (['session','status','logout'].includes(action)) return reply({user: null}, 200, clearCookie);
      return failure(401, 'signed_out');
    }
    if (action === 'session') return this.snapshot(user);
    if (action === 'status') return reply({user: {id: user.id}, revision: this.kv.get('study')?.revision || 0});
    // A different tab may have replaced the browser's cookie mid-session.
    if (user.id !== data.userId) return failure(409, 'account_changed');
    if (action === 'manage') {
      const {keyList} = await import('./passkeys.mjs');
      return reply({keys:keyList(this.kv), link:await getLink(this, user)});
    }
    if (action.startsWith('passkey-')) {
      const {manageKeys} = await import('./passkeys.mjs');
      return manageKeys(this, action, {data, address, origin, digest, user});
    }
    if (['link-start','link-finish','unlink'].includes(action)) return manageLink(this, action, user, digest, data);
    if (action === 'logout') {
      this.kv.put('sessions', sessions.filter(item => item.digest !== digest));
      return reply({user: null}, 200, clearCookie);
    }
    if (action === 'sync') return this.sync(data);
    return failure(404, 'not_found');
  }

  async issueCode({email, purpose}, now) {
    if (purpose !== 'register' && purpose !== 'reset') return failure(400, 'invalid');
    const key = this.env.COURSEBOOK_MAIL_TOKEN;
    if (!key || !this.env.MAILER) return failure(503, 'email_unavailable');
    const sent = (this.kv.get('sent') || []).filter(t => now - t < 60 * minute);
    if (sent.length >= 5 || now - sent.at(-1) < minute) return failure(429, 'slow_down');
    const code = String(randomInt(100000000)).padStart(8, '0');
    const digest = codeDigest(key, purpose, email, code);
    this.kv.put('sent', [...sent, now]);
    this.kv.put('challenge', {purpose, digest, attempts: 0, expires: now + 10 * minute});
    await this.storage.setAlarm(now + 10 * minute);
    let delivered = false;
    try {
      delivered = await this.env.MAILER.sendCode({token: key, email, purpose, code});
    } catch { /* Keep recipient and verification data out of error responses. */ }
    if (!delivered) {
      if (this.kv.get('challenge')?.digest === digest) this.kv.delete('challenge');
      return failure(503, 'email_unavailable');
    }
    return reply({sent: true});
  }

  verify(action, {email, password, code}, address, now) {
    if (!validPassword(password)) return failure(400, 'password');
    const item = this.kv.get('challenge');
    if (!item || item.purpose !== action || item.expires <= now) return failure(400, 'invalid_code');
    if (typeof code !== 'string' || !/^\d{8}$/.test(code) ||
        !same(item.digest, codeDigest(this.env.COURSEBOOK_MAIL_TOKEN, action, email, code))) {
      if (++item.attempts >= 5) this.kv.delete('challenge');
      else this.kv.put('challenge', item);
      return failure(400, 'invalid_code');
    }
    this.kv.delete('challenge');
    const user = this.kv.get('user');
    if (action === 'register' && user) return failure(409, 'registered');
    if (action === 'reset' && !user) return failure(404, 'not_registered');
    const salt = secret();
    const account = {id: user?.id || randomUUID(), email, salt,
      password: passwordHash(password, salt).toString('hex')};
    this.kv.put('user', account);
    this.kv.delete('attempts');
    this.kv.delete('sessions');
    this.kv.delete('keys');
    this.kv.delete('enroll');
    this.kv.delete('linkChallenge');
    return this.signIn(account, address, now);
  }

  async login({password}, address, now) {
    if (typeof password !== 'string' || password.length > 256) return failure(400, 'credentials');
    const recent = (this.kv.get('attempts') || []).filter(t => now - t < 10 * minute);
    if (recent.length >= 8) return failure(429, 'slow_down');
    const user = this.kv.get('user');
    const digest = passwordHash(password, user?.salt || secret());
    if (!user || !timingSafeEqual(digest, Buffer.from(user.password, 'hex'))) {
      this.kv.put('attempts', [...recent, now]);
      if (!user) await this.storage.setAlarm(now + 10 * minute);
      return failure(401, 'credentials');
    }
    this.kv.delete('attempts');
    return this.signIn(user, address, now);
  }

  activeSessions(now) {
    return (this.kv.get('sessions') || []).filter(item => item.expires > now);
  }

  signIn(user, address, now) {
    const token = secret();
    const sessions = this.activeSessions(now).slice(-7);
    sessions.push({digest: hash(token), expires: now + lifetime});
    this.kv.put('sessions', sessions);
    return this.snapshot(user, cookie(address + '.' + token, lifetime / 1000));
  }

  snapshot({id, email}, sessionCookie) {
    const state = this.kv.get('study') || {revision: 0, records: {}};
    return reply({user: {id, email}, ...state}, 200, sessionCookie);
  }

  sync({revision, changes}) {
    if (!Number.isSafeInteger(revision) || !validRecords(changes)) return failure(400, 'invalid');
    const current = this.kv.get('study') || {revision: 0, records: {}};
    if (revision !== current.revision) return reply({error: 'conflict', ...current}, 409);
    const records = {...current.records, ...changes};
    // Four banks can store a result and an annotation for each of 1,218 questions.
    if (Object.keys(records).length > 2500 || Buffer.byteLength(JSON.stringify(records)) > 900000) {
      return failure(413, 'too_large');
    }
    const next = revision + 1;
    this.kv.put('study', {revision: next, records});
    // Timer checkpoints, navigation and notes must not produce main-site writes.
    const changedCounts = Object.entries(changes).some(([key, value]) => {
      const prior = current.records[key];
      const field = studyField(key);
      if (field === 'stars') return true;
      if (field === 'prefs') return (value.practiceEpoch || 0) !== (prior?.practiceEpoch || 0);
      return field.startsWith('q_') && (!prior || ['graded','wrong','practiceEpoch'].some(k => value[k] !== prior[k]));
    });
    if (changedCounts && this.kv.get('link')) this.ctx.waitUntil(publishSummary(this));
    return reply({revision: next});
  }

  async alarm() {
    const now = Date.now();
    if (this.kv.get('publishRetry')) await publishSummary(this);
    const next = [];
    const item = this.kv.get('challenge');
    if (item?.expires > now) next.push(item.expires);
    else this.kv.delete('challenge');
    for (const [key, duration] of [['attempts', 10 * minute], ['sent', 60 * minute]]) {
      const until = (this.kv.get(key) || []).at(-1) + duration;
      if (until > now) next.push(until);
      else this.kv.delete(key);
    }
    const retry = this.kv.get('publishRetry');
    if (retry) next.push(retry);
    if (next.length) await this.storage.setAlarm(Math.min(...next));
  }
}
