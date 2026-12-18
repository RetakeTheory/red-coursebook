import {courses,coursePrefix} from './courses.mjs';
import {icon,questionText} from './icons.mjs';
import {selectOption,newTest,testResult,clockText,orderSeed,orderedOptions,questionPoints,paperPlan,randomPapers,kinds,bookGroups} from './model.mjs';
import {native,restore,save,flush} from './store.mjs';
import {fitMacWindow} from './mac-window.mjs';
import {button,el,notify,openDialog,openPanel,setupTools,progressBar,setProgress} from './ui.mjs';
import {openExport} from './export.mjs';
import {answerStatus,states,progressCounts,practiceProgress,paintOptions,verdict} from './answer-ui.mjs';
import {annotatedText,annotationTools} from './annotations.mjs';
import {studyCard} from './study.mjs';
import {celebrate} from './celebrate.mjs';
import {restoredEvidence,gradedEvidence,measureReadiness,createReadinessPanel} from './readiness.mjs';

const $=id=>document.getElementById(id);
const modes={practice:'练习模式',test:'测试模式',study:'复习模式',wrong:'错题本'};
const themes={system:['monitor','跟随系统'],light:['sun','浅色'],dark:['moon','深色']};
const scheme=matchMedia('(prefers-color-scheme: dark)');
const owns=(object,key)=>Object.prototype.hasOwnProperty.call(object,key);
const banks=new Map();
const freshPrefs=()=>({mode:'practice',kind:'all',chapter:'all',theme:'system',place:{},
  shuffle:false,practiceSetup:true,wrongSetup:true,wrongSource:'mistakes',testSetup:false,testFormat:'single',testLayout:'single',
  practiceSeed:0,practiceStarted:false,practiceEpoch:0});
