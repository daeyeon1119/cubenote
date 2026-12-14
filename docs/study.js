'use strict';
// Use the local calendar, even on days with a daylight-saving transition.
function today(){
  const d=new Date();
  return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000;
}
const intervals=[1,3,7,14,30];
const options={left:false,rotate:false,timing:false,openSetup:false,retry:true,triggers:true};
function studyDefaults(){
  return {metrics:{},cfop:[],cfopCount:0,bestRun:0,folders:[],session:null,reviews:{},days:{},selected:{},notes:{},custom:{},goal:10,length:10,options:{...options}};
}
function restoreStudy(v,data){
  restorePractice(v,data);
  restoreCoach(v,data);
  const num=x=>Number.isSafeInteger(x)&&x>=0&&x<=1e12?x:0;
  const clean=(row,fields)=>Object.fromEntries(fields.map(k=>[k,num(row?.[k])]));
  for(const k in options)if(typeof data.options?.[k]==='boolean')v.options[k]=data.options[k];
  if([10,20,50,0].includes(data.length))v.length=data.length;
  if(num(data.goal)>0&&data.goal<=999)v.goal=data.goal;
  for(const [id,value] of Object.entries(data.days||{})){
    if(!/^[1-9]\d{3,5}$/.test(id))continue;
    v.days[id]=clean(value,['tries','ok','learned','ms','timed','solve','solves']);
  }
  for(const c of library){
    const id=c.id;
    if(data.selected?.[id]===true)v.selected[id]=true;
    for(const k of ['notes','custom']){
      const s=data[k]?.[id];
      if(typeof s==='string'&&s.trim())v[k][id]=s.trim().slice(0,k==='notes'?1000:500);
    }
    if(data.picks[id]===-1&&v.custom[id])v.picks[id]=-1;
    if(data.reviews?.[id]){
      const r=clean(data.reviews[id],['tries','wrong','stage','due','best','learned','missed','confused','assisted','helped']);
      r.stage=Math.min(r.stage,intervals.length);
      r.due=Math.min(r.due,99999);
      v.reviews[id]=r;
    }else if(v.done[id]){
      v.reviews[id]={...blankReview(),stage:1,due:today(),learned:1};
    }
  }
}
const blankReview=()=>({tries:0,wrong:0,stage:0,due:0,best:0,learned:0,missed:0,confused:0,assisted:0,helped:0});
const blankDay=()=>({tries:0,ok:0,learned:0,timed:0,ms:0,solve:0,solves:0});
const selectedCase=c=>!!state.selected[c.id];
const lastMistake=c=>Math.max(state.reviews[c.id]?.missed||0,state.reviews[c.id]?.confused||0);
const incorrect=c=>!!lastMistake(c);
const due=c=>!!state.reviews[c.id]?.due&&state.reviews[c.id].due<=today();
function studyStatus(c){
  const r=state.reviews[c.id];
  if(due(c))return '복습 필요';
  if(complete(c))return r?.stage===intervals.length?'완전 숙달':'암기 완료';
  return r?'암기 중':'미학습';
}
function markProgress(c,ok,graded=false,attempt=drill){
  const day=today(),id=c.id,r=state.reviews[id]??=blankReview();
  const d=state.days[day]??=blankDay();
  if(graded){
    logPerformance(c,ok,attempt);
    r.tries++;d.tries++;
    if(ok&&!attempt.hint)d.ok++;
    if(!ok){r.wrong++;r.missed=Date.now()}
    if(attempt.ms!=null){d.timed++;d.ms+=attempt.ms}
    if(ok&&!attempt.hint&&attempt.solve!=null){
      d.solve+=attempt.solve;d.solves++;
      r.best=Math.min(r.best||Infinity,attempt.solve);
    }
  }
  if(ok&&graded&&attempt.hint){r.helped++;r.due=day;return}
  if(ok){
    r.assisted=0;r.confused=0;
    if(!r.learned){d.learned++;r.learned=day}
    if(!r.stage||r.due<=day){
      r.stage=Math.min(r.stage+1,intervals.length);
      r.due=day+intervals[r.stage-1];
    }
    r.missed=0;
    state.done[id]=true;
  }else{
    delete state.done[id];
    r.stage=0;r.due=graded||r.missed?day:0;
  }
}
function seconds(ms){return (ms/1000).toFixed(2)+'초'}
function progressNote(c){
  const r=state.reviews[c.id];
  const when=r?.assisted?' · 힌트 복습':r?.due>today()?' · '+(r.due-today())+'일 뒤 복습':'';
  return `<div class="study-note"><b>${studyStatus(c)}</b>${risk(c)==='망각 주의'?' · 망각 주의':''}${when}${r?.tries?' · 정답 '+(r.tries-r.wrong-(r.helped||0))+'/'+r.tries:''}${r?.best?' · 최고 '+seconds(r.best):''}</div>`;
}
const pools={miss:'미암기',all:'전체',done:'암기 완료',saved:'북마크',due:'복습 필요',wrong:'오답',select:'직접 선택'};
function poolOf(id,list=current.cases){
  return list.filter(({miss:c=>!complete(c),all:()=>true,done:complete,saved,due,wrong:incorrect,select:selectedCase})[id]);
}
const rotatable=c=>/^[23]/.test(c.pic)&&['3x3','2x2'].includes(c.parent.p);
const switchRow=(key,text,disabled=false)=>btn('option',text+`<span class="switch ${state.options[key]&&!disabled?'on':''}"></span>`,'setting','',key,`role="switch" aria-checked="${state.options[key]&&!disabled}" ${disabled?'disabled':''}`);
let draft,selectLimit;
function selectCases(){
  draft=new Set(poolOf('select'));selectLimit=40;panel='selection';
  sheet(txt(current.label)+' 직접 선택',`<div class="query">${icon('search')}<input type="search" id="caseQuery" placeholder="이름 또는 유형 검색" aria-label="케이스 검색"></div>
    <div class="row">${btn('selectAll','검색 결과 전체 선택','textlink')}${btn('selectNone','전체 해제','textlink')}</div>
    <div id="selectList"></div><div class="stick">${btn('applySelection','','primary')}</div>`);
  $('#caseQuery').oninput=()=>{selectLimit=40;selectResults()};
  selectResults();
}
function matchingCases(){
  const key=norm($('#caseQuery').value);
  return current.cases.filter(c=>norm([c.name,c.sub,c.g,searchAlias(c.g)].join(' ')).includes(key));
}
function selectResults(){
  const list=matchingCases();
  $('#selectList').innerHTML=list.slice(0,selectLimit).map(c=>
    btn('selectCase',diagram(c)+`<span><strong>${txt(c.name)}</strong><small>${txt(label(c))} · ${studyStatus(c)}</small></span>${icon('check',18)}`,'result selectable','',c.id,`aria-pressed="${draft.has(c)}"`)).join('')+
    (list.length?more(list.length,selectLimit,'selectMore'):'<p>검색 결과가 없어요.</p>');
  $('[data-act=applySelection]').textContent=fmt(draft.size)+'개 선택 저장';
}
const auf=['','U','U2',"U'"];
const unturn=turn=>auf[(4-turn)%4];
function shuffled(list){
  const a=list.slice();
  for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
  return a;
}
function nextQuestion(){
  const d=drill;
  if(d.endless&&d.i===d.items.length){
    d.items=d.mode==='focus'?alternate(d.initial,d.initial.length,d.items.at(-1)):shuffled(d.initial);
    d.i=0;d.repeat.clear();
  }
  const c=d.items[d.i];
  d.random=!!(c&&state.options.rotate&&rotatable(c));
  d.turn=d.random?Math.floor(Math.random()*4):0;
  d.shown=false;d.ms=null;d.solve=null;d.solveStart=null;
  d.elapsed=0;d.run=null;d.ready=false;d.setup=state.options.openSetup;
  d.hint=0;d.pick=null;d.reason='';d.lab=null;
  d.choices=c&&d.mode!=='recall'?choicesFor(c,d):[];
  rememberSession();
}
function practiceView(){
  if(!drill)return trainingOptions();
  const {items,i,shown,score,turn,random,endless,answered=0}=drill;
  const c=items[i];
  if(!c)return `<section class="practice"><div class="success">${icon('check',34)}</div><h2>${drill.target?drill.target+'개 연속 성공!':'연습을 마쳤어요'}</h2><p>${answered}문제 중 ${score}개 정답 · ${pct(score,answered)}%${drill.measured?'<br>평균 인식 '+seconds(drill.total/drill.measured):''}</p>${btn('end','연습으로 돌아가기','primary')}</section>`;
  if(drill.mode!=='recall')return recognitionView(c);
  const prefix=turn?`<b class="auf">${handText(c,unturn(turn))}</b> `:'';
  const note=state.notes[c.id];
  return `<section class="practice quiz">${quizHeader(c)}
    <div class="question" style="--turn:${turn*90}deg">${diagram(c)}</div>
    <h2>${random&&!shown?'랜덤 방향':txt(c.name)}</h2>
    ${shown?`<div class="algorithm solution">${prefix}${formula(c)}</div>
    ${random?'<p>'+(turn?handText(c,unturn(turn))+'로 기본 방향을 맞춘 뒤 실행하세요.':'기본 방향이에요. 바로 실행하세요.')+'</p>':''}
    ${note?'<p class="my-note">'+txt(note)+'</p>':''}
    <div class="results-time">${[drill.ms!=null?'인식 '+seconds(drill.ms):'',drill.solve!=null?'실물 '+seconds(drill.solve):''].filter(Boolean).join(' · ')}</div>
    ${canPlay(c)?playButton(c,turn):''}
    ${causePicker()}
    <div class="row grades">${btn('grade','다시 외울게요','secondary big','','no')}${btn('grade',drill.hint?'힌트로 풀었어요':'기억했어요','primary','','yes')}</div>`:
    `<p>${state.options.timing?'<span id="recognition"></span>':'그림을 보고 공식을 떠올려 보세요.'}</p>
    ${setupDetails(c,turn,drill.setup)}
    ${hintPanel(c)}
    ${btn('show','공식 확인','primary')}
    <div class="row practical">${btn('solve','실물 타이머 시작','secondary solve')}${labButton(c)}</div>
    ${state.options.timing?'<p>세팅을 열거나 타이머를 쓰는 동안 인식 측정이 멈춰요.</p>':''}`}</section>`;
}
let tickHandle;
function tick(){
  const d=drill;
  if(!d?.ready||d.shown||!$('.quiz'))return;
  const now=performance.now();
  const active=state.options.timing&&!document.hidden&&!panel&&!$('.quiz .setup')?.open&&d.solveStart==null&&d.solve==null;
  if(!active&&d.run!=null){d.elapsed+=now-d.run;d.run=null}
  if(active&&d.run==null)d.run=now;
  const value=d.elapsed+(d.run==null?0:now-d.run);
  if($('#recognition'))$('#recognition').textContent=(active?'인식 ':'인식 대기 ')+seconds(value);
  const button=$('.solve');
  if(!button)return;
  if(d.solveStart!=null)button.textContent='정지　'+seconds(now-d.solveStart);
  else if(d.solve!=null)button.textContent='실물 '+seconds(d.solve)+' · 다시 측정';
}
function bindQuiz(){
  clearInterval(tickHandle);
  const anchor=$('#anchor');
  if(anchor)anchor.onchange=()=>{focusId=anchor.value;render()};
  if(!drill||drill.shown||!$('.quiz'))return;
  const d=drill,setup=$('.quiz .setup');
  if(setup)setup.ontoggle=()=>{
    if(drill!==d||!setup.isConnected)return;
    d.setup=setup.open;tick();rememberSession();
  };
  const start=()=>{
    if(drill!==d||d.shown||!$('.quiz'))return;
    d.ready=true;tick();clearInterval(tickHandle);tickHandle=setInterval(tick,90);
  };
  const image=$('.quiz img');
  if(image&&!image.complete)image.onload=image.onerror=start;else start();
}
document.addEventListener('visibilitychange',()=>{if(typeof drill!=='undefined'&&drill)tick()});
function reveal(){
  stopRecognition();drill.shown=true;rememberSession();render();
}

