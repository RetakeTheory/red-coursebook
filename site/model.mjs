export const kinds={single:'单选题',multi:'多选题',judge:'判断题'};
export const randomPapers={
  single:{name:'单选卷',counts:{single:20}},
  multi:{name:'多选卷',counts:{multi:12}},
  mixed:{name:'混合卷',counts:{single:10,multi:6}}
};
export function questionPoints(format,kind){
  return kind==='multi'&&(format==='multi'||format==='mixed')?5:3;
}
export function paperPlan(format,questions){
  let counts;
  if(format==='full'){
    counts={};
    for(const {kind} of questions)counts[kind]=(counts[kind]||0)+1;
  }else if(format==='random'){
    // Saved random papers from 1.4 and earlier keep their original marking scheme.
    counts={single:14,multi:6};
  }else{
    counts=randomPapers[format].counts;
  }
  const sections=Object.entries(counts).map(([kind,count])=>({kind,count,points:questionPoints(format,kind)}));
  return {sections,length:sections.reduce((sum,s)=>sum+s.count,0),max:sections.reduce((sum,s)=>sum+s.count*s.points,0)};
}
export function bookGroups(questions,records,stars){
  const groups={stars:[],mistakes:[]};
  for(const {id} of questions){
    if(stars[id])groups.stars.push(id);
    else if(records[id]?.wrong)groups.mistakes.push(id);
  }
  return groups;
}
export function selectOption(question,picked,letter){
  if(!question.options.some(o=>o.key===letter))return picked;
  if(question.kind!=='multi')return letter;
  const keys=new Set(picked);
  if(keys.has(letter))keys.delete(letter);else keys.add(letter);
  return [...keys].sort().join('');
}
function sample(items,count){
  const a=[...items];
  if(a.length<count)throw Error('题库数量不足');
  for(let i=0;i<count;i++){
    const j=i+Math.floor(Math.random()*(a.length-i));
    [a[i],a[j]]=[a[j],a[i]];
  }
  return a.slice(0,count);
}
export function orderSeed(shuffle){
  if(!shuffle)return 0;
  return crypto.getRandomValues(new Uint32Array(1))[0]||1;
}
// A question keeps its own permutation for the lifetime of the saved session.
export function orderedOptions(question,seed){
  const original=question.options;
  if(!seed||original.length<2)return original;
  let state=seed>>>0;
  for(const c of question.id)state=Math.imul(state^c.charCodeAt(0),16777619)>>>0;
  const next=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  const a=[...original];
  for(let i=a.length-1;i>0;i--){const j=Math.floor(next()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
  if(a.every((opt,i)=>opt===original[i]))[a[0],a[1]]=[a[1],a[0]];
  return a;
}
export function shownLetters(options,canonical){
  const letters=[];
  options.forEach((option,index)=>{if(canonical.includes(option.key))letters.push(String.fromCharCode(65+index));});
  return letters.join('、');
}
export function newTest(bank,now=Date.now(),seed=0,format='single'){
  let ids=[];
  if(format==='full')ids=bank.map(q=>q.id);
  else{
    const paper=randomPapers[format];
    if(!paper)throw Error('未知的随机卷型');
    for(const [kind,count] of Object.entries(paper.counts)){
      const pool=bank.filter(q=>q.kind===kind).map(q=>q.id);
      ids.push(...sample(pool,count));
    }
  }
  return {format,ids,picks:{},at:0,started:now,finished:0,view:'answer',seed};
}
export function testResult(exam,byId){
  const result={right:0,wrong:0,unanswered:0,score:0,max:0};
  for(const id of exam.ids){
    const question=byId.get(id),points=questionPoints(exam.format,question.kind),pick=exam.picks[id];
    result.max+=points;
    if(!pick)result.unanswered++;
    else if(pick===question.answer){result.right++;result.score+=points;}
    else result.wrong++;
  }
  return result;
}
export function clockText(ms){
  const s=Math.max(0,Math.floor(ms/1000)),pad=n=>String(n).padStart(2,'0');
  return s>=3600?pad(Math.floor(s/3600))+':'+pad(Math.floor(s/60)%60)+':'+pad(s%60):pad(Math.floor(s/60))+':'+pad(s%60);
}
