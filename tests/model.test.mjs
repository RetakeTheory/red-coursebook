import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {newTest,paperPlan,questionPoints,orderSeed,orderedOptions,shownLetters,selectOption,testResult,bookGroups} from '../site/model.mjs';
import {courses} from '../site/courses.mjs';
import {filledAnswers} from '../site/study.mjs';
import {answerStatus,optionMark,progressCounts} from '../site/answer-ui.mjs';
import {bookBytes,bookSections} from '../site/export.mjs';
import {gradedEvidence,measureReadiness,restoredEvidence} from '../site/readiness.mjs';
const bank=JSON.parse(await readFile(new URL('../site/bank.json',import.meta.url),'utf8')).questions;
const byId=new Map(bank.map(q=>[q.id,q]));
const mao=JSON.parse(await readFile(new URL('../site/mao.json',import.meta.url),'utf8'));
const history=JSON.parse(await readFile(new URL('../site/history.json',import.meta.url),'utf8'));

const sixiu=JSON.parse(await readFile(new URL('../site/sixiu.json',import.meta.url),'utf8'));

test('The course picker and account summaries agree with all shipped banks', async()=>{
  for(const {name,file,total} of Object.values(courses)){
    const {questions}=JSON.parse(await readFile(new URL('../site/'+file,import.meta.url),'utf8'));
    assert.equal(questions.length,total,name);
    assert.equal(new Set(questions.map(q=>q.id)).size,total,name);
  }
  assert.equal(courses.sixiu.name,'思修');
  assert.equal(courses.sixiu.full,true);
});

test('Sixiu preserves printed gaps, 1,156 options, a full paper and export references',()=>{
  const {questions}=sixiu;
  assert.equal(sixiu.course,'思想道德与法治');
  assert.equal(questions.length,278);
  assert.equal(questions.reduce((n,q)=>n+q.options.length,0),1156);
  for(const [kind,last,skip] of [['single',183,[16,146]],['multi',99,[6,62]]]){
    const qs=questions.filter(q=>q.kind===kind);
    assert.deepEqual(qs.map(q=>q.number),Array.from({length:last},(_,i)=>i+1).filter(n=>!skip.includes(n)));
    for(const q of qs){
      assert.equal(q.id,(kind==='single'?'SXS':'SXM')+String(q.number).padStart(3,'0'));
      assert.ok(q.stem.trim()&&!q.stem.includes('答案：'));
      assert.match(q.options.map(o=>o.key).join(''),kind==='single'?/^ABCD$/:/^ABCDE?$/);
      assert.ok(q.options.every(o=>o.text.trim().length>0));
      assert.ok(q.answer.length>0);
      assert.equal(q.answer.length===1,kind==='single');
      assert.equal(q.options.filter(o=>q.answer.includes(o.key)).map(o=>o.key).join(''),q.answer);
    }
  }
  const lookup=new Map(questions.map(q=>[q.id,q]));
  const paper=newTest(questions,100,0,'full');
  assert.deepEqual(paper.ids,questions.map(q=>q.id));
  assert.equal(paperPlan('full',questions).max,834);
  paper.picks=Object.fromEntries(questions.map(q=>[q.id,q.answer]));
  assert.deepEqual(testResult(paper,lookup),{right:278,wrong:0,unanswered:0,score:834,max:834});
  const sections=bookSections(sixiu,{stars:['SXS183'],mistakes:['SXM099']},'all').sections;
  assert.match(sections[0].items[0].stem,/单选题 第 183 题/);
  assert.match(sections[1].items[0].stem,/多选题 第 99 题/);
  assert.equal(sections[1].items[0].answer,'正确答案　A、B、C、D');
});

