import {createHmac, timingSafeEqual} from 'node:crypto';
import {generateAuthenticationOptions, generateRegistrationOptions,
  verifyAuthenticationResponse, verifyRegistrationResponse} from '@simplewebauthn/server';
import {failure, reply} from './account.mjs';

const ttl = 120000;
const unavailable = () => failure(400, 'passkey_failed');
const handle = id => Buffer.from(id).toString('base64url');
const ticket = (key, text) => createHmac('sha256', key).update('red.get.v1\n' + text).digest('hex');

function site(origin) {
  if (origin !== 'https://red.rettheory.top' && !/^https:\/\/(?:localhost|127\.0\.0\.1):\d+$/.test(origin))
    throw Error('Unexpected origin');
  return {expectedOrigin: origin, expectedRPID: new URL(origin).hostname, requireUserVerification: true};
}

export async function beginLogin(env, origin) {
  const options = await generateAuthenticationOptions({rpID: site(origin).expectedRPID,
    userVerification: 'required', timeout: ttl});
  const data = options.challenge + '.' + (Date.now() + ttl);
  const value = data + '.' + ticket(env.COURSEBOOK_MAIL_TOKEN, data);
  return reply(options, 200, '__Host-redPasskey=' + value + '; Path=/; Max-Age=120; Secure; HttpOnly; SameSite=Strict');
}

// A random, stable account UUID is the discoverable credential's user handle.
// The index only locates the account. The assertion must still verify inside it.
export async function locate(env, cookie, response) {
  const match = cookie?.match(/(?:^|;\s*)__Host-redPasskey=([\w-]{43})\.(\d{13})\.([0-9a-f]{64})(?:;|$)/);
  const id = response?.response?.userHandle;
  if (!match || Number(match[2]) <= Date.now() || !/^[\w-]{48}$/.test(id)) return null;
  const mac = ticket(env.COURSEBOOK_MAIL_TOKEN, match[1] + '.' + match[2]);
  if (!timingSafeEqual(Buffer.from(match[3]), Buffer.from(mac))) return null;
  const ref = env.ACCOUNTS.getByName('handle:' + id);
  const {address} = await (await ref.fetch('https://account.internal/lookup', {method:'POST',body:'{}'})).json();
  if (!address) return null;
  return {address, challenge: match[1], expires: Number(match[2])};
}

export async function loginWithKey(account, response, proof, origin) {
  const {kv} = account;
  const user = kv.get('user');
  if (!user || response?.response?.userHandle !== handle(user.id)) return unavailable();
  const credential = (kv.get('keys') || []).find(k => k.id === response.id);
  if (!credential) return unavailable();
  let result;
  try {
    result = await verifyAuthenticationResponse({response, ...site(origin), expectedChallenge: proof.challenge,
      credential: {...credential, publicKey: new Uint8Array(credential.publicKey)}});
  } catch { return unavailable(); }
  const now = Date.now();
  const keys = kv.get('keys') || [];
  const active = keys.find(k => k.id === credential.id && k.counter === credential.counter);
  const used = (kv.get('challenges') || []).filter(c => c.expires > now);
  // Synchronized credentials may always report a zero signature counter.
  if (!result.verified || !active || proof.expires <= now || used.some(c => c.challenge === proof.challenge))
    return unavailable();
  kv.put('challenges', [...used, {challenge: proof.challenge, expires: proof.expires}]);
  active.counter = result.authenticationInfo.newCounter;
  active.lastUsed = now;
  kv.put('keys', keys);
  return account.signIn(user, proof.address, now);
}

export function keyList(kv) {
  return (kv.get('keys') || []).map(({id, name, created, lastUsed}) => ({id, name, created, lastUsed}));
}

export async function manageKeys(account, action, {data, address, origin, digest, user}) {
  const {kv} = account;
  const keys = kv.get('keys') || [];
  const valid = () => account.activeSessions(Date.now()).some(s => s.digest === digest);
  if (action === 'passkey-delete') {
    if (!keys.some(k => k.id === data.id)) return unavailable();
    kv.put('keys', keys.filter(k => k.id !== data.id));
    return reply({keys: keyList(kv)});
  }
  if (keys.length >= 8) return failure(409, 'key_limit');
  if (action === 'passkey-create') {
    const options = await generateRegistrationOptions({rpName: '红课题本', rpID: site(origin).expectedRPID,
      userName: user.email, userID: new TextEncoder().encode(user.id), timeout: ttl,
      attestationType: 'none', excludeCredentials: keys.map(k => ({id:k.id})),
      authenticatorSelection: {residentKey: 'required', userVerification: 'required'}});
    if (!valid()) return failure(401, 'signed_out');
    kv.put('enroll', {digest, challenge:options.challenge, expires:Date.now()+ttl});
    return reply(options);
  }
  const item = kv.get('enroll');
  if (!item || item.digest !== digest || item.expires <= Date.now()) return unavailable();
  kv.delete('enroll');
  let result;
  try {
    result = await verifyRegistrationResponse({response: data.response, ...site(origin), expectedChallenge:item.challenge});
  } catch { return unavailable(); }
  if (!result.verified || !result.registrationInfo) return unavailable();
  const {id, publicKey, counter} = result.registrationInfo.credential;
  const index = account.env.ACCOUNTS.getByName('handle:' + handle(user.id));
  const linked = await index.fetch('https://account.internal/index', {method:'POST',body:JSON.stringify({address})});
  const latest = kv.get('keys') || [];
  if (!linked.ok || !valid() || latest.length >= 8 || latest.some(k => k.id === id)) return unavailable();
  const name = typeof data.name === 'string' ? data.name.trim().slice(0,32) : '';
  kv.put('keys', [...latest, {id, publicKey, counter, name: name || '通行密钥', created: Date.now()}]);
  return reply({keys: keyList(kv)});
}
