import test from 'node:test';
import assert from 'node:assert/strict';
import worker, {CoursebookAccount} from '../web/server/worker.mjs';
import {mergeRecord, studyKeys} from '../web/sync.mjs';
import {totals} from '../web/server/main-link.mjs';

test('the main site receives only current aggregate counts, never notes or answers',()=>{
  const result=totals({history_stars:{M130:true,S369:true},history_notes_M130:[{text:'private'}],
    history_prefs:{practiceEpoch:2},history_q_S369:{practiceEpoch:1,graded:true,wrong:true},
    history_q_M130:{practiceEpoch:2,graded:true,picked:'ABCD'},mao_q_C01S01:{graded:true}});
  assert.deepEqual(result.history,{total:500,graded:1,wrong:1,stars:2});
  assert.equal(result.xi.graded,0);
  assert.equal(result.mao.graded,1);
  assert.deepEqual(mergeRecord('history_stars',{}, {M130:true}, {S369:true}),{M130:true,S369:true});
});

test('foreground timers and private annotations alone never trigger a main-site update', async () => {
  const {api, register, accounts, env} = fixture();
  const account = await register();
  const object = accounts.values().next().value;
  const jobs = [], sent = [];
  object.ctx.waitUntil = job => jobs.push(job);
  env.MAILER.study = async msg => { sent.push(msg); return {ok:true}; };
  object.kv.put('link', {generation:'test'});
  const update = (revision,changes) => api('sync',{revision, changes, userId:account.json.user.id},account.cookie);
  assert.equal((await update(0,{history_notes_M10:[{text:'private'}],practice_time:{ms:8,epoch:0}})).status,200);
  assert.equal(sent.length,0);
  await update(1,{history_q_S370:{picked:'C',graded:true,wrong:false}});
  await update(2,{history_prefs:{practiceEpoch:1}});
  await Promise.all(jobs);
  assert.deepEqual(sent.map(x=>x.counts.history.graded),[1,0]);
  assert.doesNotMatch(JSON.stringify(sent),/private|picked|reader@/i);
});

const site = 'https://book.example.org';
const reader = {email: 'Reader@Example.org', password: 'example-passphrase'};
const signup = {email: reader.email, purpose: 'register'};

function fixture() {
  const accounts = new Map(), sent = [];
  const allowed = {limit: async () => ({success: true})};
  const env = {
    COURSEBOOK_MAIL_TOKEN: 'a'.repeat(64),
    AUTH_LIMIT: allowed, MAIL_LIMIT: allowed,
    MAILER: {async sendCode(message) { sent.push(message); return true; }},
    ACCOUNTS: {
      getByName(name) {
        if (!accounts.has(name)) {
          const db = new Map();
          const storage = {
            kv: {get: key => structuredClone(db.get(key)), put: (k, v) => db.set(k, structuredClone(v)),
              delete: key => db.delete(key)},
            async setAlarm(time) { this.nextAlarm = time; }
          };
          accounts.set(name, new CoursebookAccount({storage}, env));
        }
        const object = accounts.get(name);
        return {fetch: (url, init) => object.fetch(new Request(url, init))};
      }
    }
  };
  async function api(action, data, cookie = '', extra = {}) {
    const request = new Request(site + '/api/account/' + action, {
      method: data ? 'POST' : 'GET',
      headers: {'Content-Type': 'application/json', Origin: site, 'X-Coursebook': '1', Cookie: cookie, ...extra},
      body: data ? JSON.stringify(data) : undefined
    });
    const res = await worker.fetch(request, env);
    assert.match(res.headers.get('Cache-Control'), /no-store/);
    const setCookie = res.headers.get('Set-Cookie');
    return {status: res.status, json: await res.json(), setCookie, cookie: setCookie?.split(';')[0]};
  }
  async function register(person = reader) {
    assert.equal((await api('code', {email: person.email, purpose: 'register'})).status, 200);
    const result = await api('register', {...person, code: sent.at(-1).code});
    assert.equal(result.status, 200);
    return result;
  }
  return {env, api, register, sent, accounts};
}