test('History keeps the printed numbering, all 2012 options and every answer',()=>{
  const {questions}=history;
  assert.equal(questions.length,500);
  assert.equal(questions.reduce((total,q)=>total+q.options.length,0),2012);
  for(const [i,q] of questions.entries()){
    const single=i<370,n=single?i+1:i-369;
    assert.equal(q.id,(single?'S':'M')+String(n).padStart(2,'0'));
    assert.equal(q.number,n);
    assert.equal(q.kind,single?'single':'multi');
    assert.ok(q.stem.includes('（　　）'));
    assert.doesNotMatch(q.stem,/[（(]\s*[A-E][A-E\s]*[）)]/);
    assert.match(q.options.map(o=>o.key).join(''),/^ABCDE?$/);
    assert.ok(q.options.every(o=>o.text.trim().length>0));
    assert.equal(q.answer.length===1,single);
    assert.equal(q.options.filter(o=>q.answer.includes(o.key)).map(o=>o.key).join(''),q.answer);
  }
  const paper=newTest(questions,100,0,'full');
  assert.deepEqual(paper.ids,questions.map(q=>q.id));
  const lookup=new Map(questions.map(q=>[q.id,q]));
  paper.picks=Object.fromEntries(questions.map(q=>[q.id,q.answer]));
  assert.equal(testResult(paper,lookup).score,1500);
  const entry=bookSections(history,{stars:['S370'],mistakes:['M130']},'all').sections;
  assert.ok(entry[0].items[0].stem.includes('______'));
  assert.ok(entry[1].items[0].answer.includes('A、B、C、D'));
});

test('Unsubmitted tests and pending multiple answers never reveal the key',()=>{
  const entry={picked:'AC',graded:false};
  for(const answer of ['A','AC','BD']){
    assert.equal(answerStatus(entry,answer,true),'answered');
    assert.equal(answerStatus(entry,answer,false),'draft');
    assert.deepEqual([...'ABCD'].map(key=>optionMark(entry,answer,key)),['selected','','selected','']);
  }
  entry.graded=true;
  assert.equal(answerStatus(entry,'AC',false),'right');
  assert.equal(answerStatus(entry,'AB',false),'wrong');
  assert.deepEqual([...'ABCD'].map(key=>optionMark(entry,'AB',key)),['correct','missed','incorrect','']);
  assert.equal(answerStatus({picked:'',graded:true},'AB',true),'empty');
});

test('Answer sheet totals exclude drafts and unseen questions',()=>{
  assert.deepEqual(progressCounts(['right','wrong','draft','empty','right']),
    {done:3,total:5,right:2,wrong:1,draft:1,empty:1});
  assert.deepEqual(progressCounts(['unseen','seen']),{done:1,total:2,seen:1,unseen:1});
  assert.deepEqual(progressCounts(['answered','empty']),{done:1,total:2,answered:1,empty:1});
});

test('Review exports keep the source letters and deduplicate starred errors in both formats',()=>{
  const groups={stars:['C01S17'],mistakes:['C01S17','C00S01']};
  const book=bookSections(mao,groups,'all');
  assert.deepEqual(book.sections.map(section=>section.items.length),[1,1]);
  assert.equal(bookSections(mao,groups,'stars').sections.length,1);
  assert.equal(bookSections(mao,groups,'mistakes').sections[0].items.length,2);
  const decode=bytes=>new TextDecoder().decode(bytes);
  const md=decode(bookBytes(book,'md')),word=bookBytes(book,'docx');
  assert.deepEqual([...word.slice(0,4)],[80,75,3,4]);
  assert.deepEqual([...word.slice(-22,-18)],[80,75,5,6]);
  assert.ok(decode(word).includes('word/document.xml'));
  for(const file of [md,decode(word)]){
    assert.equal(file.split('正确答案').length,3);
    assert.ok(file.includes('第一章 多选题 第 17 题'));
    assert.ok(file.includes('A、C、E'));
    assert.ok(file.includes('D．马克思主义中国化时代化'));
  }
});

test('Special characters and new lines are escaped in Word text and Markdown',()=>{
  const book={title:'题本',course:'习概',sections:[{heading:'星标题',items:[
    {stem:'A < B & C > D\n[*]',options:['A．答案'],answer:'A'}]}]};
  const xml=new TextDecoder().decode(bookBytes(book,'docx'));
  assert.match(xml,/A &lt; B &amp; C &gt; D/);
  assert.ok(xml.includes('<w:br/>'));
  assert.ok(new TextDecoder().decode(bookBytes(book,'md')).includes('\\[\\*\\]'));
});

