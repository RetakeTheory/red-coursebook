import {randomUUID, createHash} from 'node:crypto';
import {failure, reply} from './account.mjs';

import {courses, coursePrefix} from '../../site/courses.mjs';

// Only these integers leave the coursebook. No selections, notes, credentials or email.
export function totals(records) {
  const result = {};
  for (const [course,{total}] of Object.entries(courses)) {
    const prefix = coursePrefix(course);
    const epoch = records[prefix+'prefs']?.practiceEpoch || 0;
    const stars = records[prefix+'stars'] || {};
    const count = {total, graded:0, wrong:0, stars:0};
    for (const [key, record] of Object.entries(records)) {
      if (!key.startsWith(prefix+'q_')) continue;
      if (record.graded && (record.practiceEpoch || 0) === epoch) count.graded++;
      if (record.wrong) count.wrong++;
    }
    count.stars = Object.values(stars).filter(flag => flag === true).length;
    for (const field of ['graded','wrong','stars']) count[field] = Math.min(count[field], total);
    result[course] = count;
  }
  return result;
}

async function call(account, action, id, payload) {
  const env = account.env;
  if (!env.MAILER || !env.COURSEBOOK_MAIL_TOKEN) throw Error('Missing binding');
  return env.MAILER.study({token: env.COURSEBOOK_MAIL_TOKEN, action, bookId:id, ...payload});
}

function detach(kv, generation) {
  if (kv.get('link')?.generation === generation) {
    kv.delete('link');
    kv.delete('publishRetry');
  }
}

export async function getLink(account, user) {
  const {kv} = account;
  const link = kv.get('link');
  if (!link) return null;
  try {
    const result = await call(account,'status',user.id,{generation:link.generation});
    if (result.ok) return {uid:link.uid, pending:!!kv.get('publishRetry')};
    if (result.error === 'missing') { detach(kv, link.generation); return null; }
  } catch { /* Keep the local association on a transient RPC failure. */ }
  return {uid:link.uid, pending:true};
}

export async function publishSummary(account) {
  const {kv} = account;
  const link = kv.get('link');
  if (!link) return;
  const {revision,records} = kv.get('study') || {revision:0, records:{}};
  try {
    const result = await call(account,'publish',kv.get('user').id,
      {generation:link.generation,revision,counts:totals(records)});
    if (result.error === 'missing') return detach(kv,link.generation);
    if (!result.ok) throw Error('Retry');
    if (kv.get('link')?.generation === link.generation && (kv.get('study')?.revision || 0) === revision) kv.delete('publishRetry');
  } catch {
    if (kv.get('link')?.generation !== link.generation) return;
    const retry = Date.now() + 60000;
    kv.put('publishRetry',retry);
    await account.storage.setAlarm(retry);
  }
}

export async function manageLink(account, action, user, digest, data) {
  const {kv} = account;
  const current = kv.get('link');
  if (action === 'unlink') {
    if (!current) return reply({link:null});
    const res = await call(account,'unlink',user.id,{generation:current.generation});
    if (!res.ok && res.error !== 'missing') return failure(503,'unavailable');
    detach(kv,current.generation);
    return reply({link:null});
  }
  if (current) return failure(409,'already_linked');
  if (action === 'link-start') {
    const nonce = randomUUID();
    kv.put('linkChallenge', {nonce, digest, expires:Date.now()+180000});
    return reply({nonce,bookId:user.id,emailHash:createHash('sha256').update(user.email).digest('hex')});
  }
  const challenge = kv.get('linkChallenge');
  if (!challenge || challenge.digest !== digest || challenge.expires <= Date.now()) return failure(400,'link_expired');
  kv.delete('linkChallenge');
  const {revision,records} = kv.get('study') || {revision:0,records:{}};
  const generation = randomUUID();
  const result = await call(account,'bind',user.id,{generation,nonce:challenge.nonce,
    proof:data.proof,revision,counts:totals(records)});
  if (!result.ok) return failure(409,result.error === 'taken' ? 'already_linked' : 'link_expired');
  kv.put('link',{generation,uid:result.uid});
  if (kv.get('study')?.revision > revision) account.ctx.waitUntil(publishSummary(account));
  return reply({link:{uid:result.uid}});
}