function streak(){
  let day=today(),n=0;
  if(!state.days[day]?.tries)day--;
  while(state.days[day]?.tries){day--;n++}
  return n;
}
function rankedCases(list,type){
  return list.map((c,i)=>btn('detail',diagram(c)+`<span><strong>${txt(c.name)}</strong><small>${txt(puzzleNames[c.parent.p])} · ${txt(c.parent.label)}</small></span>${type==='wrong'?'오답 '+state.reviews[c.id].wrong+'회':studyStatus(c)}${icon('right',15)}`,'result ranked','',c.id)).join('');
}
function statsView(){
  const day=today(),now=state.days[day]||blankDay(),n=poolOf('due',library).length;
  const wrong=poolOf('wrong',library).length;
  const week=Array.from({length:7},(_,i)=>state.days[day+i-6]||blankDay());
  const sum=k=>week.reduce((a,d)=>a+d[k],0);
  const high=Math.max(1,...week.map(d=>d.tries));
  const top=library.filter(c=>state.reviews[c.id]?.wrong).sort((a,b)=>state.reviews[b.id].wrong-state.reviews[a.id].wrong).slice(0,10);
  const progressSets=sets.map(s=>({s,n:progress(s)})).sort((a,b)=>b.n/b.s.cases.length-a.n/a.s.cases.length);
  const setProgress=({s,n})=>btn('openSet',`<span>${s.p} · ${txt(s.label)}</span><i><em style="width:${pct(n,s.cases.length)}%"></em></i>${fmt(n)} / ${fmt(s.cases.length)}`,'set-progress','',s.id);
  return `<div class="dashboard">
    <section class="practice today"><div class="row"><h1>오늘의 학습</h1>${btn('goal','목표 설정','textlink')}</div>
      <div class="daily"><div class="ring" style="--progress:${Math.min(100,pct(now.tries,state.goal))}%"><div><strong>${fmt(now.tries)}</strong><small>/ ${state.goal}문제</small></div></div>
        <div class="figures"><span>연속 학습 <b>${streak()}일</b></span><span>새로 암기 <b>${now.learned}개</b></span><span>오늘 정답률 <b>${now.tries?pct(now.ok,now.tries)+'%':'—'}</b></span></div></div>
      <div class="row">${btn('review','복습 시작 '+n,'primary','','due',!n?'disabled':'')}${btn('notebook','오답 노트 '+wrong,'secondary big')}</div>
      <p>모든 세트에서 오늘까지 복습할 문제를 모았어요.</p>
    </section>
    <section class="practice"><h2>최근 7일</h2>
      <div class="bars">${week.map((d,i)=>`<div class="bar ${i===6?'current':''}"><b>${d.tries}</b><i style="height:${d.tries?Math.max(4,75*d.tries/high):2}px"></i>${i===6?'오늘':((day+i-6+4)%7>=0?'일월화수목금토'[(day+i-6+4)%7]:'')}</div>`).join('')}</div>
      <div class="summary-stats">${[['정답률',sum('tries')?pct(sum('ok'),sum('tries'))+'%':'—'],['평균 인식',sum('timed')?seconds(sum('ms')/sum('timed')):'—'],['평균 실물',sum('solves')?seconds(sum('solve')/sum('solves')):'—']].map(([k,v])=>`<div>${k}<b>${v}</b></div>`).join('')}</div>
      <p>채점한 문제 기준이며 재도전도 포함해요.</p>
    </section>
    ${analyticsBlock()}
    <section class="practice"><h2>자주 틀린 케이스 <span>TOP 10</span></h2>
      ${top.length?rankedCases(top,'wrong'):'<p>틀린 문제는 여기에 쌓여요.</p>'}
    </section>
    <section class="practice"><div class="row"><h2>세트별 암기</h2><span>${fmt(Object.keys(state.done).length)} / ${fmt(library.length)}</span></div>
      ${progressSets.slice(0,6).map(setProgress).join('')}<details><summary>전체 세트 보기</summary>${progressSets.slice(6).map(setProgress).join('')}</details>
    </section>
  </div>`;
}
function notebook(){
  panel='notebook';
  const list=poolOf('wrong',library).sort((a,b)=>lastMistake(b)-lastMistake(a));
  sheet('오답 노트',list.length?`<p>최근 틀린 순서예요. 다시 맞히면 목록에서 빠져요.</p>
    ${btn('review',list.length+'개 오답 연습','primary','','wrong')}${rankedCases(list,'wrong')}`:empty('남은 오답이 없어요','다시 외울게요를 누른 문제가 여기에 모여요.','check'));
}
function goalSheet(){
  panel='goal';
  sheet('하루 목표',`<p>하루에 몇 문제를 연습할까요?</p><div class="row"><input type="number" min="1" max="999" inputmode="numeric" id="goal" aria-label="목표 문제 수" value="${state.goal}">${btn('setGoal','저장','primary')}</div>`);
}
function mainAlg(c){return chosen(c)===-1?state.custom[c.id]:c.a[chosen(c)]?.[0]}
function highlight(s){
  const escaped=txt(expandedNotation(s)).replace(/\([^()]+\)/g,'<span class="moves">$&</span>');
  if(!state.options.triggers)return escaped;
  return escaped.replace(/(?<![A-Za-z])(?:R U R' U'|U R U' R'|R' F R F'|F R' F' R|L' U' L U|L' U L U'|R U2 R'|R U' R'|R U R')(?!['2A-Za-z])/g,
    a=>`<span class="moves trigger ${a.includes('F')?'accent':''}">${a}</span>`);
}
function caseExtras(c){
  return progressNote(c)+`<div class="row extra-info">${btn('record',icon('stats',16)+(mastery(c)===null?'학습 기록':'숙련도 '+mastery(c)+'점'),'textlink')}${labButton(c)}</div><div class="row case-actions">${btn('edit',icon('book',16)+'메모 · 내 공식','secondary')}${c.parent.cases.length>1?btn('compare',icon('grid',16)+'비교','secondary'):''}${btn('selectOne',selectedCase(c)?'선택됨':'선택','secondary '+(selectedCase(c)?'selected-chip':''),'연습 케이스 선택',c.id,`aria-pressed="${selectedCase(c)}"`)}</div>`;
}
function editCase(){
  const c=subject;panel='edit';
  sheet(txt(c.name)+' · 내 기록',`<label for="myNote">메모와 핑거트릭</label>
    <textarea id="myNote" maxlength="1000" rows="4" placeholder="구별하는 포인트나 편한 손동작을 적어 보세요.">${txt(state.notes[c.id])}</textarea>
    <label for="customAlg">나만의 공식</label>
    <textarea id="customAlg" maxlength="500" rows="3" spellcheck="false" autocapitalize="off" placeholder="회전 기호를 순서대로 입력하세요.">${txt(state.custom[c.id])}</textarea>
    <p>입력한 공식이 대표 공식이 돼요. 비우고 저장하면 삭제돼요. 원본 공식은 그대로 남아요.</p>
    <div class="row">${btn('returnDetail','취소','secondary big')}${btn('saveCase','저장','primary')}</div>`);
}
function saveCase(){
  const id=subject.id,custom=$('#customAlg').value.trim(),note=$('#myNote').value.trim();
  if(custom!==(state.custom[id]||'')&&state.metrics[id]){
    delete state.metrics[id].records['L-1'];delete state.metrics[id].records['R-1'];
  }
  if(note)state.notes[id]=note;else delete state.notes[id];
  if(custom){
    if(custom!==state.custom[id])state.picks[id]=-1;
    state.custom[id]=custom;
  }else{
    delete state.custom[id];
    if(state.picks[id]===-1)delete state.picks[id];
  }
  save();detailView();render();toast('내 기록을 저장했어요.');
}
let comparison;
function compareCases(other){
  const c=subject;
  panel='compare';
  const candidates=similarCases(c);
  comparison=other||candidates[0];
  const tile=b=>`<div><h3>${txt(b.name)}</h3>${diagram(b)}<p>${txt(label(b))}</p>${answer(b,`<div class="algorithm">${formula(b)}</div>`)}</div>`;
  sheet('케이스 비교',`<label for="compareTo">비교할 케이스</label>
    <select id="compareTo">${candidates.map(b=>`<option value="${txt(b.id)}" ${comparison===b?'selected':''}>${txt(b.name+' · '+label(b))}</option>`).join('')}</select>
    <div class="comparison">${tile(c)}${tile(comparison)}</div>
    <div class="row">${btn('returnDetail','돌아가기','secondary big')}${btn('practicePair','둘만 연습','primary')}</div>`);
  $('#compareTo').onchange=e=>compareCases(byId.get(e.target.value));
}
function launchSession(list,priority=false){
  if(!list.length)return;
  parentPanel='';panel='';closeSheet();
  tab='train';resetFilters();practiceStart(list,list.length,'recall',priority);render();window.scrollTo(0,0);
}
function studyAction(act,val){
  switch(act){
    case 'length':state.length=Number(val);save();render();break;
    case 'option':
      state.options[val]=!state.options[val];save();render();if(panel==='settings')settings();break;
    case 'selectCases':selectCases();break;
    case 'selectAll':matchingCases().forEach(c=>draft.add(c));selectResults();break;
    case 'selectNone':draft.clear();selectResults();break;
    case 'selectMore':selectLimit+=60;selectResults();break;
    case 'selectCase':{
      const c=byId.get(val);
      if(draft.has(c))draft.delete(c);else draft.add(c);
      $('#selectList [data-val="'+CSS.escape(val)+'"]').setAttribute('aria-pressed',draft.has(c));
      $('[data-act=applySelection]').textContent=fmt(draft.size)+'개 선택 저장';break;
    }
    case 'applySelection':
      for(const c of current.cases)if(draft.has(c))state.selected[c.id]=true;else delete state.selected[c.id];
      drillPool='select';save();closeSheet();render();break;
    case 'selectOne':flip('selected',val);detailView();render();break;
    case 'edit':editCase();break;
    case 'saveCase':saveCase();break;
    case 'returnDetail':detailView();break;
    case 'compare':compareCases();break;
    case 'practicePair':launchSession([subject,comparison]);break;
    case 'review':launchSession(poolOf(val,library),val==='due');break;
    case 'notebook':notebook();break;
    case 'goal':goalSheet();break;
    case 'setGoal':{
      const n=Number($('#goal').value);
      if(!Number.isInteger(n)||n<1||n>999)return toast('1부터 999까지 숫자를 넣어 주세요.');
      state.goal=n;save();closeSheet();render();break;
    }
    case 'openSet':current=bySet.get(val);state.set=val;save();go('home');break;
    case 'solve':
      if(drill.solveStart==null){drill.solveStart=performance.now();drill.solve=null}
      else{drill.solve=Math.round(performance.now()-drill.solveStart);drill.solveStart=null}
      tick();rememberSession();break;
    case 'player':openPlayer(byId.get(val));break;
    default:practiceAction(act,val);break;
  }
}