test('Sixiu sync restores progress independently across devices and includes only counts in a linked summary', async () => {
  const {api, register, accounts, env} = fixture();
  const a = await register();
  const b = await api('login', reader);
  const account = accounts.values().next().value;
  const sent = [], jobs = [];
  account.ctx.waitUntil = job => jobs.push(job);
  env.MAILER.study = async msg => { sent.push(msg.counts); return {ok:true}; };
  account.kv.put('link', {generation:'test'});
  const update = (revision,changes) => api('sync',{userId:a.json.user.id,revision,changes},a.cookie);
  const changes = {
    sixiu_q_SXS183:{picked:'A',graded:true,wrong:true},sixiu_notes_SXM099:[{text:'private'}],
    sixiu_stars:{SXM099:true},sixiu_prefs:{mode:'test'},sixiu_exam_full:{picks:{SXS183:'A'}},
    sixiu_review_stars:{at:0},sixiu_study:{seen:{SXM033:true}},sixiu_practice_time:{ms:10},
    q_S01:{graded:true},history_q_S01:{graded:true}
  };
  assert.deepEqual(studyKeys({...changes, sixiu_q_S01:{}, q_SXS001:{}, sixiu_library:{}}),changes);
  assert.equal((await update(0,{sixiu_notes_SXM099:{}})).status,400);
  assert.equal((await update(0,changes)).status,200);
  assert.deepEqual((await api('session',null,b.cookie)).json.records,changes);
  assert.equal((await update(1,{sixiu_prefs:{practiceEpoch:1}})).status,200);
  await Promise.all(jobs);
  assert.deepEqual(sent[0].sixiu,{total:278,graded:1,wrong:1,stars:1});
  assert.equal(sent[1].sixiu.graded,0);
  assert.equal(sent[1].xi.graded,1);
  assert.equal(sent[1].history.graded,1);
  assert.deepEqual(mergeRecord('sixiu_stars',{}, {SXS001:true},{SXM099:true}),{SXS001:true,SXM099:true});
  assert.deepEqual(mergeRecord('sixiu_notes_SXS001',[],[{text:'x'}],[{text:'y'}]),[{text:'y'},{text:'x'}]);
});

test('guest session, request validation and send limits precede account creation', async () => {
  const {api, accounts, env} = fixture();
  assert.deepEqual((await api('session')).json, {user: null});
  assert.equal((await api('sync', {})).status, 401);
  for(const action of ['manage','link-start','link-finish','unlink','passkey-create','passkey-save','passkey-delete']){
    assert.equal((await api(action,{})).status,401);
  }
  for(const action of ['lookup','index'])assert.equal((await api(action,{})).status,404);
  assert.equal((await api('login')).status, 405);
  assert.equal((await api('code', signup, '', {Origin: 'https://example.com'})).status, 403);
  assert.equal((await api('code', signup, '', {'X-Coursebook': ''})).status, 403);
  assert.equal((await api('register', reader, '', {'Content-Type': 'text/plain'})).status, 415);
  assert.equal((await api('register', {...reader, password: 'a'.repeat(4200)})).status, 400);
  assert.equal((await api('code', {...signup, email: 'bad@example..org'})).status, 400);
  env.MAIL_LIMIT = {limit: async () => ({success: false})};
  assert.equal((await api('code', signup)).status, 429);
  assert.equal(accounts.size, 0);
});

test('registration needs a fresh, single-use code bound to the email and action', async () => {
  const {api, accounts, sent} = fixture();
  assert.equal((await api('register', reader)).json.error, 'invalid_code');
  assert.deepEqual((await api('code', signup)).json, {sent: true});
  assert.equal((await api('code', signup)).status, 429);
  const {code, email} = sent[0];
  assert.match(code, /^\d{8}$/);
  assert.equal(email, 'reader@example.org');
  const body = {...reader, code};
  assert.equal((await api('reset', body)).json.error, 'invalid_code');
  assert.equal((await api('register', {...body, email: 'other@example.org'})).json.error, 'invalid_code');
  assert.equal((await api('register', {...body, password: 'short'})).json.error, 'password');
  const first = await api('register', body);
  assert.equal(first.status, 200);
  assert.deepEqual(Object.keys(first.json.user).sort(), ['email', 'id']);
  assert.match(first.setCookie, /^__Host-redSession=.*; Path=\/; Secure; HttpOnly; SameSite=Lax;/);
  assert.equal((await api('register', body)).json.error, 'invalid_code');
  const {kv} = accounts.values().next().value;
  assert.notEqual(kv.get('user').password, reader.password);
  assert.ok(!first.cookie.includes(kv.get('sessions')[0].digest));
  assert.equal(kv.get('challenge'), undefined);
});

test('wrong guesses, expiry and delivery failures invalidate the challenge', async () => {
  for (const reason of ['attempts', 'expired', 'delivery']) {
    const {api, accounts, env, sent} = fixture();
    if (reason === 'delivery') env.MAILER.sendCode = async msg => { sent.push(msg); throw Error('mail failed'); };
    const response = await api('code', signup);
    assert.equal(response.status, reason === 'delivery' ? 503 : 200);
    const account = accounts.values().next().value;
    const code = sent[0].code;
    if (reason === 'expired') account.kv.put('challenge', {...account.kv.get('challenge'), expires: 1});
    if (reason === 'attempts') {
      for (let i = 0; i < 5; i++) {
        const bad = {code: code === '00000000' ? '11111111' : '00000000'};
        assert.equal((await api('register', {...reader, ...bad})).json.error, 'invalid_code');
      }
    }
    assert.equal((await api('register', {...reader, code})).json.error, 'invalid_code');
    await account.alarm();
    assert.equal(account.kv.get('challenge'), undefined);
    assert.equal(account.kv.get('user'), undefined);
  }
});

