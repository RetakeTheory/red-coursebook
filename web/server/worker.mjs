import {createHash} from 'node:crypto';
import {CoursebookAccount, failure, reply, clearCookie} from './account.mjs';

export {CoursebookAccount};

const authRoutes = new Set(['code', 'register', 'reset', 'login', 'passkey-options', 'passkey-login']);
const sessionRoutes = new Set(['session', 'status', 'sync', 'logout', 'manage', 'passkey-create',
  'passkey-save', 'passkey-delete', 'link-start', 'link-finish', 'unlink']);
const emailPattern = /^[a-z0-9._%+'-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

async function readBody(request, maxBytes) {
  if (!request.body || Number(request.headers.get('Content-Length')) > maxBytes) return null;
  const reader = request.body.getReader();
  const parts = [];
  let total = 0;
  while (true) {
    const {done, value} = await reader.read();
    if (done) break;
    if ((total += value.length) > maxBytes) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  try {
    const parsed = JSON.parse(await new Blob(parts).text());
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  } catch { /* Reject malformed requests without reflecting the input. */ }
  return null;
}

async function route(request, env) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/account/')) return env.ASSETS.fetch(request);
  const action = url.pathname.slice('/api/account/'.length);
  const auth = authRoutes.has(action);
  if (!auth && !sessionRoutes.has(action)) return failure(404, 'not_found');
  const writing = action !== 'session' && action !== 'status';
  if (request.method !== (writing ? 'POST' : 'GET')) return failure(405, 'method');
  const origin = request.headers.get('Origin');
  if (request.headers.get('X-Coursebook') !== '1' || ((origin || writing) && origin !== url.origin)) {
    return failure(403, 'origin');
  }
  if (writing && request.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/json') {
    return failure(415, 'json');
  }
  const cookie = request.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-redSession=([\da-f]{64})\.([\da-f]{64})(?:;|$)/);
  if (!auth && !cookie) {
    if (!writing) return reply({user: null});
    if (action === 'logout') return reply({user: null}, 200, clearCookie);
    return failure(401, 'signed_out');
  }
  if (auth) {
    const key = request.headers.get('CF-Connecting-IP') || 'local';
    if (!(await env.AUTH_LIMIT.limit({key})).success ||
        (action === 'code' && !(await env.MAIL_LIMIT.limit({key})).success)) return failure(429, 'slow_down');
  }
  const limit = action === 'sync' ? 1024 * 1024 : action.startsWith('passkey-') ? 32768 : 4096;
  const data = writing ? await readBody(request, limit) : {};
  if (!data) return failure(400, 'invalid');
  let address = cookie?.[1], proof;
  if (auth && action.startsWith('passkey-')) {
    const {beginLogin, locate} = await import('./passkeys.mjs');
    if (action === 'passkey-options') return beginLogin(env, origin);
    proof = await locate(env, request.headers.get('Cookie'), data.response);
    if (!proof) return failure(400, 'passkey_failed');
    address = proof.address;
  } else if (auth) {
    const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
    const [local, domain] = email.split('@');
    if (email.length > 254 || local.length > 64 || !emailPattern.test(email) ||
        local.startsWith('.') || local.endsWith('.') || email.includes('..') ||
        domain.split('.').some(part => part.startsWith('-') || part.endsWith('-') || part.length > 63)) {
      return failure(400, 'email');
    }
    data.email = email;
    address = createHash('sha256').update(email).digest('hex');
  }
  const account = env.ACCOUNTS.getByName(address);
  return account.fetch('https://account.internal/' + action, {
    method: 'POST',
    body: JSON.stringify({data, address, proof, origin, session: auth ? null : cookie[2]})
  });
}

export default {
  async fetch(request, env) {
    try { return await route(request, env); }
    catch (err) {
      console.error('Coursebook request failed', err.name);
      return failure(503, 'unavailable');
    }
  }
};
