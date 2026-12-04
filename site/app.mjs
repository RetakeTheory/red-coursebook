import {icon,questionText} from './icons.mjs';
import {selectOption,newTest,testResult,clockText,orderSeed,orderedOptions,shownLetters,questionPoints,paperPlan,randomPapers,kinds,bookGroups} from './model.mjs';
import {native,restore,save,flush} from './store.mjs';
import {fitMacWindow} from './mac-window.mjs';
import {button,el,notify,openDialog} from './ui.mjs';
import {annotatedText,annotationTools} from './annotations.mjs';
import {studyCard} from './study.mjs';
import {restoredEvidence,gradedEvidence,measureReadiness,createReadinessPanel} from './readiness.mjs';

const $=id=>document.getElementById(id);
const modes={practice:'练习模式',test:'测试模式',study:'复习模式',wrong:'错题本',credits:'鸣谢'};
const themes={system:['monitor','跟随系统'],light:['sun','浅色'],dark:['moon','深色']};
const scheme=matchMedia('(prefers-color-scheme: dark)');
const owns=(object,key)=>Object.prototype.hasOwnProperty.call(object,key);
const bankFiles={xi:'bank.json',mao:'mao.json'},banks=new Map();
const freshPrefs=()=>({mode:'practice',kind:'all',chapter:'all',theme:'system',place:{},
  shuffle:false,practiceSetup:true,wrongSetup:true,wrongSource:'mistakes',testSetup:false,testFormat:'single',testLayout:'single',
  practiceSeed:0,practiceStarted:false,practiceEpoch:0});
let bankId='xi',saved={},questions=[],byId=new Map(),chapters=new Map(),records={},prefs=freshPrefs(),exam=null;
let review={ids:[],at:0,attempts:{},elapsed:0},practiceMs=0,tickStart=null,booted=false,busy=false;
let reading={id:'',seen:{}},stars={},notes={},noteTools,starsOnly=false;
const readiness=createReadinessPanel();
const page=()=>$('desk');
const announce=msg=>{$('announce').textContent=msg;};
// The original bank keeps its 1.0.x storage keys so an upgrade resumes existing work.
const bankKey=key=>bankId==='xi'?key:bankId+'_'+key;
const readCourse=key=>saved[bankKey(key)];
function saveCourse(key,value){const name=bankKey(key);saved[name]=value;return save(name,value);}
const setPrefs=()=>saveCourse('prefs',prefs);
const saveLibrary=()=>save('library',{bank:bankId,theme:prefs.theme});
const saveRecord=id=>saveCourse('q_'+id,records[id]);
const reviewKey=()=>prefs.wrongSource==='stars'?'review_stars':'review';
const saveReview=()=>saveCourse(reviewKey(),review);
const examKey=format=>format==='random'?'exam':'exam_'+format;
const saveExam=()=>saveCourse(examKey(prefs.testFormat),exam);
function record(id){
  const r=records[id];
  // One preference write resets every practice answer, including older unversioned saves.
  if(!r||(r.practiceEpoch??0)!==prefs.practiceEpoch){
    records[id]={picked:'',graded:false,wrong:!!r?.wrong,practiceEpoch:prefs.practiceEpoch};
  }
  return records[id];
}
const groups=()=>bookGroups(questions,records,stars);
const collection=()=>groups()[prefs.wrongSource];
function updateBookCount(){
  const sets=groups();$('wrong-count').textContent=String(sets.stars.length+sets.mistakes.length);
}
function enterBook(){prefs.wrongSetup=true;prefs.wrongSource=Object.keys(stars).length?'stars':'mistakes';}
const wholePaper=()=>prefs.mode==='test'&&exam&&!exam.finished&&!prefs.testSetup&&prefs.testLayout==='whole';
const clipped=(n,len)=>Math.max(0,Math.min(Number.isInteger(n)?n:0,len-1));
const settingUp=()=>prefs.mode==='study'?false:prefs.mode==='practice'?prefs.practiceSetup:prefs.mode==='wrong'?prefs.wrongSetup:!exam||prefs.testSetup;
const currentSeed=()=>prefs.mode==='practice'?prefs.practiceSeed:prefs.mode==='wrong'?review.seed:exam.seed;
const practicePool=()=>prefs.chapter==='all'?questions:questions.filter(q=>q.chapter===prefs.chapter);
const placeKey=()=>prefs.chapter==='all'?prefs.kind:prefs.chapter+'_'+prefs.kind;
const chapterName=c=>c.title?c.label+'　'+c.title:c.label;
function kindCounts(){
  const counts={all:0,single:0,multi:0};
  for(const q of practicePool()){counts.all++;counts[q.kind]=(counts[q.kind]||0)+1;}
  return counts;
}