test('device conflicts preserve both courses and a changed browser cookie cannot mix accounts', async () => {
  const {api, register} = fixture();
  const a = await register();
  assert.equal((await api('login', {...reader, password: 'incorrect-value'})).status, 401);
  const b = await api('login', reader);
  const other = await register({...reader, email: 'another@example.org'});
  const changes = {stars: {S01: true}, q_S01: {wrong: true, graded: true, picked: 'A'},
    mao_notes_C00S01: [{kind: 'note', text: '回头看看这题'}], mao_practice_time: {epoch: 0, ms: 2203}};
  const edit = {userId: a.json.user.id, revision: 0, changes};
  assert.equal((await api('sync', edit, other.cookie)).json.error, 'account_changed');
  for (const invalid of [{password: {}}, {stars: []}, {notes_S01: {}}, {prefs: {constructor: {}}}]) {
    assert.equal((await api('sync', {...edit, changes: invalid}, a.cookie)).status, 400);
  }
  assert.equal((await api('sync', edit, a.cookie)).json.revision, 1);
  assert.deepEqual((await api('status', null, b.cookie)).json, {user: {id: edit.userId}, revision: 1});
  const stale = await api('sync', {...edit, changes: {stars: {S02: true}}}, b.cookie);
  assert.equal(stale.status, 409);
  assert.deepEqual(stale.json.records, changes);
  const stars = mergeRecord('stars', undefined, {S02: true}, stale.json.records.stars);
  assert.equal((await api('sync', {...edit, revision: 1, changes: {stars}}, b.cookie)).json.revision, 2);
  assert.deepEqual((await api('session', null, a.cookie)).json.records.stars, {S01: true, S02: true});
  assert.deepEqual((await api('session', null, other.cookie)).json.records, {});
  assert.match((await api('logout', {userId: edit.userId}, b.cookie)).setCookie, /Max-Age=0/);
  assert.equal((await api('sync', edit, b.cookie)).status, 401);
  assert.equal((await api('session', null, a.cookie)).json.user.id, edit.userId);
});

test('reset revokes all old sessions and leaves study records intact', async () => {
  const {api, register, sent, accounts} = fixture();
  const a = await register(), b = await api('login', reader);
  const changes = {q_M02: {picked: 'AC', graded: true}};
  await api('sync', {userId: a.json.user.id, revision: 0, changes}, a.cookie);
  accounts.values().next().value.kv.put('sent', [Date.now() - 61000]);
  const person = {...reader, password: 'new-long-password'};
  await api('code', {...signup, purpose: 'reset'});
  const result = await api('reset', {...person, code: sent.at(-1).code});
  assert.deepEqual(result.json.user, a.json.user);
  assert.deepEqual(result.json.records, changes);
  for (const {cookie} of [a, b]) assert.equal((await api('session', null, cookie)).json.user, null);
  assert.equal((await api('login', reader)).status, 401);
  assert.deepEqual((await api('login', person)).json.records, changes);
});

test('merge honors removals, newer resets, annotations, study time and in-progress exams', () => {
  const x = {text: 'x'}, y = {text: 'y'}, z = {text: 'z'};
  assert.deepEqual(mergeRecord('mao_notes_C08M10', [x], [y], [x,z]), [z,y]);
  assert.deepEqual(mergeRecord('stars', {M01:true}, {}, {M01:true, M02:true}), {M02:true});
  assert.deepEqual(mergeRecord('q_S03', {}, {practiceEpoch:1}, {practiceEpoch:2}), {practiceEpoch:2});
  assert.equal(mergeRecord('practice_time', {epoch:0,ms:2}, {epoch:0,ms:5}, {epoch:0,ms:7}).ms, 10);
  const exam = {started: 5, picks: {}};
  assert.deepEqual(mergeRecord('mao_exam_full', exam, {...exam, picks: {a:'A'}},
    {...exam, picks: {b:'B'}}).picks, {a:'A', b:'B'});
  assert.deepEqual(studyKeys({session: 'no', user: {}, mao_exam_mixed: {}, notes_S01: []}),
    {mao_exam_mixed: {}, notes_S01: []});
});