test('Consecutive correct attempts consolidate immediately and a later error restarts the streak',()=>{
  const it=bank[0],records={[it.id]:{practiceEpoch:0}},row=records[it.id];
  const answer=correct=>{row.readiness=gradedEvidence(row.readiness,correct);};
  const result=()=>measureReadiness([it],records,0).percent;
  assert.equal(result(),0);
  answer(false);assert.equal(result(),20);
  answer(true);assert.equal(result(),70);
  answer(true);assert.equal(result(),100);
  answer(true);assert.equal(result(),100);
  answer(false);assert.equal(result(),20);
  answer(true);assert.equal(result(),70);
  answer(true);assert.equal(result(),100);
  assert.equal(measureReadiness([it],records,1).percent,0);
});

test('Legacy practice and dated readiness keep their known progress on upgrade',()=>{
  const correct=restoredEvidence({graded:true,picked:'BD'},'BD');
  assert.deepEqual(correct,{correct:true,correctStreak:1,consolidated:false});
  assert.equal(restoredEvidence({graded:true,picked:'BA'},'BD').correct,false);
  assert.equal(restoredEvidence({graded:true,picked:'BD',wrong:true},'BD').correct,false);
  assert.equal(restoredEvidence({graded:false,picked:'B',wrong:true},'BD'),null);
  assert.equal(restoredEvidence({graded:true,picked:''},'BD'),null);
  assert.equal(gradedEvidence(correct,true).consolidated,true);
  for(const consolidated of [false,true]){
    const dated={correct:true,firstCorrectDay:20261130,consolidated};
    const restored=restoredEvidence({readiness:dated,graded:false,picked:''},'BD');
    assert.equal(restored.correctStreak,consolidated?2:1);
    assert.equal(restored.consolidated,consolidated);
    assert.equal(gradedEvidence(restored,true).consolidated,true);
  }
  const wrong=restoredEvidence({readiness:{correct:false,firstCorrectDay:null,consolidated:false},graded:false,picked:''},'BD');
  assert.equal(wrong.correctStreak,0);assert.equal(gradedEvidence(wrong,true).consolidated,false);
});

test('Interrupted submission replay credits each paper once while a new paper can consolidate',()=>{
  const first=gradedEvidence(null,true,'test:single:100:200');
  const resumed=restoredEvidence({readiness:first,graded:false,picked:''},'BD');
  const replay=gradedEvidence(resumed,true,'test:single:100:200');
  assert.equal(replay.correctStreak,1);assert.equal(replay.consolidated,false);
  assert.deepEqual(replay,resumed);
  const next=gradedEvidence(replay,true,'test:single:210:230');
  assert.equal(next.correctStreak,2);assert.equal(next.consolidated,true);
  const wrong=gradedEvidence(next,false,'test:multi:230:260');
  assert.equal(wrong.correctStreak,0);
  assert.deepEqual(gradedEvidence(wrong,false,'test:multi:230:260'),wrong);
  assert.equal(gradedEvidence(wrong,true).correctStreak,1);
});

test('Full-bank readiness gives partial credit and only reports 100 when every question is consolidated',()=>{
  const records={};
  assert.equal(measureReadiness([],records,0).percent,0);
  for(const questions of [bank,mao.questions,history.questions,sixiu.questions]){
    const total=questions.length,first=questions[0].id;
    records[first]={readiness:gradedEvidence(null,false)};
    assert.ok(measureReadiness(questions,records,0).percent>0);
    for(const {id} of questions)records[id]={readiness:gradedEvidence(null,true)};
    assert.deepEqual(measureReadiness(questions,records,0),{total,attempted:total,correct:total,consolidated:0,percent:70});
    for(const {id} of questions.slice(1))records[id].readiness=gradedEvidence(records[id].readiness,true);
    const almost=measureReadiness(questions,records,0);
    assert.equal(almost.consolidated,total-1);assert.ok(almost.percent<100);
    records[first].readiness=gradedEvidence(records[first].readiness,true);
    assert.equal(measureReadiness(questions,records,0).percent,100);
  }
});