function panelIds(){
  if(prefs.mode==='study')return questions.map(q=>q.id);
  if(prefs.mode==='test')return exam?.ids||[];
  if(prefs.mode==='wrong')return review.ids;
  return practicePool().filter(q=>prefs.kind==='all'||q.kind===prefs.kind).map(q=>q.id);
}
function currentIndex(ids=panelIds()){
  const i=prefs.mode==='test'?exam?.at:prefs.mode==='study'?ids.indexOf(reading.id):prefs.mode==='wrong'?review.at:ids.indexOf(prefs.place[placeKey()]);
  return clipped(i,ids.length);
}
function entry(id){
  if(prefs.mode==='test')return {picked:exam?.picks[id]||'',graded:!!exam?.finished};
  if(prefs.mode==='wrong')return review.attempts[id]||{picked:'',graded:false};
  return record(id);
}
function status(id){
  if(prefs.mode==='study')return reading.seen[id]?'seen':'empty';
  const e=entry(id);
  if(!e.picked)return 'empty';
  if(e.graded)return e.picked===byId.get(id).answer?'right':'wrong';
  return prefs.mode==='test'?'answered':'draft';
}
function timerActive(){
  return booted&&!document.hidden&&!settingUp()&&(prefs.mode==='practice'||(prefs.mode==='wrong'&&review.ids.length));
}
function stopClock(){
  if(tickStart===null)return;
  const delta=Math.max(0,performance.now()-tickStart);tickStart=null;
  if(prefs.mode==='wrong'){review.elapsed+=delta;saveReview();}
  else if(prefs.mode==='practice'){
    practiceMs+=delta;saveCourse('practice_time',{epoch:prefs.practiceEpoch,ms:practiceMs});
  }
}
function startClock(){if(tickStart===null&&timerActive())tickStart=performance.now();}
function elapsed(){
  if(prefs.mode==='test')return exam&&!(settingUp()&&exam.finished)?Math.max(0,(exam.finished||Date.now())-exam.started):0;
  if(settingUp()&&prefs.mode!=='practice')return 0;
  return (prefs.mode==='wrong'?review.elapsed:practiceMs)+(tickStart===null?0:Math.max(0,performance.now()-tickStart));
}
function clockUpdate(){const out=$('clock');if(out)out.textContent=clockText(elapsed());}
function theme(value){
  prefs.theme=owns(themes,value)?value:'system';
  const systemDark=window.coursebookSystemDark??scheme.matches;
  document.documentElement.dataset.appearance=prefs.theme==='system'?(systemDark?'dark':'light'):prefs.theme;
  const [glyph,name]=themes[prefs.theme];
  $('theme').firstElementChild.replaceWith(icon(glyph));$('theme-caption').textContent=name;
  for(const b of $('theme-menu').children)b.setAttribute('aria-checked',String(b.dataset.theme===prefs.theme));
}
function go(i){
  if(settingUp())return;
  const ids=panelIds();if(!ids.length)return;
  i=clipped(i,ids.length);
  if(prefs.mode==='test'){exam.at=i;if(exam.finished)exam.view='review';saveExam();}
  else if(prefs.mode==='study'){reading.id=ids[i];saveCourse('study',reading);}
  else if(prefs.mode==='wrong'){review.at=i;saveReview();}
  else{prefs.place[placeKey()]=ids[i];setPrefs();}
  if(wholePaper()&&page().querySelector('.whole-paper')){
    updateTestCard(ids[i]);
    scrollToQuestion(ids[i]);
    return;
  }
  render();page().scrollIntoView({block:'nearest'});const heading=page().querySelector('.question-title');heading?.focus({preventScroll:true});
}
function beginReview(){
  review={ids:collection(),at:0,attempts:{},elapsed:0,seed:orderSeed(prefs.shuffle)};saveReview();
}
function changeMode(mode){
  if(!owns(modes,mode)||prefs.mode===mode)return;
  stopClock();
  if(mode==='credits')prefs.returnMode=prefs.mode;
  if(mode==='wrong')enterBook();
  starsOnly=false;
  prefs.mode=mode;setPrefs();$('main').scrollTop=0;render();startClock();
}
function pick(letter,id){
  const ids=panelIds(),q=byId.get(id||ids[currentIndex(ids)]);if(!q)return;
  const e=entry(q.id);if(e.graded)return;
  const next=selectOption(q,e.picked,letter);
  if(prefs.mode==='test'){
    if(noteTools.selecting(q.id))return;
    exam.picks[q.id]=next;exam.at=ids.indexOf(q.id);saveExam();
    if(wholePaper()){
      const card=document.getElementById('question-'+q.id);
      for(const b of card.querySelectorAll('[data-letter]')){
        const selected=next.includes(b.dataset.letter);
        b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));
      }
      updateTestCard(q.id);return;
    }
  }
  else{
    if(prefs.mode==='wrong'){review.attempts[q.id]={picked:next,graded:false};saveReview();}
    else{record(q.id).picked=next;saveRecord(q.id);}
    if(q.kind!=='multi'){grade(q);return;}
  }
  render();
  page().querySelector('[data-letter="'+letter+'"]')?.focus({preventScroll:true});
}
function grade(q){
  if(!q||prefs.mode==='test')return;
  const e=entry(q.id),r=record(q.id);
  if(!e.picked||e.graded)return;
  e.graded=true;r.wrong=e.picked!==q.answer;
  r.readiness=gradedEvidence(r.readiness,!r.wrong);
  if(prefs.mode==='wrong'){r.picked=e.picked;r.graded=true;saveReview();}
  saveRecord(q.id);render();
  announce((r.wrong?'回答错误，正确答案 ':'回答正确，答案 ')+shownLetters(orderedOptions(q,currentSeed()),q.answer));
}
function retry(){
  const id=panelIds()[currentIndex()];if(!id||prefs.mode==='test')return;
  if(prefs.mode==='wrong'){review.attempts[id]={picked:'',graded:false};saveReview();}
  else{const r=record(id);r.graded=false;r.picked='';saveRecord(id);}
  render();
}
function finish(){
  if(!exam||exam.finished)return;
  const unanswered=exam.ids.filter(id=>!exam.picks[id]).length;
  if(!unanswered){submitExam();return;}
  const paper=exam;
  openDialog('现在交卷？',dialog=>{
    dialog.append(el('p','','还有 '+unanswered+' 道题未作答，每道未答题计 0 分。交卷后可以查看答案。'));
    const actions=el('div','action-group'),cancel=button('继续作答',null,null),submit=button('确认交卷','send',null,'primary');
    cancel.autofocus=true;cancel.onclick=()=>dialog.close();
    submit.onclick=()=>{dialog.close();if(paper===exam&&!paper.finished)submitExam();};
    actions.append(cancel,submit);dialog.append(actions);
  });
}
function applySubmittedAnswers(paper,format){
  const attemptId='test:'+format+':'+paper.started+':'+paper.finished;
  for(const id of paper.ids){
    if(!paper.picks[id])continue;
    const r=record(id),correct=paper.picks[id]===byId.get(id).answer;
    // A 1.6 submission may already have saved its dated verdict before closing.
    if(correct&&paper.pendingPractice.day&&r.readiness?.firstCorrectDay===paper.pendingPractice.day){
      r.readiness={...r.readiness,lastAttemptId:attemptId};
    }else r.readiness=gradedEvidence(r.readiness,correct,attemptId);
    if(!correct)r.wrong=true;
    saveRecord(id);
  }
  delete paper.pendingPractice;
  saveCourse(examKey(format),paper);
}
function submitExam(){
  if(!exam||exam.finished)return;
  exam.finished=Math.max(Date.now(),exam.started);exam.view='summary';
  // Persist the sealed paper first so an interrupted submission can resume.
  exam.pendingPractice={epoch:prefs.practiceEpoch};saveExam();
  applySubmittedAnswers(exam,prefs.testFormat);
  starsOnly=false;render();$('main').scrollTop=0;notify('已交卷，得分 '+testResult(exam,byId).score+' 分','award');
}
function shuffleOption(){
  const line=el('button','shuffle-option');line.type='button';line.dataset.action='set-shuffle';line.setAttribute('role','switch');line.setAttribute('aria-checked',String(prefs.shuffle));
  const label=el('span','toggle-choice');label.append(icon('swap'),el('strong','','打乱选项顺序'));
  const sw=el('span','switch-track');sw.setAttribute('aria-hidden','true');sw.append(el('span'));line.append(label,sw);return line;
}
function confirmPracticeReset(){
  const name=bankId==='mao'?'毛概':'习概';
  const dialog=el('dialog','reset-dialog'),heading=el('h2','','重置'+name+'的练习进度？');
  heading.id='reset-heading';dialog.setAttribute('aria-labelledby',heading.id);
  const message=el('p','','本题库的练习作答、位置、用时和满分准备度会清零。错题本和测试记录会保留。');
  message.id='reset-detail';dialog.setAttribute('aria-describedby',message.id);
  const actions=el('div','action-group'),cancel=el('button','pill ghost','取消'),confirm=el('button','pill danger','确认重置');
  cancel.type=confirm.type='button';cancel.autofocus=true;
  cancel.addEventListener('click',()=>dialog.close());
  confirm.addEventListener('click',()=>dialog.close('reset'));
  dialog.addEventListener('close',()=>{
    dialog.remove();
    if(dialog.returnValue!=='reset')return;
    prefs.practiceEpoch++;prefs.place={};prefs.practiceStarted=false;prefs.practiceSeed=0;practiceMs=0;
    setPrefs();render();page().querySelector('[data-action=start-practice]')?.focus({preventScroll:true});
    notify(name+'练习进度已重置','replay');
  },{once:true});
  actions.append(cancel,confirm);dialog.append(heading,message,actions);document.body.append(dialog);dialog.showModal();
}
function practiceForm(wrong){
  const box=el('article','card welcome'),sym=el('div','mode-symbol');sym.append(icon(wrong?'bookmark':'book'));
  const flagged=wrong&&prefs.wrongSource==='stars';
  box.append(sym,el('h2','',wrong?(flagged?'星标题重练':'错题重练'):'开始练习'));
  if(!wrong){
    if(chapters.size){
      const label=el('label','chapter-field'),control=el('span','chapter-control'),select=el('select');
      select.id='practice-chapter';
      for(const [value,name] of [['all','全部章节'],...[...chapters.values()].map(c=>[c.id,chapterName(c)])]){
        const opt=el('option','',name);opt.value=value;select.append(opt);
      }
      select.value=prefs.chapter;
      control.append(icon('book'),select,icon('down'));
      label.append(el('span','','练习章节'),control);box.append(label);
    }
    const counts=kindCounts();
    const group=el('div','setup-kinds');group.setAttribute('role','group');group.setAttribute('aria-label','练习题型');
    for(const [key,n] of Object.entries(counts)){
      const name=kinds[key]||'全部题目';
      const b=el('button','type-choice');b.type='button';b.dataset.kind=key;b.setAttribute('aria-pressed',String(prefs.kind===key));b.append(el('strong','',name),el('span','',n+' 题'));group.append(b);
    }
    box.append(group);
  }
  const actions=el('div','action-group');
  actions.append(button(wrong?'开始重练':prefs.practiceStarted?'继续练习':'开始答题','next',wrong?'start-wrong':'start-practice','primary'));
  if(!wrong){
    const reset=button('重置练习进度','replay','reset-practice');
    reset.setAttribute('aria-haspopup','dialog');actions.append(reset);
  }
  box.append(shuffleOption(),actions);
  if(wrong){
    const list=el('div','collection-list');
    for(const id of collection()){
      const item=el('button','collection-item');
      item.type='button';item.dataset.reviewId=id;
      item.append(icon(flagged?'star':'replay'),questionText(byId.get(id).stem));list.append(item);
    }
    box.append(list);
  }
  return box;
}
function collectionTabs(){
  const nav=el('div','segmented collection-tabs');nav.setAttribute('role','group');nav.setAttribute('aria-label','错题本分栏');
  const sets=groups();
  for(const [key,label,glyph,count] of [['stars','星标题','star',sets.stars.length],['mistakes','答错的题','replay',sets.mistakes.length]]){
    const b=el('button');b.type='button';b.dataset.collection=key;b.setAttribute('aria-pressed',String(prefs.wrongSource===key));
    b.append(icon(glyph),el('span','',label),el('span','tab-count',String(count)));nav.append(b);
  }
  return nav;
}
function layoutChoice(){
  const group=el('div','segmented layout-choice');group.setAttribute('role','group');group.setAttribute('aria-label','作答版式');
  for(const [value,label,glyph] of [['single','逐题','paper'],['whole','整卷','list']]){
    const b=el('button');b.type='button';b.dataset.layout=value;b.setAttribute('aria-pressed',String(prefs.testLayout===value));
    b.append(icon(glyph),label);group.append(b);
  }
  return group;
}
function testForm(){
  const box=el('article','card welcome'),sym=el('div','mode-symbol');sym.append(icon('paper'));
  box.append(sym,el('h2','','选择试卷'));
  const choices=el('div','setup-kinds paper-choices');
  choices.setAttribute('role','group');choices.setAttribute('aria-label','随机试卷');
  for(const [format,paper] of Object.entries(randomPapers)){
    const b=el('button','type-choice');b.type='button';b.dataset.format=format;
    b.setAttribute('aria-pressed',String(format===prefs.testFormat));
    const counts=Object.entries(paper.counts).map(([kind,n])=>(kind==='single'?'单选':'多选')+' '+n+' 题');
    const detail=el('span','paper-counts');
    for(const label of counts)detail.append(el('span','',label));
    b.setAttribute('aria-label',paper.name+'，'+counts.join('，'));
    b.append(el('strong','',paper.name),detail);choices.append(b);
  }
  box.append(choices);
  if(bankId==='mao'){
    const full=button('全做 '+questions.length+' 题','book',null,'ghost full-paper-choice');
    full.dataset.format='full';full.setAttribute('aria-pressed',String(prefs.testFormat==='full'));box.append(full);
  }
  const plan=paperPlan(prefs.testFormat,questions);
  const list=el('div','test-rules');
  for(const {kind,count,points} of plan.sections){
    const item=el('div','test-rule');
    const value=el('strong','rule-value');value.append(el('span','',count+' 题'),' × ',el('span','',points+' 分'));
    item.append(icon(kind==='multi'?'multiple':'list'),el('small','',kinds[kind]),value);list.append(item);
  }
  const total=el('div','test-rule');total.append(icon('award'),el('small','','试卷满分'),el('strong','',plan.max+' 分'));list.append(total);
  const ongoing=exam&&!exam.finished;
  const actions=el('div','action-group');actions.append(button(ongoing?'继续测试':'开始测试','next','start-test','primary'));
  if(exam?.finished)actions.append(button('上次成绩','award','summary'));
  const legacy=storedExam('random');
  if(legacy)actions.append(button(legacy.finished?'查看旧版成绩':'继续旧版试卷','clock','open-legacy-test'));
  box.append(list,layoutChoice());
  if(!ongoing)box.append(shuffleOption());
  box.append(actions);return box;
}
function summary(){
  const box=el('article','card summary'),r=testResult(exam,byId),score=el('div','score-large');
  score.append(el('strong','',String(r.score)),'/ '+r.max+' 分');
  const name=randomPapers[exam.format]?.name||(exam.format==='full'?'全册试卷':'旧版试卷');
  const badge=el('div','badge paper-badge');badge.append(name,icon('slash'),'已交卷');
  box.append(badge,el('h2','','测试成绩'),score);
  const stats=el('div','totals');
  for(const [label,n] of [['答对',r.right+' 题'],['答错',r.wrong+' 题'],['未作答',r.unanswered+' 题'],['答题用时',clockText(exam.finished-exam.started)]]){
    const block=el('div','result-stat');block.append(el('span','',label),el('strong','',n));stats.append(block);
  }
  const act=el('div','action-group');act.append(button('逐题查看','book','inspect','primary'),button('再测一套','swap','setup-test'));
  box.append(stats,act);return box;
}
function blankWrong(){
  const flagged=prefs.wrongSource==='stars';
  const box=el('article','card welcome'),sym=el('div','mode-symbol');sym.append(icon(flagged?'star':'bookmark'));
  box.append(sym,el('h2','',flagged?'暂无星标题':'暂无错题'),button('去练习','book','to-practice','primary'));return box;
}
function credits(){
  const box=el('article','card credits');
  const list=el('dl','credits-list');
  const preview=el('dialog','portrait-preview');
  const fullImage=el('img');
  const close=el('button','portrait-close');
  close.type='button';
  close.autofocus=true;
  close.setAttribute('aria-label','关闭头像');
  close.append(icon('close'));
  close.addEventListener('click',()=>preview.close());
  preview.addEventListener('click',event=>{if(event.target===preview)preview.close();});
  preview.append(fullImage,close);

  const people=[
    {role:'开发制作',name:'reshi',glyph:'device',photo:'reshi.jpg',contact:'QQ: 2377378565',
      thumbnails:'reshi-44.png 1x, reshi-88.png 2x, reshi-132.png 3x, reshi-176.png 4x'},
    {role:'习概题库提供者',name:'Miraitowa',glyph:'book',photo:'miraitowa.jpg'},
    {role:'毛概题库提供者',name:'ailing',glyph:'book',photo:'ailing.jpg'}
  ];
  for(const {role,name,glyph,photo,contact,thumbnails} of people){
    const item=el('div'),label=el('dt'),person=el('dd');
    label.append(icon(glyph),role);
    const portrait=el('button','portrait-open');
    portrait.type='button';
    portrait.setAttribute('aria-label','查看 '+name+' 的高清头像');
    portrait.setAttribute('aria-haspopup','dialog');
    const avatar=el('img','avatar');
    if(thumbnails)avatar.srcset=thumbnails;
    avatar.src=photo;
    avatar.width=44;
    avatar.height=44;
    avatar.alt='';
    portrait.append(avatar);
    portrait.addEventListener('click',()=>{
      const title=name+' 的头像';
      preview.setAttribute('aria-label',title);
      fullImage.alt=title;
      fullImage.src=photo;
      preview.showModal();
    });
    const identity=el('div','credit-identity');
    identity.append(el('span','credit-name',name));
    if(contact)identity.append(el('span','credit-contact',contact));
    person.append(portrait,identity);
    item.append(label,person);
    list.append(item);
  }
  const version=window.NL_APPVERSION||document.querySelector('meta[name="application-version"]')?.content;
  const title=['红课题本',version].filter(Boolean).join(' ');
  box.append(list,el('p','meta-note',title+'　/　MIT License'),button('返回刷题','left','return-reading'),preview);
  return box;
}
function starButton(id){
  const b=el('button','star-button');b.type='button';b.dataset.star=id;
  b.append(icon('star'));paintStar(b);return b;
}
function paintStar(b){
  const marked=!!stars[b.dataset.star];
  b.setAttribute('aria-pressed',String(marked));b.setAttribute('aria-label','星标题目');
  b.title=marked?'取消星标':'标记这道题';
}
function toggleStar(b){
  const id=b.dataset.star;
  if(stars[id])delete stars[id];else stars[id]=true;
  saveCourse('stars',stars);updateBookCount();
  if(prefs.mode==='wrong'&&!collection().includes(id)){
    const i=review.ids.indexOf(id);
    if(i>=0){review.ids.splice(i,1);review.at=clipped(i,review.ids.length);saveReview();}
    if(!review.ids.length){stopClock();prefs.wrongSetup=true;setPrefs();}
    render();
  }else{
    paintStar(b);
    if(prefs.mode==='wrong')page().querySelector('.collection-tabs')?.replaceWith(collectionTabs());
    const ids=panelIds();renderRight(ids,currentIndex(ids));
  }
  notify(stars[id]?'已标星':records[id]?.wrong?'已移回「答错的题」':'已取消星标','star');
}
function fieldText(q,field,node){
  node.dataset.field=field;
  const value=field==='stem'?q.stem:q.options.find(o=>o.key===field).text;
  node.replaceChildren(annotatedText(value,field,notes[q.id]||[]));
}
function saveNotes(id,items){
  notes[id]=items;saveCourse('notes_'+id,items);
  const card=$('question-'+id);
  if(!card)return;
  for(const node of card.querySelectorAll('[data-field]'))fieldText(byId.get(id),node.dataset.field,node);
  const b=card.querySelector('[data-notes]');
  if(b)b.lastElementChild.textContent=items.length?'批注 '+items.length:'批注';
}
function questionCard(q,ids,at,whole=false){
  const e=entry(q.id),isTest=prefs.mode==='test',correct=e.picked===q.answer;
  const box=el('article','card question'),meta=el('div','question-meta'),index=el('div','index');
  const sequence=isTest||chapters.size>0;
  const number=sequence?at+1:q.number;
  const total=sequence?ids.length:questions.filter(item=>item.kind===q.kind).length;
  index.append('第',el('strong','',String(number).padStart(2,'0')),icon('slash'),String(total)+' 题');
  box.dataset.qid=q.id;box.id='question-'+q.id;
  if(!whole)meta.append(el('span','badge '+q.kind,kinds[q.kind]));
  const chapter=chapters.get(q.chapter);
  if(chapter){
    meta.classList.add('has-chapter');
    const tag=el('span','chapter-tag',chapterName(chapter));
    tag.title=chapterName(chapter)+' / 原题 '+kinds[q.sourceKind||q.kind]+' '+q.number;
    meta.append(tag);
  }
  meta.append(index);
  if(isTest){
    const n=(notes[q.id]||[]).length,b=el('button','note-button');b.type='button';b.dataset.notes=q.id;
    b.title='本题批注与划线';b.append(icon('pencil'),el('span','',n?'批注 '+n:'批注'));meta.append(b);
  }
  meta.append(starButton(q.id));
  const title=el(whole?'h3':'h2','question-title');title.tabIndex=-1;
  if(isTest)fieldText(q,'stem',title);else title.append(questionText(q.stem));
  box.append(meta,title);
  const opts=el('div','options');opts.setAttribute('role','group');opts.setAttribute('aria-label',kinds[q.kind]);
  const ordered=orderedOptions(q,currentSeed());
  for(const [i,o] of ordered.entries()){
    const letter=String.fromCharCode(65+i);
    const selected=e.picked.includes(o.key),answer=e.graded&&q.answer.includes(o.key),bad=e.graded&&selected&&!answer;
    const b=el('button','option '+q.kind+(selected?' selected':'')+(answer?' correct':'')+(bad?' incorrect':''));
    b.type='button';b.dataset.letter=o.key;b.setAttribute('aria-pressed',String(selected));b.disabled=!!e.graded;
    const copy=el('span','copy');if(isTest)fieldText(q,o.key,copy);else copy.append(questionText(o.text));
    b.append(el('span','letter',letter),copy);
    if(answer||bad){b.append(icon(answer?'correct':'mistake','result-icon'));b.setAttribute('aria-label',letter+' '+o.text+'，'+(answer?'正确选项':'误选'));}
    opts.append(b);
  }
  box.append(opts);
  if(whole)return box;
  if(e.graded){
    const fb=el('div','feedback'+(correct?'':e.picked?' wrong':' skipped')),head=el('div','feedback-head');
    head.append(icon(correct?'correct':e.picked?'mistake':'empty'),correct?'回答正确':e.picked?'回答错误':'未作答');
    if(isTest){
      const points=questionPoints(exam.format,q.kind);
      head.append(el('span','item-points',(correct?points:0)+' / '+points+' 分'));
    }
    const spread=key=>shownLetters(ordered,key);
    const detail=correct||!e.picked?'正确答案 '+spread(q.answer):'你的选择 '+spread(e.picked)+'　正确答案 '+spread(q.answer);
    fb.append(head,el('p','',detail));box.append(fb);
  }
  const actions=el('div','panel-actions'),next=el('div','action-group');
  actions.append(button('上一题','left','prev','ghost',at===0));
  if(isTest&&exam.finished)next.append(button('成绩','award','summary'));
  if(!isTest&&e.graded)next.append(button('重做','replay','retry'));
  if(!isTest&&q.kind==='multi'&&!e.graded)next.append(button('确认答案','right','grade','primary',!e.picked));
  if(at<ids.length-1)next.append(button('下一题','next','next',!isTest&&q.kind==='multi'&&!e.graded?'ghost':'primary'));
  if(isTest&&!exam.finished){
    const filled=exam.ids.every(id=>exam.picks[id]);
    if(at===ids.length-1||filled)next.append(button('交卷','send','finish','primary'));
  }
  if(!isTest&&at===ids.length-1&&prefs.mode==='wrong'&&e.graded)next.append(button('更新错题本','bookmark','refresh-wrong','primary'));
  actions.append(next);box.append(actions);return box;
}
function wholeView(ids){
  const paper=el('div','whole-paper');
  for(const [kind,name] of Object.entries(kinds)){
    const indexes=ids.map((id,i)=>[byId.get(id),i]).filter(([q])=>q.kind===kind);
    if(!indexes.length)continue;
    const group=el('section','paper-section');
    const header=el('header','paper-heading');
    header.append(el('h2','',name),el('span','',indexes.length+' 道'));group.append(header);
    for(const [q,i] of indexes)group.append(questionCard(q,ids,i,true));
    paper.append(group);
  }
  return paper;
}
function scrollToQuestion(id){
  const card=$('question-'+id);
  if(!card)return;
  card.scrollIntoView({block:'start'});
  card.querySelector('.question-title')?.focus({preventScroll:true});
}
const statusNames={right:'答对',wrong:'答错',answered:'已答',draft:'待确认',empty:'未答',seen:'已揭晓'};
function mapLabel(b,q){
  const s=status(q.id);b.dataset.status=s;
  b.classList.toggle('flagged',!!stars[q.id]);
  b.setAttribute('aria-label',b.dataset.caption+'，'+(prefs.mode==='study'&&s==='empty'?'待复习':statusNames[s])+(stars[q.id]?'，已标星':''));
}
function updateTestCard(id){
  const done=exam.ids.filter(key=>exam.picks[key]).length,total=exam.ids.length;
  const counter=$('answered-count'),meter=$('progress').querySelector('[role=progressbar]');
  if(counter)counter.textContent=done+' / '+total;
  if(meter){meter.setAttribute('aria-valuenow',String(done));meter.firstElementChild.style.width=(100*done/total)+'%';}
  const old=$('map').querySelector('[aria-current=true]');old?.removeAttribute('aria-current');
  const b=$('map').querySelector('[data-goto="'+exam.at+'"]');
  if(b){b.setAttribute('aria-current','true');mapLabel(b,byId.get(id));}
}
function renderRight(ids,at){
  const isTest=prefs.mode==='test',testDone=isTest&&!!exam?.finished;
  const study=prefs.mode==='study';
  const setup=settingUp(),ongoing=isTest&&exam&&!exam.finished,fresh=setup&&prefs.mode!=='practice'&&!ongoing;
  const done=fresh?0:ids.filter(id=>study?reading.seen[id]:isTest?!!exam?.picks[id]:entry(id).graded).length;
  const total=fresh?(isTest?paperPlan(prefs.testFormat,questions).length:collection().length):ids.length;
  const pair=(glyph,text,out)=>{const row=el('div','stat-pair'),label=el('span');label.append(icon(glyph),text);row.append(label,out);return row;};
  const progress=el('output','',''+done+' / '+total),clock=el('output');progress.id='answered-count';clock.id='clock';clock.textContent=clockText(elapsed());
  const label=study?'复习进度':'答题进度';
  const meter=el('div','bar'),fill=el('span');meter.setAttribute('role','progressbar');meter.setAttribute('aria-label',label);meter.setAttribute('aria-valuenow',String(done));meter.setAttribute('aria-valuemax',String(total||1));meter.setAttribute('aria-valuemin','0');fill.style.width=(total?100*done/total:0)+'%';meter.append(fill);
  $('progress').replaceChildren(pair('progress',label,progress),meter);
  if(!study)$('progress').append(pair('clock','答题时间',clock));
  if(ongoing&&!setup)$('progress').append(layoutChoice(),button('交卷','send','finish','primary sheet-submit'));
  const holder=$('map');holder.replaceChildren();
  if(setup||!ids.length)return;
  const legend=el('div','legend');
  const entries=study?[['current','当前'],['eye','已揭晓'],['empty','待复习']]:isTest&&!testDone?[['current','当前'],['marked','已答'],['empty','未答']]:[['current','当前'],['correct','答对'],['mistake','答错'],['empty','未答']];
  for(const [glyph,text] of entries){const l=el('span');l.append(icon(glyph,glyph==='correct'?'good-mark':glyph==='mistake'?'bad-mark':''),text);legend.append(l);}
  holder.append(legend);
  if(isTest){
    const count=ids.filter(id=>stars[id]).length;
    const toggle=button('只看星标 '+count,'star','filter-stars','ghost star-filter');
    toggle.setAttribute('aria-pressed',String(starsOnly));holder.append(toggle);
  }
  const perChapter=chapters.size>0&&(!isTest||exam.format==='full'&&!wholePaper());
  const groups=perChapter?[...chapters.values()].map(c=>[c.id,chapterName(c)]):Object.entries(kinds);
  const indexed=ids.map((id,i)=>[byId.get(id),i]).filter(([q])=>!isTest||!starsOnly||stars[q.id]);
  for(const [key,name] of groups){
    const group=indexed.filter(([q])=>(perChapter?q.chapter:q.kind)===key);if(!group.length)continue;
    holder.append(el('h3','',name));const grid=el('div','grid');
    for(const [q,i] of group){
      const num=isTest||perChapter||study?i+1:q.number,b=el('button','',String(num).padStart(2,'0'));
      b.type='button';b.dataset.goto=String(i);
      b.dataset.caption=(perChapter?chapters.get(q.chapter).label+' ':'')+kinds[q.kind]+'第 '+num+' 题';mapLabel(b,q);
      if(i===at&&(!isTest||exam.view!=='summary'))b.setAttribute('aria-current','true');
      if(stars[q.id])b.append(icon('star','card-star'));
      grid.append(b);
    }
    holder.append(grid);
  }
}
function render(){
  noteTools?.clear();
  const bank=banks.get(bankId);
  $('course-name').textContent=bank.course;$('term').textContent=bank.term;
  $('course-context').hidden=prefs.mode==='credits';
  readiness.panel.hidden=prefs.mode!=='practice';
  if(!readiness.panel.hidden)readiness.update(measureReadiness(questions,records,prefs.practiceEpoch),bankId==='mao'?'毛概':'习概');
  for(const b of document.querySelectorAll('[data-bank]'))b.setAttribute('aria-pressed',String(b.dataset.bank===bankId));
  const counts=kindCounts();
  for(const b of $('filters').querySelectorAll('[data-kind]'))b.lastElementChild.textContent=String(counts[b.dataset.kind]);
  $('mode-title').textContent=modes[prefs.mode];updateBookCount();
  for(const b of document.querySelectorAll('[data-mode]')){if(prefs.mode===b.dataset.mode)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
  const onCredits=prefs.mode==='credits';$('side').hidden=onCredits;page().parentElement.classList.toggle('solo',onCredits);
  if(onCredits){$('filters').hidden=true;$('setup-button').hidden=true;page().replaceChildren(credits());return;}
  $('filters').hidden=prefs.mode!=='practice'||settingUp();for(const b of document.querySelectorAll('[data-kind]'))b.setAttribute('aria-pressed',String(b.dataset.kind===prefs.kind));
  const inTest=prefs.mode==='test';
  $('setup-button').hidden=settingUp()||prefs.mode==='study';
  $('setup-label').textContent=inTest?'测试设置':prefs.mode==='wrong'?'重练设置':'练习设置';
  const ids=panelIds(),at=currentIndex(ids);
  const contents=[];
  if(prefs.mode==='wrong')contents.push(collectionTabs());
  if(settingUp())contents.push(inTest?testForm():prefs.mode==='wrong'&&!collection().length?blankWrong():practiceForm(prefs.mode==='wrong'));
  else if(inTest&&exam.finished&&exam.view==='summary')contents.push(summary());
  else if(wholePaper())contents.push(wholeView(ids));
  else if(prefs.mode==='study'){
    const id=ids[at],q=byId.get(id),ch=chapters.get(q.chapter);
    contents.push(studyCard(q,at,ids.length,ch?chapterName(ch):kinds[q.kind],starButton(id),()=>{
      if(!reading.seen[id]){reading.seen[id]=true;reading.id=id;saveCourse('study',reading);renderRight(ids,at);}
    }));
  }else contents.push(ids.length?questionCard(byId.get(ids[at]),ids,at):blankWrong());
  page().replaceChildren(...contents);renderRight(ids,at);
  if(wholePaper()&&at)scrollToQuestion(ids[at]);
}
async function closeApp(){
  if(busy)return;busy=true;stopClock();
  if(!await flush()){busy=false;startClock();announce('保存失败，请再试一次。');return;}
  await Neutralino.app.exit();
}
async function windowAction(name){
  if(!native)return;
  if(name==='close'){await closeApp();return;}
  if(name==='minimize')await Neutralino.window.minimize();
  if(name==='maximize'){if(await Neutralino.window.isMaximized())await Neutralino.window.unmaximize();else await Neutralino.window.maximize();}
}
function setHandlers(){
  document.querySelector('.course-header').append(readiness.panel);
  noteTools=annotationTools({active:()=>booted&&prefs.mode==='test'&&!settingUp()&&exam.view!=='summary',
    read:id=>notes[id]||[],write:saveNotes});
  let scrollTimer;
  $('main').addEventListener('scroll',()=>{
    clearTimeout(scrollTimer);
    if(!wholePaper())return;
    scrollTimer=setTimeout(()=>{
      if(!wholePaper())return;
      const rect=page().getBoundingClientRect(),main=$('main').getBoundingClientRect();
      const card=document.elementFromPoint(rect.left+rect.width/2,main.top+35)?.closest('[data-qid]');
      if(!card)return;
      const at=exam.ids.indexOf(card.dataset.qid);
      if(at>=0&&at!==exam.at){exam.at=at;saveExam();updateTestCard(card.dataset.qid);}
    },170);
  },{passive:true});
  for(const n of document.querySelectorAll('[data-i]'))n.replaceWith(icon(n.dataset.i,n.classList.contains('tiny-icon')?'tiny-icon':''));
  for(const [value,[glyph,name]] of Object.entries(themes)){const b=el('button');b.dataset.theme=value;b.setAttribute('role','menuitemradio');b.append(icon(glyph),name);$('theme-menu').append(b);}
  $('theme').addEventListener('click',()=>{$('theme-menu').hidden=!$('theme-menu').hidden;$('theme').setAttribute('aria-expanded',String(!$('theme-menu').hidden));});
  document.addEventListener('click',event=>{
    const b=event.target.closest('button');
    if(!$('theme-menu').hidden&&b!==$('theme')){$('theme-menu').hidden=true;$('theme').setAttribute('aria-expanded','false');}
    if(!b||b.disabled)return;
    if(b.dataset.theme){theme(b.dataset.theme);if(booted){setPrefs();saveLibrary();}return;}
    if(b.dataset.window){void windowAction(b.dataset.window);return;}
    if(!booted)return;
    if(b.dataset.bank){switchBank(b.dataset.bank);return;}
    if(b.dataset.mode){changeMode(b.dataset.mode);return;}
    if(b.dataset.star){toggleStar(b);return;}
    if(b.dataset.notes){noteTools.list(b.dataset.notes);return;}
    if(b.dataset.collection){
      if(b.dataset.collection===prefs.wrongSource)return;
      stopClock();prefs.wrongSource=b.dataset.collection;prefs.wrongSetup=true;setPrefs();render();return;
    }
    if(b.dataset.reviewId){
      beginReview();prefs.wrongSetup=false;setPrefs();go(review.ids.indexOf(b.dataset.reviewId));startClock();return;
    }
    if(b.dataset.layout){
      if(b.dataset.layout===prefs.testLayout)return;
      prefs.testLayout=b.dataset.layout;setPrefs();render();
      if(!wholePaper())$('main').scrollTop=0;
      return;
    }
    if(b.dataset.format){
      showTestSetup(b.dataset.format);
      page().querySelector('[data-format="'+prefs.testFormat+'"]')?.focus({preventScroll:true});return;
    }
    if(b.dataset.kind){prefs.kind=b.dataset.kind;setPrefs();render();return;}
    if(b.dataset.goto!==undefined){go(Number(b.dataset.goto));return;}
    if(b.dataset.letter){pick(b.dataset.letter,b.closest('[data-qid]')?.dataset.qid);return;}
    const ids=panelIds(),at=currentIndex(ids);
    switch(b.dataset.action){
      case 'return-reading':changeMode(prefs.returnMode&&prefs.returnMode!=='credits'?prefs.returnMode:'practice');break;
      case 'prev':go(at-1);break;
      case 'next':go(at+1);break;
      case 'grade':grade(byId.get(ids[at]));break;
      case 'retry':retry();break;
      case 'to-practice':changeMode('practice');break;
      case 'filter-stars':starsOnly=!starsOnly;renderRight(ids,at);$('map').querySelector('[data-action=filter-stars]')?.focus({preventScroll:true});break;
      case 'setup':
        if(prefs.mode==='test'){showTestSetup();break;}
        stopClock();if(prefs.mode==='practice')prefs.practiceSetup=true;else prefs.wrongSetup=true;setPrefs();render();break;
      case 'reset-practice':confirmPracticeReset();break;
      case 'set-shuffle':prefs.shuffle=!prefs.shuffle;setPrefs();render();page().querySelector('[role=switch]')?.focus({preventScroll:true});break;
      case 'start-practice':
        if(!prefs.practiceStarted||!!prefs.practiceSeed!==prefs.shuffle)prefs.practiceSeed=orderSeed(prefs.shuffle);
        prefs.practiceSetup=false;prefs.practiceStarted=true;setPrefs();render();startClock();break;
      case 'start-wrong':beginReview();prefs.wrongSetup=false;setPrefs();render();startClock();break;
      case 'setup-test':showTestSetup();break;
      case 'open-legacy-test':{
        const previous=storedExam('random');if(!previous)break;
        exam=previous;prefs.testFormat='random';prefs.testSetup=false;starsOnly=false;
        if(exam.finished){exam.view='summary';saveExam();}
        setPrefs();render();break;
      }
      case 'start-test':
        if(!exam||exam.finished){exam=newTest(questions,Date.now(),orderSeed(prefs.shuffle),prefs.testFormat);saveExam();}
        prefs.testSetup=false;setPrefs();render();break;
      case 'finish':finish();break;
      case 'inspect':go(0);break;
      case 'summary':prefs.testSetup=false;exam.view='summary';saveExam();setPrefs();render();break;
      case 'refresh-wrong':stopClock();prefs.wrongSetup=true;setPrefs();render();break;
    }
  });
  document.addEventListener('change',event=>{
    if(event.target.id!=='practice-chapter'||!booted)return;
    const id=event.target.value;
    if(id!=='all'&&!chapters.has(id))return;
    prefs.chapter=id;setPrefs();render();$('practice-chapter')?.focus({preventScroll:true});
  });
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!$('theme-menu').hidden){$('theme-menu').hidden=true;$('theme').setAttribute('aria-expanded','false');$('theme').focus();}});
  const syncTheme=()=>theme(prefs.theme);
  if(scheme.addEventListener)scheme.addEventListener('change',syncTheme);else scheme.addListener(syncTheme);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopClock();else startClock();});
  window.addEventListener('pagehide',stopClock);
  if(native){
    if(window.NL_OS==='Darwin'){
      const actions=$('theme').parentElement;
      const setup=$('setup-button');
      setup.before(actions);
      actions.prepend(setup);
      $('drag').parentElement.hidden=true;
      void fitMacWindow(Neutralino.window,window).catch(error=>console.warn('窗口位置恢复失败',error));
    }else{
      $('window-buttons').hidden=false;
      $('drag').addEventListener('mousedown',e=>{if(e.button===0&&e.detail===1)void Neutralino.window.beginDrag(e.screenX,e.screenY);});
      $('drag').addEventListener('dblclick',()=>void windowAction('maximize'));
    }
    Neutralino.events.on('windowClose',closeApp);
  }
}
function storedExam(format){
  const test=readCourse(examKey(format));
  if(!test)return null;
  const length=paperPlan(format,questions).length;
  return Array.isArray(test.ids)&&(test.format??'random')===format&&test.ids.length===length&&
    new Set(test.ids).size===length&&test.ids.every(id=>byId.has(id))&&test.picks?test:null;
}
function showTestSetup(format=prefs.testFormat){
  // The old random paper can be resumed or reviewed, but new papers use one of the current formats.
  const entering=!settingUp();
  prefs.testFormat=format==='random'?'single':format;
  prefs.testSetup=true;starsOnly=false;exam=storedExam(prefs.testFormat);setPrefs();render();
  if(entering)$('main').scrollTop=0;
}
function openBank(id){
  bankId=id;const bank=banks.get(id);
  questions=bank.questions;byId=new Map(questions.map(q=>[q.id,q]));chapters=new Map((bank.chapters||[]).map(c=>[c.id,c]));
  prefs=freshPrefs();records={};exam=null;review={ids:[],at:0,attempts:{},elapsed:0};
  stars={};starsOnly=false;notes={};
  const flags=readCourse('stars')||{},study=readCourse('study')||{};
  reading={id:byId.has(study.id)?study.id:questions[0].id,seen:{}};
  const p=readCourse('prefs')||{};
  if(owns(modes,p.mode))prefs.mode=p.mode;
  if(p.kind==='all'||questions.some(q=>q.kind===p.kind))prefs.kind=p.kind;
  if(chapters.has(p.chapter))prefs.chapter=p.chapter;
  if(owns(randomPapers,p.testFormat)||(id==='mao'&&p.testFormat==='full'))prefs.testFormat=p.testFormat;
  else if((p.testFormat==null||p.testFormat==='random')&&!p.testSetup&&storedExam('random'))prefs.testFormat='random';
  if(p.testLayout==='whole')prefs.testLayout='whole';
  if(p.wrongSource==='stars')prefs.wrongSource='stars';
  if(Number.isSafeInteger(p.practiceEpoch)&&p.practiceEpoch>=0)prefs.practiceEpoch=p.practiceEpoch;
  prefs.place=p.place||{};prefs.theme=p.theme||'system';
  if(['practice','wrong','test','study'].includes(p.returnMode))prefs.returnMode=p.returnMode;
  for(const key of ['shuffle','practiceSetup','wrongSetup','testSetup','practiceStarted'])if(typeof p[key]==='boolean')prefs[key]=p[key];
  prefs.practiceSeed=p.practiceSeed>>>0;
  for(const q of questions){
    const r=readCourse('q_'+q.id);
    if(r&&typeof r.picked==='string')records[q.id]={...r,readiness:restoredEvidence(r,q.answer)};
    if(flags[q.id]===true)stars[q.id]=true;
    if(study.seen?.[q.id])reading.seen[q.id]=true;
    const items=readCourse('notes_'+q.id);
    if(Array.isArray(items))notes[q.id]=items.filter(i=>i&&(i.kind==='line'||i.kind==='note')&&Array.isArray(i.parts)&&i.parts.every(p=>p&&typeof p.quote==='string'&&Number.isInteger(p.start)&&p.end>p.start));
  }
  for(const format of ['random',...Object.keys(randomPapers),'full']){
    if(readCourse(examKey(format))?.pendingPractice?.epoch!==prefs.practiceEpoch)continue;
    const pending=storedExam(format);
    if(pending?.finished)applySubmittedAnswers(pending,format);
  }
  exam=storedExam(prefs.testFormat);
  const last=readCourse(reviewKey());
  if(Array.isArray(last?.ids)&&last.attempts&&last.ids.every(key=>byId.has(key)))review=last;
  else if(prefs.mode==='wrong')beginReview();
  const time=readCourse('practice_time');
  if(time?.epoch===prefs.practiceEpoch&&Number.isFinite(time.ms))practiceMs=time.ms;
  else practiceMs=prefs.practiceEpoch===0&&Number.isFinite(time)?time:0;
}
function switchBank(id){
  if(id===bankId||!banks.has(id))return;
  stopClock();const mode=prefs.mode,appearance=prefs.theme;
  openBank(id);
  prefs.mode=mode;if(mode==='wrong')enterBook();
  theme(appearance);setPrefs();saveLibrary();$('main').scrollTop=0;render();startClock();
}
async function init(){
  setHandlers();
  const [entries,data]=await Promise.all([Promise.all(Object.entries(bankFiles).map(async([id,file])=>{
    const res=await fetch(file);if(!res.ok)throw Error('题库加载失败');
    return [id,await res.json()];
  })),restore()]);
  for(const [id,bank] of entries)banks.set(id,bank);
  saved=data;openBank(banks.has(data.library?.bank)?data.library.bank:'xi');
  theme(data.library?.theme||prefs.theme);booted=true;render();startClock();
  setInterval(clockUpdate,1000);
  setInterval(()=>{if(tickStart!==null){stopClock();startClock();}},10000);
}
init().catch(error=>{console.error(error);page().replaceChildren(el('h2','','题本未能打开'),el('p','','请重新打开程序以载入题库和本机记录。'));});