let bankId='xi',saved={},questions=[],byId=new Map(),chapters=new Map(),records={},prefs=freshPrefs(),exam=null;
let review={ids:[],at:0,attempts:{},elapsed:0},practiceMs=0,tickStart=null,booted=false,busy=false;
let reading={id:'',seen:{}},stars={},notes={},noteTools,starsOnly=false,reduceMotion=false;
const readiness=createReadinessPanel();
const menu=practiceProgress();
const page=()=>$('desk');
const announce=msg=>{$('announce').textContent=msg;};
const bankKey=key=>coursePrefix(bankId)+key;
const readCourse=key=>saved[bankKey(key)];
function saveCourse(key,value){const name=bankKey(key);saved[name]=value;return save(name,value);}
const setPrefs=()=>saveCourse('prefs',prefs);
const saveLibrary=()=>save('library',{bank:bankId,theme:prefs.theme,reduceMotion});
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
  const sets=groups(),count=sets.stars.length+sets.mistakes.length;
  $('wrong-count').textContent=String(count);
  $('wrong-count').hidden=!count;
  $('export-book').disabled=!count;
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
  if(prefs.mode==='study')return reading.seen[id]?'seen':'unseen';
  return answerStatus(entry(id),byId.get(id).answer,prefs.mode==='test');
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
  for(const b of document.querySelectorAll('button[data-theme]'))b.setAttribute('aria-pressed',String(b.dataset.theme===prefs.theme));
}
function settings(){
  openPanel('设置',dialog=>{
    const choices=el('div','segmented theme-options');
    choices.setAttribute('role','group');choices.setAttribute('aria-label','外观');
    for(const [value,[glyph,name]] of Object.entries(themes)){
      const b=el('button');b.dataset.theme=value;b.setAttribute('aria-pressed',String(value===prefs.theme));
      b.append(icon(glyph),name);choices.append(b);
    }
    const motion=switchControl('减少动效','swap',reduceMotion);
    motion.onclick=()=>{
      reduceMotion=!reduceMotion;
      document.documentElement.classList.toggle('reduce-motion',reduceMotion);
      motion.setAttribute('aria-checked',String(reduceMotion));saveLibrary();
    };
    dialog.append(el('h3','', '外观'),choices,motion);
  });
}
function focusQuestion(){
  const card=page().querySelector('.question,.study-card');
  if(!card||wholePaper())return;
  card.scrollIntoView({block:card.offsetHeight>$('main').clientHeight-24?'start':'nearest'});
  card.querySelector('.question-title')?.focus({preventScroll:true});
}
function go(i){
  if(settingUp())return;
  const ids=panelIds();if(!ids.length)return;
  const from=currentIndex(ids);
  i=clipped(i,ids.length);
  if(prefs.mode==='test'){exam.at=i;if(exam.finished)exam.view='review';saveExam();}
  else if(prefs.mode==='study'){reading.id=ids[i];saveCourse('study',reading);}
  else if(prefs.mode==='wrong'){review.at=i;saveReview();}
  else{prefs.place[placeKey()]=ids[i];setPrefs();}
  if(wholePaper()&&page().querySelector('.whole-paper')){
    markCurrent(i);
    scrollToQuestion(ids[i]);
    return;
  }
  const previous=page().querySelector('.question,.study-card');
  if(previous){
    const card=activeCard(ids,i);
    if(i!==from)card.classList.add(i>from?'turn-next':'turn-prev');
    previous.replaceWith(card);
    noteTools.clear();markCurrent(i);
  }else render();
  focusQuestion();
}
function beginReview(){
  review={ids:collection(),at:0,attempts:{},elapsed:0,seed:orderSeed(prefs.shuffle)};saveReview();
}
function changeMode(mode){
  if(!owns(modes,mode)||prefs.mode===mode)return;
  stopClock();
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
  }
  else{
    if(prefs.mode==='wrong'){review.attempts[q.id]={picked:next,graded:false};saveReview();}
    else{record(q.id).picked=next;saveRecord(q.id);}
    if(q.kind!=='multi'){grade(q);return;}
  }
  updateAnswer(q,ids);
}
function grade(q){
  if(!q||prefs.mode==='test')return;
  const e=entry(q.id),r=record(q.id);
  if(!e.picked||e.graded)return;
  e.graded=true;r.wrong=e.picked!==q.answer;
  r.readiness=gradedEvidence(r.readiness,!r.wrong);
  if(prefs.mode==='wrong'){r.picked=e.picked;r.graded=true;saveReview();}
  saveRecord(q.id);updateBookCount();
  if(prefs.mode==='practice')updateReadiness();
  else page().querySelector('.collection-tabs')?.replaceWith(collectionTabs());
  const card=updateAnswer(q,panelIds());
  const feedback=card.querySelector('.feedback');
  card.querySelector('.panel-actions').scrollIntoView({block:'nearest'});
  feedback.tabIndex=-1;
  feedback.focus({preventScroll:true});
}
function retry(){
  const id=panelIds()[currentIndex()];if(!id||prefs.mode==='test')return;
  if(prefs.mode==='wrong'){review.attempts[id]={picked:'',graded:false};saveReview();}
  else{const r=record(id);r.graded=false;r.picked='';saveRecord(id);}
  const card=updateAnswer(byId.get(id),panelIds());
  card.querySelector('[data-letter]').focus({preventScroll:true});
  card.querySelector('.question-title').scrollIntoView({block:'nearest'});
}
function finish(){
  if(!exam||exam.finished)return;
  const unanswered=exam.ids.filter(id=>!exam.picks[id]).length;
  const paper=exam;
  openDialog('等等，你要交卷？！',dialog=>{
    dialog.classList.add('submit-dialog');
    dialog.dataset.complete=String(!unanswered);
    const message=el('p'),flight=el('span','flight');
    flight.append(icon('trail'),icon('send'));
    dialog.querySelector('h2').append(flight);
    message.id='submit-detail';dialog.setAttribute('aria-describedby',message.id);
    if(unanswered)message.append('你还有',el('strong','',unanswered+'题'),'没有作答……',el('br'),'检查一下还是提前交卷呢？');
    else message.append('太厉害了，你完成了所有题……！',el('br'),'那么现在交卷吗？');
    dialog.append(message);
    const actions=el('div','action-group'),cancel=button('不要力……',null,null),submit=button('交卷！',null,null,'primary');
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
  starsOnly=false;render();$('main').scrollTop=0;
  const result=testResult(exam,byId);
  announce('已交卷，得分 '+result.score+' 分');
  if(result.max>0&&result.score===result.max&&!reduceMotion)celebrate(page().querySelector('.score-large'));
}
function switchControl(text,glyph,checked){
  const line=el('button','shuffle-option');line.type='button';line.setAttribute('role','switch');line.setAttribute('aria-checked',String(checked));
  const label=el('span','toggle-choice');label.append(icon(glyph),el('strong','',text));
  const sw=el('span','switch-track');sw.setAttribute('aria-hidden','true');sw.append(el('span'));line.append(label,sw);return line;
}
function shuffleOption(){
  const line=switchControl('打乱选项顺序','swap',prefs.shuffle);
  line.dataset.action='set-shuffle';return line;
}
function confirmPracticeReset(){
  const name=courses[bankId].name;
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
  const box=el('article',wrong?'card welcome':'card welcome practice-form');
  const flagged=wrong&&prefs.wrongSource==='stars';
  box.append(el('h2','',wrong?(flagged?'星标题重练':'错题重练'):'选择题型'));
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
    const counts=kindCounts(),pool=practicePool();
    const group=el('div','setup-kinds');group.setAttribute('role','group');group.setAttribute('aria-label','练习题型');
    for(const [key,n] of Object.entries(counts)){
      const name=kinds[key]||'全部题目';
      const done=pool.filter(q=>(key==='all'||q.kind===key)&&entry(q.id).graded).length;
      const b=el('button','type-choice');b.type='button';b.dataset.kind=key;
      b.setAttribute('aria-pressed',String(prefs.kind===key));
      b.append(el('span','choice-dot'),el('strong','',name),el('span','type-stats',done+' / '+n));
      b.setAttribute('aria-label',name+'，已答 '+done+' 题，共 '+n+' 题');
      b.disabled=!n;
      group.append(b);
    }
    box.append(group);
  }
  const actions=el('div','action-group');
  if(wrong)actions.append(button('开始重练','next','start-wrong','primary'));
  else{
    const start=button(prefs.practiceStarted?'继续练习':'开始练习',null,'start-practice','primary');
    start.append(icon('forward'));actions.append(start);
    const reset=button('重置进度',null,'reset-practice','quiet');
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
    b.append(el('strong','',paper.name),detail,icon('right'));
    const prior=storedExam(format);
    if(prior){
      const stat=prior.finished?'上次 '+testResult(prior,byId).score+' 分':'已答 '+prior.ids.filter(id=>prior.picks[id]).length+' / '+prior.ids.length;
      b.append(el('span','paper-state',stat));
      b.setAttribute('aria-label',b.getAttribute('aria-label')+'，'+stat);
    }
    choices.append(b);
  }
  box.append(choices);
  if(courses[bankId].full){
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
  box.append(sym,el('h2','',flagged?'还没有星标题':'还没有错题'),button('去练习','book','to-practice','primary'));return box;
}
function credits(box){
  box.classList.add('credits');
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
    {role:'毛概题库提供者',name:'ailing',glyph:'book',photo:'ailing.jpg'},
    {role:'近代史题库提供者',name:'夕米rice',glyph:'book',photo:'rice.jpg'}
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
  box.append(list,el('p','meta-note',title+'　/　MIT License'),preview);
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
    b.classList.toggle('starred-now',!!stars[id]);
    if(prefs.mode==='wrong')page().querySelector('.collection-tabs')?.replaceWith(collectionTabs());
    const ids=panelIds();
    if(starsOnly)renderRight(ids,currentIndex(ids));
    else{
      const cell=$('map').querySelector('[data-goto="'+ids.indexOf(id)+'"]');
      if(cell)mapLabel(cell,byId.get(id));
      const count=$('map').querySelector('.star-filter .star-total');
      if(count)count.textContent=String(ids.filter(key=>stars[key]).length);
    }
  }
  const message=stars[id]?'已标星':records[id]?.wrong?'已移回「答错的题」':'已取消星标';
  if(!b.isConnected)notify(message,'star');else announce(message);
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
// Printed Sixiu numbers skip four entries. Keep the same positions on the card and the sheet.
const useSequence=()=>prefs.mode==='test'||prefs.mode==='study'||chapters.size>0||courses[bankId].sequential;
function questionCard(q,ids,at,whole=false){
  const e=entry(q.id),isTest=prefs.mode==='test';
  const box=el('article','card question'),meta=el('div','question-meta'),index=el('div','index');
  const sequence=useSequence();
  const number=sequence?at+1:q.number;
  const total=sequence?ids.length:questions.filter(item=>item.kind===q.kind).length;
  index.append('第',el('strong','',String(number).padStart(2,'0')),icon('slash'),String(total)+' 题');
  box.dataset.qid=q.id;box.id='question-'+q.id;
  if(!whole){
    const badge=el('span','badge '+q.kind,kinds[q.kind]);
    if(courses[bankId].sequential)badge.title='原题 '+kinds[q.kind]+' '+q.number;
    meta.append(badge);
  }
  const chapter=chapters.get(q.chapter);
  if(chapter){
    meta.classList.add('has-chapter');
    const tag=el('span','chapter-tag',chapterName(chapter));
    tag.title=chapterName(chapter)+' / 原题 '+kinds[q.sourceKind||q.kind]+' '+q.number;
    meta.append(tag);
  }
  meta.append(el('span','pick-state'),index);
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
    const b=el('button','option '+q.kind);
    b.type='button';b.dataset.letter=o.key;
    const copy=el('span','copy');if(isTest)fieldText(q,o.key,copy);else copy.append(questionText(o.text));
    const mark=el('span','option-mark');mark.setAttribute('aria-hidden','true');
    b.append(el('span','letter',letter),copy,mark);
    opts.append(b);
  }
  box.append(opts);
  paintOptions(box,e,q,isTest);
  if(!whole)appendFooter(box,q,ids,at,e,ordered);
  return box;
}
function appendFooter(box,q,ids,at,e,ordered){
  const isTest=prefs.mode==='test';
  if(e.graded){
    box.append(verdict(e,q.answer,ordered,isTest?questionPoints(exam.format,q.kind):0));
  }
  const actions=el('div','panel-actions'),next=el('div','action-group');
  actions.append(button('上一题','left','prev','ghost',at===0));
  if(isTest&&exam.finished)next.append(button('成绩','award','summary'));
  if(!isTest&&e.graded)next.append(button('重做','replay','retry'));
  if(!isTest&&q.kind==='multi'&&!e.graded)next.append(button('提交叭～','right','grade','primary',!e.picked));
  if(at<ids.length-1)next.append(button('下一题','next','next',!isTest&&q.kind==='multi'&&!e.graded?'ghost':'primary'));
  if(isTest&&!exam.finished){
    const finish=button('交卷','send','finish','primary');
    finish.hidden=at!==ids.length-1&&!exam.ids.every(id=>exam.picks[id]);
    next.append(finish);
  }
  if(!isTest&&at===ids.length-1&&prefs.mode==='wrong'&&e.graded)next.append(button('更新错题本','bookmark','refresh-wrong','primary'));
  actions.append(next);box.append(actions);
}
function updateAnswer(q,ids){
  const card=$('question-'+q.id),e=entry(q.id),at=ids.indexOf(q.id);
  const feedback=card.querySelector('.feedback');
  const changed=!!feedback!==!!e.graded;
  card.classList.toggle('just-graded',changed&&!!e.graded);
  paintOptions(card,e,q,prefs.mode==='test');
  if(changed){
    feedback?.remove();card.querySelector('.panel-actions').remove();
    appendFooter(card,q,ids,at,e,orderedOptions(q,currentSeed()));
  }else{
    const grade=card.querySelector('[data-action=grade]'),finish=card.querySelector('[data-action=finish]');
    if(grade)grade.disabled=!e.picked;
    if(finish)finish.hidden=at!==ids.length-1&&!ids.every(id=>exam.picks[id]);
  }
  updateProgress(ids);
  markCurrent(at);
  return card;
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
function mapLabel(b,q){
  const s=status(q.id);b.dataset.status=s;
  const label=b.dataset.caption+'，'+states[s][1]+(stars[q.id]?'，已标星':'');
  b.setAttribute('aria-label',label);b.title=label;
  const star=b.querySelector('.card-star');
  if(stars[q.id]&&!star)b.append(icon('star','card-star'));
  else if(!stars[q.id])star?.remove();
  const mark=b.querySelector('.card-mark');
  if(s==='right'||s==='wrong'){
    if(!mark||!mark.classList.contains('mark-'+s)){
      mark?.remove();b.append(icon(s,'card-mark mark-'+s));
    }
  }else mark?.remove();
}
function markCurrent(at){
  const holder=$('map'),old=holder.querySelector('[aria-current=true]');
  const b=holder.querySelector('[data-goto="'+at+'"]');
  if(old!==b)old?.removeAttribute('aria-current');
  if(!b)return;
  b.setAttribute('aria-current','true');
  mapLabel(b,byId.get(b.dataset.question));
  // Keep the current number in view without moving the question in the main pane.
  if(old===b||!holder.clientHeight)return;
  const scroller=holder.scrollHeight>holder.clientHeight?holder:$('side');
  const item=b.getBoundingClientRect(),bounds=scroller.getBoundingClientRect();
  if(item.bottom>bounds.bottom)scroller.scrollTop+=item.bottom-bounds.bottom+5;
  else if(item.top<bounds.top)scroller.scrollTop-=bounds.top-item.top+5;
}
function updateProgress(ids){
  const isTest=prefs.mode==='test';
  const fresh=settingUp()&&(prefs.mode==='wrong'||isTest&&(!exam||exam.finished));
  const counts=fresh?{done:0,total:isTest?paperPlan(prefs.testFormat,questions).length:collection().length}:progressCounts(ids.map(status));
  const {done,total}=counts;
  const text=done+' / '+total;
  if($('answered-count').textContent!==text)$('answered-count').textContent=text;
  setProgress($('progress').querySelector('.bar'),done,total);
  for(const item of $('progress').querySelectorAll('[data-count]')){
    const n=counts[item.dataset.count]||0;
    if(item.textContent!==String(n))item.textContent=String(n);
  }
  const opener=$('open-sheet');
  if(opener){
    let count=opener.querySelector('.sheet-count');
    if(!count){count=el('span','sheet-count');opener.append(count);}
    count.textContent=done+'/'+total;count.hidden=!total;
  }
}
function renderRight(ids,at){
  if(!menu.panel.hidden){
    menu.update(progressCounts(ids.map(status)),clockText(elapsed()));
    return;
  }
  const isTest=prefs.mode==='test',testDone=isTest&&!!exam?.finished;
  const study=prefs.mode==='study';
  const setup=settingUp(),ongoing=isTest&&exam&&!exam.finished;
  const pair=(glyph,text,out)=>{const row=el('div','stat-pair'),label=el('span');label.append(icon(glyph),text);row.append(label,out);return row;};
  const progress=el('output'),clock=el('output');progress.id='answered-count';clock.id='clock';clock.textContent=clockText(elapsed());
  clock.setAttribute('role','timer');clock.setAttribute('aria-live','off');
  const label=study?'复习进度':'答题进度';
  $('progress').replaceChildren(pair('progress',label,progress),progressBar(label,'bar'));
  if(!study)$('progress').append(pair('clock',ongoing?'计时中':'答题用时',clock));
  if(!setup||prefs.mode==='practice'||ongoing){
    const legend=el('div','legend');
    const keys=study?['seen','unseen']:isTest&&!testDone?['answered','empty']:['right','wrong','empty'];
    if(!study&&!isTest&&ids.some(id=>byId.get(id).kind==='multi'))keys.push('draft');
    for(const key of keys){
      const [glyph,name]=states[key],row=el('span',key==='right'?'correct':key),count=el('b');
      count.dataset.count=key;row.append(icon(glyph),name,count);legend.append(row);
    }
    $('progress').append(legend);
  }
  updateProgress(ids);
  if(ongoing&&!setup)$('progress').append(layoutChoice(),button('交卷','send','finish','primary sheet-submit'));
  const holder=$('map');holder.replaceChildren();
  if(setup||!ids.length)return;
  if(isTest){
    const count=ids.filter(id=>stars[id]).length;
    const toggle=button('只看星标','star','filter-stars','ghost star-filter');
    toggle.append(el('span','star-total',String(count)));
    toggle.setAttribute('aria-pressed',String(starsOnly));holder.append(toggle);
  }
  const perChapter=chapters.size>0&&(!isTest||exam.format==='full'&&!wholePaper());
  const groups=perChapter?[...chapters.values()].map(c=>[c.id,chapterName(c)]):Object.entries(kinds);
  const indexed=ids.map((id,i)=>[byId.get(id),i]).filter(([q])=>!isTest||!starsOnly||stars[q.id]);
  if(!indexed.length)holder.append(el('p','meta-note','还没有星标题'));
  for(const [key,name] of groups){
    const group=indexed.filter(([q])=>(perChapter?q.chapter:q.kind)===key);if(!group.length)continue;
    holder.append(el('h3','',name));const grid=el('div','grid');
    for(const [q,i] of group){
      const num=useSequence()?i+1:q.number,b=el('button','',String(num).padStart(2,'0'));
      b.type='button';b.dataset.goto=String(i);b.dataset.question=q.id;
      b.dataset.caption=(perChapter?chapters.get(q.chapter).label+' ':'')+kinds[q.kind]+'第 '+num+' 题';mapLabel(b,q);
      grid.append(b);
    }
    holder.append(grid);
  }
  if(!isTest||exam.view!=='summary')markCurrent(at);
}
function updateReadiness(){
  readiness.update(measureReadiness(questions,records,prefs.practiceEpoch),courses[bankId].name);
}
function activeCard(ids,at){
  const id=ids[at],q=byId.get(id);
  if(prefs.mode!=='study')return questionCard(q,ids,at);
  const ch=chapters.get(q.chapter);
  return studyCard(q,at,ids.length,ch?chapterName(ch):kinds[q.kind],starButton(id),()=>{
    if(reading.seen[id])return;
    reading.seen[id]=true;reading.id=id;saveCourse('study',reading);
    updateProgress(ids);markCurrent(at);
  });
}
function render(){
  noteTools?.clear();
  const bank=banks.get(bankId);
  $('course-name').textContent=bank.course;$('term').textContent=bank.term;
  const home=prefs.mode==='practice'&&settingUp();
  document.body.classList.toggle('practice-home',home);
  menu.panel.hidden=!home;$('side').hidden=home;$('term').hidden=!home;
  readiness.panel.hidden=prefs.mode!=='practice'||home;
  if(!readiness.panel.hidden)updateReadiness();
  for(const b of document.querySelectorAll('[data-bank]'))b.setAttribute('aria-pressed',String(b.dataset.bank===bankId));
  const counts=kindCounts();
  for(const b of $('filters').querySelectorAll('[data-kind]'))b.lastElementChild.textContent=String(counts[b.dataset.kind]);
  $('mode-title').textContent=home?'练习菜单':modes[prefs.mode];updateBookCount();
  for(const b of document.querySelectorAll('[data-mode]')){if(prefs.mode===b.dataset.mode)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
  $('export-book').hidden=prefs.mode!=='wrong';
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
  else contents.push(ids.length?activeCard(ids,at):blankWrong());
  page().replaceChildren(...contents);renderRight(ids,at);
  if(home&&!native)window.dispatchEvent(new Event('coursebook:menu'));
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
  page().after(menu.panel);
  document.querySelector('.course-header').append(readiness.panel);
  const exportBook=button('导出','download','export','quiet');
  exportBook.id='export-book';exportBook.hidden=true;exportBook.setAttribute('aria-haspopup','dialog');
  $('setup-button').before(exportBook);
  setupTools(settings,()=>openPanel('鸣谢',credits));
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
      if(at>=0&&at!==exam.at){exam.at=at;saveExam();markCurrent(at);}
    },170);
  },{passive:true});
  for(const n of document.querySelectorAll('[data-i]'))n.replaceWith(icon(n.dataset.i,n.classList.contains('tiny-icon')?'tiny-icon':''));
  document.addEventListener('click',event=>{
    const b=event.target.closest('button');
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
    if(b.dataset.kind){
      if(prefs.kind===b.dataset.kind)return;
      prefs.kind=b.dataset.kind;setPrefs();
      if(settingUp()){
        for(const choice of page().querySelectorAll('[data-kind]'))choice.setAttribute('aria-pressed',String(choice===b));
        renderRight(panelIds(),0);
      }else render();
      return;
    }
    if(b.dataset.goto!==undefined){go(Number(b.dataset.goto));return;}
    if(b.dataset.letter){pick(b.dataset.letter,b.closest('[data-qid]')?.dataset.qid);return;}
    const ids=panelIds(),at=currentIndex(ids);
    switch(b.dataset.action){
      case 'export':openExport(banks.get(bankId),groups(),native);break;
      case 'prev':go(at-1);break;
      case 'next':go(at+1);break;
      case 'grade':grade(byId.get(ids[at]));break;
      case 'retry':retry();break;
      case 'to-practice':changeMode('practice');break;
      case 'filter-stars':starsOnly=!starsOnly;renderRight(ids,at);$('map').querySelector('[data-action=filter-stars]')?.focus({preventScroll:true});break;
      case 'setup':
        if(prefs.mode==='test'){showTestSetup();break;}
        stopClock();if(prefs.mode==='practice')prefs.practiceSetup=true;else prefs.wrongSetup=true;setPrefs();$('main').scrollTop=0;render();break;
      case 'reset-practice':confirmPracticeReset();break;
      case 'set-shuffle':prefs.shuffle=!prefs.shuffle;setPrefs();b.setAttribute('aria-checked',String(prefs.shuffle));break;
      case 'start-practice':
        if(!prefs.practiceStarted||!!prefs.practiceSeed!==prefs.shuffle)prefs.practiceSeed=orderSeed(prefs.shuffle);
        prefs.practiceSetup=false;prefs.practiceStarted=true;setPrefs();saveLibrary();render();focusQuestion();startClock();break;
      case 'start-wrong':beginReview();prefs.wrongSetup=false;setPrefs();render();focusQuestion();startClock();break;
      case 'setup-test':showTestSetup();break;
      case 'open-legacy-test':{
        const previous=storedExam('random');if(!previous)break;
        exam=previous;prefs.testFormat='random';prefs.testSetup=false;starsOnly=false;
        if(exam.finished){exam.view='summary';saveExam();}
        setPrefs();render();break;
      }
      case 'start-test':
        if(!exam||exam.finished){exam=newTest(questions,Date.now(),orderSeed(prefs.shuffle),prefs.testFormat);saveExam();}
        prefs.testSetup=false;setPrefs();render();focusQuestion();break;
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
  const syncTheme=()=>theme(prefs.theme);
  if(scheme.addEventListener)scheme.addEventListener('change',syncTheme);else scheme.addListener(syncTheme);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopClock();else startClock();});
  window.addEventListener('coursebook:checkpoint',()=>{stopClock();startClock();});
  window.addEventListener('coursebook:records',event=>{
    if(!booted||prefs.mode!=='practice'||!prefs.practiceSetup)return;
    const focus=page().contains(document.activeElement)?document.activeElement.dataset.kind:null;
    saved=event.detail;openBank(bankId);prefs.mode='practice';prefs.practiceSetup=true;render();
    if(focus)page().querySelector('[data-kind="'+focus+'"]')?.focus({preventScroll:true});
  });
  window.addEventListener('pagehide',stopClock);
  if(native){
    if(window.NL_OS==='Darwin'){
      void fitMacWindow(Neutralino.window,window).catch(error=>console.warn('窗口位置恢复失败',error));
    }else{
      $('window-buttons').hidden=false;
      const bar=$('drag').parentElement;
      bar.addEventListener('mousedown',e=>{
        if(!e.target.closest('button,#tools')&&e.button===0&&e.detail===1)void Neutralino.window.beginDrag(e.screenX,e.screenY);
      });
      bar.addEventListener('dblclick',e=>{if(!e.target.closest('button,#tools'))void windowAction('maximize');});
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
  else if(p.mode==='credits'&&owns(modes,p.returnMode))prefs.mode=p.returnMode;
  if(p.kind==='all'||questions.some(q=>q.kind===p.kind))prefs.kind=p.kind;
  if(chapters.has(p.chapter))prefs.chapter=p.chapter;
  if(owns(randomPapers,p.testFormat)||(courses[id].full&&p.testFormat==='full'))prefs.testFormat=p.testFormat;
  else if((p.testFormat==null||p.testFormat==='random')&&!p.testSetup&&storedExam('random'))prefs.testFormat='random';
  if(p.testLayout==='whole')prefs.testLayout='whole';
  if(p.wrongSource==='stars')prefs.wrongSource='stars';
  if(Number.isSafeInteger(p.practiceEpoch)&&p.practiceEpoch>=0)prefs.practiceEpoch=p.practiceEpoch;
  prefs.place=p.place||{};prefs.theme=p.theme||'system';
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
  const [entries,data]=await Promise.all([Promise.all(Object.entries(courses).map(async([id,{file}])=>{
    const res=await fetch(file);if(!res.ok)throw Error('题库加载失败');
    return [id,await res.json()];
  })),restore()]);
  const picker=document.querySelector('.course-switch');
  for(const [id,bank] of entries){
    banks.set(id,bank);
    const b=el('button','',courses[id].name);
    b.type='button';b.dataset.bank=id;b.title=bank.course;
    picker.append(b);
  }
  saved=data;openBank(banks.has(data.library?.bank)?data.library.bank:'xi');
  reduceMotion=data.library?.reduceMotion===true;
  document.documentElement.classList.toggle('reduce-motion',reduceMotion);
  theme(data.library?.theme||prefs.theme);booted=true;render();startClock();
  setInterval(clockUpdate,1000);
  setInterval(()=>{if(tickStart!==null){stopClock();startClock();}},10000);
}
init().catch(error=>{console.error(error);page().replaceChildren(el('h2','','题本未能打开'),el('p','','请重新打开程序以载入题库和本机记录。'));});