test('Mao chapters preserve printed numbering, options and the printed multiple-answer exception',()=>{
  assert.equal(mao.questions.length,340);
  assert.equal(new Set(mao.questions.map(q=>q.id)).size,340);
  assert.deepEqual(mao.chapters.map(c=>c.label),['导论','第一章','第二章','第三章','第四章','第五章','第六章','第七章','第八章']);
  const sizes=[[17,11],[16,17],[21,13],[25,17],[20,18],[22,14],[36,26],[19,17],[21,10]];
  for(const [i,c] of mao.chapters.entries()){
    const group=mao.questions.filter(q=>q.chapter===c.id);
    assert.deepEqual(['single','multi'].map(k=>group.filter(q=>q.kind===k).length),sizes[i]);
    for(const kind of ['single','multi']){
      const printed=group.filter(q=>(q.sourceKind||q.kind)===kind);
      assert.deepEqual(printed.map(q=>q.number),printed.map((_,n)=>n+1));
    }
  }
  for(const q of mao.questions){
    assert.ok(!byId.has(q.id));assert.match(q.stem,/（　　）/);
    assert.doesNotMatch(q.stem,/[（(]\s*[A-EＡ-Ｅ](?:[、,，\s]*[A-EＡ-Ｅ])*\s*[）)]/);
    const keys=q.options.map(o=>o.key).join('');
    assert.match(keys,/^ABCDE?$/);assert.ok(q.options.every(o=>o.text.trim()));
    assert.ok(q.answer.length>0&&[...q.answer].every(k=>keys.includes(k)));assert.equal(q.answer.length===1,q.kind==='single');
  }
  const special=mao.questions.find(q=>q.id==='C01S17');
  assert.deepEqual([special.sourceKind,special.kind,special.answer],['single','multi','ACE']);
});
test('All four banks draw each requested paper without repeats and award 60 for a perfect paper',()=>{
  for(const questions of [bank,mao.questions,history.questions,sixiu.questions]){
    const lookup=new Map(questions.map(q=>[q.id,q]));
    for(const [format,single,multi] of [['single',20,0],['multi',0,12],['mixed',10,6]]){
      const length=single+multi,plan=paperPlan(format,questions);
      assert.equal(plan.length,length);assert.equal(plan.max,60);
      assert.deepEqual(plan.sections.map(s=>[s.kind,s.count,s.points]),
        [['single',single,3],['multi',multi,5]].filter(([,count])=>count));
      for(let run=0;run<25;run++){
        const exam=newTest(questions,1000,run+1,format);
        assert.equal(exam.format,format);assert.equal(exam.ids.length,length);assert.equal(new Set(exam.ids).size,length);
        assert.deepEqual(exam.ids.map(id=>lookup.get(id).kind),[...Array(single).fill('single'),...Array(multi).fill('multi')]);
        for(const id of exam.ids){
          const q=lookup.get(id),opts=orderedOptions(q,exam.seed),letters=shownLetters(opts,q.answer).split('、');
          exam.picks[id]=letters.map(l=>opts[l.charCodeAt(0)-65].key).sort().join('');
        }
        assert.deepEqual(testResult(exam,lookup),{right:length,wrong:0,unanswered:0,score:60,max:60});
      }
    }
  }
});
test('The full Mao exam covers every chapter once in source order and gives three points per question',()=>{
  const questions=mao.questions,lookup=new Map(questions.map(q=>[q.id,q]));
  const exam=newTest(questions,1000,91,'full');
  assert.equal(exam.format,'full');
  assert.deepEqual(exam.ids,questions.map(q=>q.id));
  assert.equal(new Set(exam.ids).size,340);
  assert.equal(exam.ids.filter(id=>lookup.get(id).kind==='single').length,197);
  assert.deepEqual([...new Set(exam.ids.map(id=>lookup.get(id).chapter))],mao.chapters.map(c=>c.id));
  assert.deepEqual(exam.picks,{});
  for(const q of questions)exam.picks[q.id]=q.answer;
  assert.deepEqual(testResult(exam,lookup),{right:340,wrong:0,unanswered:0,score:1020,max:1020});
  exam.picks.C01S17='AC';
  assert.deepEqual(testResult(exam,lookup),{right:339,wrong:1,unanswered:0,score:1017,max:1020});
});
test('All original positions, options and keys are present',()=>{
  assert.equal(byId.size,100);
  for(const [kind,count,keys] of [['single',70,'ABCD'],['multi',30,'ABCDE']]){
    const questions=bank.filter(q=>q.kind===kind);
    assert.deepEqual(questions.map(q=>q.number),Array.from({length:count},(_,i)=>i+1));
    for(const q of questions){assert.equal(q.options.map(o=>o.key).join(''),keys);assert.ok(q.stem.includes('（　　）'));assert.ok(!/[（(]\s*[A-E][A-E\s]*[）)]/.test(q.stem));
      assert.ok(q.answer.length&&(kind==='single')===(q.answer.length===1));assert.ok([...q.answer].every(k=>keys.includes(k)));}
  }
});
test('A presentation order never changes what an answer means',()=>{
  for(const q of bank){
    const seed=orderSeed(true),opts=orderedOptions(q,seed);
    assert.deepEqual(orderedOptions(q,0),q.options);
    assert.notDeepEqual(opts,q.options);assert.deepEqual(orderedOptions(q,seed),opts);
    const displayed=shownLetters(opts,q.answer).split('、');
    assert.equal(displayed.map(l=>opts[l.charCodeAt(0)-65].key).sort().join(''),q.answer);
  }
});
test('Older mixed papers keep three points for every question whether or not the format field was saved',()=>{
  const qs=[...bank.filter(q=>q.kind==='single').slice(0,14),...bank.filter(q=>q.kind==='multi').slice(0,6)];
  for(const format of [undefined,'random']){
    const exam={format,ids:qs.map(q=>q.id),picks:Object.fromEntries(qs.map(q=>[q.id,q.answer]))};
    assert.equal(questionPoints(format,'multi'),3);
    exam.picks[qs[14].id]=qs[14].answer.slice(1);
    assert.deepEqual(testResult(exam,byId),{right:19,wrong:1,unanswered:0,score:57,max:60});
  }
});
test('Starred errors have one home and retain their error until corrected',()=>{
  const qs=[{id:'a'},{id:'b'},{id:'c'}],errors={a:{wrong:true},b:{wrong:true}},flags={a:true,c:true};
  assert.deepEqual(bookGroups(qs,errors,flags),{stars:['a','c'],mistakes:['b']});
  delete flags.a;
  assert.deepEqual(bookGroups(qs,errors,flags),{stars:['c'],mistakes:['a','b']});
  flags.a=true;errors.a.wrong=false;
  assert.deepEqual(bookGroups(qs,errors,flags),{stars:['a','c'],mistakes:['b']});
  delete flags.a;
  assert.deepEqual(bookGroups(qs,errors,flags),{stars:['c'],mistakes:['b']});
});
test('Unattempted, wrong and correct answers partition an early submission',()=>{
  const e=newTest(bank,1000,0,'mixed');
  assert.deepEqual(testResult(e,byId),{right:0,wrong:0,unanswered:16,score:0,max:60});
  e.picks[e.ids[0]]=byId.get(e.ids[0]).answer;
  e.picks[e.ids[1]]=byId.get(e.ids[1]).options.find(o=>o.key!==byId.get(e.ids[1]).answer).key;
  e.picks[e.ids[10]]=byId.get(e.ids[10]).answer;
  e.picks[e.ids[11]]=byId.get(e.ids[11]).answer.slice(1);
  e.picks[e.ids[12]]='';
  assert.deepEqual(testResult(e,byId),{right:2,wrong:2,unanswered:12,score:8,max:60});
});
test('Review masks contain the canonical answer texts, including separate blanks',()=>{
  for(const q of [...bank,...mao.questions,...history.questions,...sixiu.questions]){
    const expected=q.options.filter(o=>q.answer.includes(o.key)).map(o=>o.text).join('；');
    assert.equal(filledAnswers(q).join('；').replace(/[、；;]/gu,''),expected.replace(/[、；;]/gu,''));
  }
  assert.deepEqual(filledAnswers(byId.get('S08')),['依循','目标']);
});
test('Single-choice slots contain only single-choice questions',()=>{
  const pool=[...bank,...bank.slice(0,25).map(q=>({...q,id:'judge-'+q.id,kind:'judge'}))];
  for(const format of ['single','mixed']){
    const e=newTest(pool,1000,0,format);assert.ok(e.ids.every(id=>byId.has(id)));
  }
  assert.equal(selectOption(bank[0],'A','B'),'B');assert.equal(selectOption(bank[70],'AC','A'),'C');
});
